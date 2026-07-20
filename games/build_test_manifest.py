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
                {
                    "id": slugify(stem),
                    "name": human_name(stem),
                    "desktopJar": f"games/desktop/{desktop_path.name}",
                    "mobileJar": mobile_rel,
                    "hasDesktop": True,
                    "hasMobile": mobile_rel is not None,
                }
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
                {
                    "id": slugify(stem),
                    "name": human_name(stem),
                    "desktopJar": None,
                    "mobileJar": f"games/mobile/{mobile_path.name}",
                    "hasDesktop": False,
                    "hasMobile": True,
                }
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
