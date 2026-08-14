"""Pick the best mobile JAR variant for a game title.

Policy (must match DOWNLOAD_RULES.md):
  1. Landscape always beats portrait. Portrait is only a fallback.
  2. Within that orientation, take the largest screen, then the next largest.
  3. Prefer touch-capable builds when choosing the mobile variant.
  4. One winner per game title — device-specific copies are the same game.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote

SIZE_RE = re.compile(r"(\d{2,4})\s*[xX×]\s*(\d{2,4})")

TOUCH_RE = re.compile(
    r"touch|touchscreen|capacitive|full\s*touch|"
    r"5800|n97|5530|5230|x6|c6-?00|c7-?00|s60v5|s60\s*v5|"
    r"hd2|s8000|i8000|xperia|x1i?|omnia|s8300|i900|ku990",
    re.I,
)

DUMP_SITE_RE = re.compile(
    r"(?i)(?:namobilu|tunewap|mastiwap|waptrick|getjar)(?:[_.\-]*com)?"
)

# Strip device / dump tokens so Nokia 5800 and N97 builds share a title key.
DEVICE_TOKEN_RE = re.compile(
    r"(?i)(?:"
    r"nokia|samsung|sonyericsson|sony[_-]?ericsson|motorola|siemens|"
    r"htc|lg(?=[_\-]|ku990|gd900|gt950|km900)|"
    r"s60v[0-9]|s40v[0-9]|s60|s40|s80|"
    r"n97mini|n97|n95|n90|n80|n70|e61|e60|e71|"
    r"5800|5530|5230|x6|c6-?00|c7-?00|"
    r"hd2|s8000(?:jet)?|i8000|s8300|i900|b7610|ku990|"
    r"xperia[_-]?x1i?|xperia|omnia|se(?=[_\-]?x1)|x1i?|"
    r"touchscreen|touch[_-]?diamond2|touch[_-]?pro[_-]?2|"
    r"j2me|retail|modified[_-]?by[_-]?x[_.]?factor"
    r")"
)

# Largest first. Used only for docs / stage filters; scoring uses real pixel size.
LANDSCAPE_WATERFALL: tuple[tuple[int, int], ...] = (
    (800, 480),
    (640, 360),
    (480, 320),
    (400, 240),
    (352, 288),
    (320, 240),
    (240, 176),
    (220, 176),
    (176, 132),
)
PORTRAIT_WATERFALL: tuple[tuple[int, int], ...] = (
    (480, 800),
    (360, 640),
    (320, 480),
    (240, 400),
    (352, 416),
    (240, 320),
    (176, 220),
    (176, 208),
    (128, 160),
    (128, 128),
)
ALL_WATERFALL_SIZES = frozenset(LANDSCAPE_WATERFALL + PORTRAIT_WATERFALL)


@dataclass(frozen=True)
class JarCandidate:
    path: Path
    name: str
    url: str = ""
    width: int = 0
    height: int = 0
    touch: bool = False

    @property
    def area(self) -> int:
        return self.width * self.height

    @property
    def is_landscape(self) -> bool:
        return self.width > self.height > 0

    @property
    def is_portrait(self) -> bool:
        return self.height > self.width > 0

    @property
    def orientation(self) -> str:
        if self.is_landscape:
            return "landscape"
        if self.is_portrait:
            return "portrait"
        if self.width and self.height:
            return "square"
        return "unknown"


def parse_resolution(text: str) -> tuple[int, int] | None:
    best: tuple[int, int] | None = None
    best_area = 0
    for match in SIZE_RE.finditer(text):
        w, h = int(match.group(1)), int(match.group(2))
        if w < 50 or h < 50 or w > 2000 or h > 2000:
            continue
        area = w * h
        if area > best_area:
            best_area = area
            best = (w, h)
    return best


def parse_resolution_field(value: str | None) -> tuple[int, int] | None:
    if not value:
        return None
    text = value.lower().replace("×", "x")
    if "x" not in text:
        return None
    left, right = text.split("x", 1)
    try:
        w, h = int(left.strip()), int(right.strip())
    except ValueError:
        return None
    if w < 50 or h < 50 or w > 2000 or h > 2000:
        return None
    return w, h


def jar_leaf(name_or_url: str) -> str:
    leaf = unquote(name_or_url.replace("\\", "/").rsplit("/", 1)[-1])
    leaf = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", leaf, flags=re.I)
    return leaf


def resolution_from_entry(entry: dict) -> tuple[int, int]:
    explicit = parse_resolution_field(entry.get("resolution"))
    if explicit:
        return explicit
    url = unquote(entry.get("url") or "")
    path = unquote(entry.get("path") or "")
    name = entry.get("name") or ""
    return (
        parse_resolution(jar_leaf(url))
        or parse_resolution(jar_leaf(name))
        or parse_resolution(f"{name} {path} {url}")
        or (0, 0)
    )


def is_touch_text(text: str) -> bool:
    return bool(TOUCH_RE.search(text))


def normalize_game_key(stem: str) -> str:
    s = jar_leaf(stem)
    s = re.sub(r"\.jar$", "", s, flags=re.I)
    s = re.sub(r"(?i)(?:_mobile|_desktop)+(?:_\d+)?(?:_mobile|_desktop)*$", "", s)
    s = re.sub(r"(?i)\s*-\s*mastiwap\.com$", "", s)
    s = re.sub(r"[_-]?\d{5,}$", "", s)
    s = re.sub(r"[_-]v?\d+\.\d+", "", s, flags=re.I)
    s = SIZE_RE.sub("", s)
    s = DUMP_SITE_RE.sub("", s)
    s = DEVICE_TOKEN_RE.sub("", s)
    return re.sub(r"[^a-z0-9]", "", s.lower())


def candidate_from_path(path: Path) -> JarCandidate:
    res = parse_resolution(path.name) or (0, 0)
    return JarCandidate(
        path=path,
        name=path.name,
        width=res[0],
        height=res[1],
        touch=is_touch_text(path.name),
    )


def candidate_from_index_entry(entry: dict) -> JarCandidate | None:
    url = entry.get("url") or ""
    if not url.lower().endswith(".jar"):
        return None
    name = entry.get("name") or ""
    path_label = jar_leaf(url) or jar_leaf(name)
    res = resolution_from_entry(entry)
    hints = " ".join((name, url, entry.get("path") or "", path_label))
    return JarCandidate(
        path=Path(path_label),
        name=name or path_label,
        url=url,
        width=res[0],
        height=res[1],
        touch=is_touch_text(hints),
    )


def orientation_rank(candidate: JarCandidate) -> int:
    """Landscape first, then square, then portrait. Unknown last."""
    if candidate.is_landscape:
        return 3
    if candidate.width and candidate.height and candidate.width == candidate.height:
        return 2
    if candidate.is_portrait:
        return 1
    return 0


def size_rank(candidate: JarCandidate) -> int:
    """Largest screen first (max side, then min side)."""
    if not candidate.width or not candidate.height:
        return 0
    return candidate.width * 1000 + candidate.height if candidate.is_landscape else (
        candidate.height * 1000 + candidate.width
    )


def score_candidate(candidate: JarCandidate) -> tuple:
    """Higher is better: landscape, then largest size, then touch."""
    return (
        orientation_rank(candidate),
        size_rank(candidate),
        int(candidate.touch),
        candidate.area,
        candidate.name.lower(),
    )


def pick_best_variant(candidates: list[JarCandidate]) -> JarCandidate | None:
    if not candidates:
        return None
    return max(candidates, key=score_candidate)


def is_better_candidate(winner: JarCandidate, existing: JarCandidate) -> bool:
    """True when winner should replace an already-downloaded file."""
    return score_candidate(winner) > score_candidate(existing)


def group_by_game(candidates: list[JarCandidate]) -> dict[str, list[JarCandidate]]:
    grouped: dict[str, list[JarCandidate]] = {}
    for candidate in candidates:
        key = normalize_game_key(candidate.path.stem)
        if not key:
            continue
        grouped.setdefault(key, []).append(candidate)
    return grouped


def select_landscape_first(candidates: list[JarCandidate]) -> list[JarCandidate]:
    """Return one winning JAR per game title, landscape preferred."""
    winners: list[JarCandidate] = []
    for group in group_by_game(candidates).values():
        winner = pick_best_variant(group)
        if winner:
            winners.append(winner)
    winners.sort(key=lambda c: normalize_game_key(c.path.stem))
    return winners


def existing_by_key(folder: Path) -> dict[str, Path]:
    out: dict[str, Path] = {}
    for path in folder.glob("*.jar"):
        key = normalize_game_key(path.stem)
        if not key:
            continue
        current = out.get(key)
        if current is None or is_better_candidate(candidate_from_path(path), candidate_from_path(current)):
            out[key] = path
    return out
