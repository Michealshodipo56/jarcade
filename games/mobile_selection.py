"""Pick the best mobile JAR variant for a game title.

Policy (landscape first):
  1. Prefer 800×480 landscape touch builds
  2. Fall back to 480×800 portrait only when no landscape exists
  3. For future stages, extend the size waterfall using the same rule
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

SIZE_RE = re.compile(r"(\d{2,4})\s*[xX×]\s*(\d{2,4})")

DEVICE_SUFFIX_RE = re.compile(
    r"(?i)[_-]?(samsung[_-]?(s8000[_-]?jet|s8000|i8000|h1|b7610)?|"
    r"htc[_-]?(hd2|touch[_-]?diamond2|touch[_-]?pro[_-]?2)?|"
    r"se[_-]?(xperia[_-]?)?x1i?|sony[_-]?ericsson|"
    r"lg[_-]?(gd900|gt950|km900[_-]?arena)?|"
    r"touchscreen|j2me|retail)[_-]*",
)

# Higher = better when multiple builds share the same orientation tier.
SIZE_PRIORITY: dict[tuple[int, int], int] = {
    (800, 480): 100,
    (480, 800): 90,
    (640, 360): 80,
    (360, 640): 75,
    (320, 240): 70,
    (240, 320): 60,
    (240, 400): 55,
    (176, 220): 50,
    (176, 208): 45,
    (128, 160): 40,
    (128, 128): 30,
}


@dataclass(frozen=True)
class JarCandidate:
    path: Path
    name: str
    url: str = ""
    width: int = 0
    height: int = 0

    @property
    def area(self) -> int:
        return self.width * self.height

    @property
    def is_landscape(self) -> bool:
        return self.width > self.height

    @property
    def is_portrait(self) -> bool:
        return self.height > self.width

    @property
    def orientation(self) -> str:
        if self.is_landscape:
            return "landscape"
        if self.is_portrait:
            return "portrait"
        return "square"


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


def normalize_game_key(stem: str) -> str:
    s = stem
    for suffix in ("_mobile", "_desktop"):
        if s.lower().endswith(suffix):
            s = s[: -len(suffix)]
    s = re.sub(r"[_-]?\d{5,}$", "", s)
    s = re.sub(r"[_-]?\d{2,4}\s*[xX×]\s*\d{2,4}", "", s, flags=re.I)
    s = DEVICE_SUFFIX_RE.sub(" ", s)
    return re.sub(r"[^a-z0-9]", "", s.lower())


def candidate_from_path(path: Path) -> JarCandidate:
    stem = path.stem
    if stem.endswith("_mobile"):
        stem = stem[: -len("_mobile")]
    res = parse_resolution(path.name) or (0, 0)
    return JarCandidate(
        path=path,
        name=path.name,
        width=res[0],
        height=res[1],
    )


def candidate_from_index_entry(entry: dict) -> JarCandidate | None:
    name = entry.get("name") or ""
    url = entry.get("url") or ""
    if not url.lower().endswith(".jar"):
        return None
    res = parse_resolution(name) or (0, 0)
    return JarCandidate(
        path=Path(name),
        name=name,
        url=url,
        width=res[0],
        height=res[1],
    )


def score_candidate(candidate: JarCandidate) -> tuple[int, int, int, str]:
    """Higher is better. Landscape beats portrait at the same priority tier."""
    size_score = SIZE_PRIORITY.get((candidate.width, candidate.height), 0)
    landscape_bonus = 1000 if candidate.is_landscape else 0
    return (
        landscape_bonus + size_score,
        candidate.area,
        len(candidate.name),
        candidate.name.lower(),
    )


def pick_best_variant(candidates: list[JarCandidate]) -> JarCandidate | None:
    if not candidates:
        return None
    return max(candidates, key=score_candidate)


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
