#!/usr/bin/env python3
"""Keep one mobile JAR per game title — landscape first, portrait fallback."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from mobile_selection import (
    candidate_from_path,
    normalize_game_key,
    pick_best_variant,
    group_by_game,
)

ROOT = Path(__file__).resolve().parent
MOBILE_DIR = ROOT / "mobile"
REPORT_FILE = ROOT / "curate_mobile_report.json"


def main() -> int:
    parser = argparse.ArgumentParser(description="Curate mobile folder: landscape first")
    parser.add_argument("--apply", action="store_true", help="Delete non-winning JARs")
    args = parser.parse_args()

    paths = sorted(MOBILE_DIR.glob("*.jar"))
    candidates = [candidate_from_path(p) for p in paths]
    grouped = group_by_game(candidates)

    keep: list[str] = []
    remove: list[dict] = []

    for key, group in sorted(grouped.items()):
        winner = pick_best_variant(group)
        if not winner:
            continue
        keep.append(winner.name)
        for candidate in group:
            if candidate.path == winner.path:
                continue
            remove.append(
                {
                    "gameKey": key,
                    "file": candidate.name,
                    "orientation": candidate.orientation,
                    "resolution": f"{candidate.width}x{candidate.height}",
                    "keptInstead": winner.name,
                    "keptOrientation": winner.orientation,
                    "keptResolution": f"{winner.width}x{winner.height}",
                }
            )

    report = {
        "totalBefore": len(paths),
        "totalAfter": len(keep),
        "removedCount": len(remove),
        "policy": "landscape-first-largest-size-then-portrait",
        "keep": keep,
        "remove": remove,
    }
    REPORT_FILE.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(
        f"Curate plan: {len(paths)} -> {len(keep)} JARs "
        f"({len(remove)} to remove) -> {REPORT_FILE.name}"
    )
    for item in remove:
        print(
            f"  DROP {item['orientation']} {item['resolution']}: {item['file']}\n"
            f"       KEEP {item['keptOrientation']} {item['keptResolution']}: {item['keptInstead']}"
        )

    if args.apply and remove:
        for item in remove:
            path = MOBILE_DIR / item["file"]
            if path.exists():
                path.unlink()
        print(f"\nRemoved {len(remove)} portrait/duplicate JARs.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
