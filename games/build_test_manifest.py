#!/usr/bin/env python3
"""Build games/test_manifest.json from games/desktop and games/mobile JARs."""

from __future__ import annotations

import json
import re
from pathlib import Path

from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent
DESKTOP_DIR = ROOT / "desktop"
MOBILE_DIR = ROOT / "mobile"
OUTPUT = ROOT / "test_manifest.json"


def norm_stem(name: str) -> str:
    stem = name
    for suffix in ("_desktop.jar", "_mobile.jar", ".jar"):
        if stem.lower().endswith(suffix):
            stem = stem[: -len(suffix)]
            break
    return re.sub(r"[^a-z0-9]", "", stem.lower())


def slugify(value: str) -> str:
    value = value.lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    return value.strip("-")[:140] or "game"


def human_name(stem: str) -> str:
    s = stem
    for prefix in (
        "2A_2ASpecial_Games_Collection_",
        "2A_2ASpecial_Games_Collection",
        "Mobile_Games_",
        "Nokia_Games_",
    ):
        if s.startswith(prefix):
            s = s[len(prefix) :]

    # Drop trailing archive IDs like _454402
    s = re.sub(r"[_-]?\d{5,}$", "", s)
    # Drop resolution tags (480x800, 800x480, etc.)
    s = re.sub(r"[_-]?\d{2,4}\s*[xX×]\s*\d{2,4}", "", s)
    # Drop common device / build suffixes
    s = re.sub(
        r"(?i)[_-]?(samsung[_-]?(s8000[_-]?jet|s8000|i8000|h1|b7610)?|"
        r"htc[_-]?(hd2|touch[_-]?diamond2|touch[_-]?pro[_-]?2)?|"
        r"se[_-]?(xperia[_-]?)?x1i?|sony[_-]?ericsson|"
        r"lg[_-]?(gd900|gt950|km900[_-]?arena)?|"
        r"touchscreen|j2me|retail)[_-]*",
        " ",
        s,
    )
    s = re.sub(r"_+", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" -_")
    if not s:
        return stem
    if len(s) > 90:
        s = s[:90].rstrip()
    return s.replace("-", " ").title()


SIZE_RE = re.compile(r"(\d{2,4})\s*[xX×]\s*(\d{2,4})")

# Legacy portrait frames where the canvas is often landscape-oriented inside.
ROTATE_BOTH_SIZES = frozenset(
    {(480, 800)}
)
ROTATE_MOBILE_SIZES = frozenset(
    {(240, 320), (176, 220), (176, 208), (128, 160), (128, 128)}
)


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


def mobile_launch_profile(jar_rel: str | None) -> dict[str, str | int | None]:
    if not jar_rel:
        return {"mobileCanvasSize": "size-240x320", "mobileRotate": 270}

    res = parse_resolution(Path(jar_rel).name)
    if not res:
        return {"mobileCanvasSize": "size-240x320", "mobileRotate": 270}

    w, h = res
    profile: dict[str, str | int | None] = {
        "mobileCanvasSize": f"size-{w}x{h}",
        "mobileRotate": None,
    }
    if (w, h) in ROTATE_BOTH_SIZES or (w, h) in ROTATE_MOBILE_SIZES:
        profile["mobileRotate"] = 270
    return profile


def desktop_launch_profile(jar_rel: str | None) -> dict[str, str | int | None]:
    if not jar_rel:
        return {"desktopCanvasSize": "size-240x320", "desktopRotate": None}

    res = parse_resolution(Path(jar_rel).name)
    if not res:
        return {"desktopCanvasSize": "size-240x320", "desktopRotate": None}

    w, h = res
    return {
        "desktopCanvasSize": f"size-{w}x{h}",
        "desktopRotate": 270 if (w, h) in ROTATE_BOTH_SIZES else None,
    }


def game_entry(
    *,
    stem: str,
    desktop_jar: str | None,
    mobile_jar: str | None,
    has_desktop: bool,
    has_mobile: bool,
    used_ids: set[str],
) -> dict:
    game_id = slugify(stem)
    if game_id in used_ids:
        suffix = 2
        while f"{game_id}-{suffix}" in used_ids:
            suffix += 1
        game_id = f"{game_id}-{suffix}"
    used_ids.add(game_id)

    entry = {
        "id": game_id,
        "name": human_name(stem),
        "desktopJar": desktop_jar,
        "mobileJar": mobile_jar,
        "hasDesktop": has_desktop,
        "hasMobile": has_mobile,
    }
    entry.update(desktop_launch_profile(desktop_jar))
    entry.update(mobile_launch_profile(mobile_jar))
    return entry


def index_mobile() -> dict[str, Path]:
    indexed: dict[str, Path] = {}
    if not MOBILE_DIR.is_dir():
        return indexed
    for path in MOBILE_DIR.glob("*.jar"):
        indexed[norm_stem(path.name)] = path
    return indexed


def main() -> int:
    mobile_index = index_mobile()
    games: list[dict] = []
    used_mobile: set[str] = set()
    used_ids: set[str] = set()

    if DESKTOP_DIR.is_dir():
        for desktop_path in sorted(DESKTOP_DIR.glob("*.jar")):
            stem = desktop_path.stem
            if stem.endswith("_desktop"):
                stem = stem[: -len("_desktop")]
            key = norm_stem(desktop_path.name)
            mobile_path = mobile_index.get(key)
            if mobile_path:
                used_mobile.add(norm_stem(mobile_path.name))

            mobile_rel = (
                f"games/mobile/{mobile_path.name}" if mobile_path else None
            )
            games.append(
                game_entry(
                    stem=stem,
                    desktop_jar=f"games/desktop/{desktop_path.name}",
                    mobile_jar=mobile_rel,
                    has_desktop=True,
                    has_mobile=mobile_rel is not None,
                    used_ids=used_ids,
                )
            )

    if MOBILE_DIR.is_dir():
        for mobile_path in sorted(MOBILE_DIR.glob("*.jar")):
            key = norm_stem(mobile_path.name)
            if key in used_mobile:
                continue
            stem = mobile_path.stem
            if stem.endswith("_mobile"):
                stem = stem[: -len("_mobile")]
            games.append(
                game_entry(
                    stem=stem,
                    desktop_jar=None,
                    mobile_jar=f"games/mobile/{mobile_path.name}",
                    has_desktop=False,
                    has_mobile=True,
                    used_ids=used_ids,
                )
            )

    games.sort(key=lambda g: g["name"].lower())

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "total": len(games),
        "desktopCount": sum(1 for g in games if g.get("hasDesktop")),
        "mobileCount": sum(1 for g in games if g.get("hasMobile")),
        "pairedCount": sum(
            1 for g in games if g.get("hasDesktop") and g.get("hasMobile")
        ),
        "games": games,
    }

    OUTPUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(
        f"Wrote {OUTPUT} — {payload['total']} games "
        f"({payload['desktopCount']} desktop, {payload['mobileCount']} mobile, "
        f"{payload['pairedCount']} paired)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
