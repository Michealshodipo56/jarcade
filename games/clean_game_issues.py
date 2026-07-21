#!/usr/bin/env python3
"""Remove duplicate / stale rows from game-issues.json using test_manifest.json."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "games" / "test_manifest.json"
ISSUES = ROOT / "game-issues.json"


def main() -> int:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    valid_ids = {g["id"] for g in manifest.get("games", [])}

    if not ISSUES.exists():
        print(f"No {ISSUES}")
        return 0

    issues = json.loads(ISSUES.read_text(encoding="utf-8"))
    cleaned: dict = {}
    dropped: list[str] = []

    for game_id, entry in issues.items():
        if game_id in valid_ids:
            cleaned[game_id] = entry
            continue
        if re.search(r"-mobile-\d+$", game_id):
            dropped.append(game_id)
            continue
        dropped.append(game_id)

    ISSUES.write_text(json.dumps(cleaned, indent=2) + "\n", encoding="utf-8")
    print(f"Kept {len(cleaned)} issue rows, removed {len(dropped)} stale/duplicate rows")
    if dropped:
        for gid in dropped[:15]:
            print(f"  - {gid}")
        if len(dropped) > 15:
            print(f"  ... and {len(dropped) - 15} more")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
