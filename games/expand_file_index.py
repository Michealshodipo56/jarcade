#!/usr/bin/env python3
"""
Append new .jar entries to file_index.json from archive.org collections.

Aligned with DOWNLOAD_RULES.md:
  - Index stores all distinct (game name, resolution) variants
  - Landscape-first / largest-size selection happens at download time
  - Existing entries are never modified — append only

Saves after each collection so progress survives interruption.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

try:
    from remotezip import RemoteZip
except ImportError:
    print("Install remotezip: pip install remotezip", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "file_index.json"
IA_BASE = "https://archive.org/download"
API_DELAY = 0.5

# Priority order from user request. Landscape catalog listed early for value,
# but all collections are processed.
COLLECTIONS: list[tuple[str, str]] = [
    ("320x240JavaGames", "320x240 Landscape Java Games (priority)"),
    ("HugeJavaMobileGameDump", "Huge Java Mobile Game Dump"),
    ("mobiles24j2me", "Mobiles24 Complete Archive"),
    ("Over5000MobileGames", "J2ME Archives 5000+ games"),
    ("1000_J2ME_Games_Pack", "J2ME 1000 games pack"),
    ("gameloft-j2me-android", "Gameloft J2ME Collection"),
    ("300mobilejavagames", "300+ Java games pack"),
    ("mobile-games", "JAR Mobile Games Collection"),
    ("dump_waptrick_240x320_128x160", "Waptrick dump"),
]

SIZE_RE = re.compile(r"(\d{2,4})\s*[xX×]\s*(\d{2,4})")
DEVICE_RE = re.compile(
    r"(?i)[_\s-]?(nokia|samsung|sony|ericsson|se|lg|htc|motorola|waptrick|"
    r"mastiwap|s60|s40|s80|n95|n97|5800|xperia|hd2|i900|s8000|b7610|"
    r"6230|5300|e71|n80|n70|kp500|gw520|s5230)[_\s-]?",
)


def fetch_metadata(identifier: str) -> dict:
    url = f"https://archive.org/metadata/{identifier}"
    req = urllib.request.Request(url, headers={"User-Agent": "JARCADE-indexer/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.load(resp)


def ia_url(identifier: str, *parts: str) -> str:
    encoded = "/".join(urllib.parse.quote(p, safe="") for p in parts)
    return f"{IA_BASE}/{identifier}/{encoded}"


def ia_path(identifier: str, *parts: str) -> str:
    return f"//archive.org/download/{identifier}/{'/'.join(parts)}"


def parse_resolution(text: str) -> str | None:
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
    if not best:
        return None
    return f"{best[0]}x{best[1]}"


def orientation_from_resolution(resolution: str | None) -> str | None:
    if not resolution:
        return None
    w, h = map(int, resolution.split("x"))
    if w > h:
        return "landscape"
    if h > w:
        return "portrait"
    return "square"


def clean_game_name(raw: str) -> str:
    name = raw.replace("\\", "/").split("/")[-1]
    name = re.sub(r"\.jar$", "", name, flags=re.I)
    name = re.sub(r"\s*-\s*Mastiwap\.Com$", "", name, flags=re.I)
    name = re.sub(r"[_-]?\d{5,}$", "", name)
    name = SIZE_RE.sub("", name)
    name = DEVICE_RE.sub(" ", name)
    name = re.sub(r"[_-]+", " ", name)
    name = re.sub(r"\s+", " ", name).strip(" -_")
    if not name:
        name = raw.split("/")[-1]
        name = re.sub(r"\.jar$", "", name, flags=re.I)
    return name.title() if name else "Unknown Game"


def make_entry(identifier: str, file_path: str, raw_label: str | None = None) -> dict:
    label = raw_label or file_path
    resolution = parse_resolution(label) or parse_resolution(file_path)
    display = clean_game_name(label)
    parts = file_path.split("/")
    entry: dict = {
        "name": display,
        "path": ia_path(identifier, *parts),
        "url": ia_url(identifier, *parts),
        "source": identifier,
    }
    if resolution:
        entry["resolution"] = resolution
        orient = orientation_from_resolution(resolution)
        if orient:
            entry["orientation"] = orient
    return entry


def jars_in_zip(identifier: str, zip_name: str) -> list[str]:
    url = ia_url(identifier, zip_name)
    try:
        with RemoteZip(url) as rz:
            return [
                n
                for n in rz.namelist()
                if n.lower().endswith(".jar") and not n.endswith("/")
            ]
    except Exception as exc:  # noqa: BLE001
        print(f"    ZIP ERROR {zip_name}: {exc}", file=sys.stderr)
        return []


def entry_sort_key(entry: dict) -> tuple:
    """Prefer landscape when ordering new entries within a batch."""
    orient = entry.get("orientation") or ""
    orient_rank = 0 if orient == "landscape" else 1 if orient == "portrait" else 2
    res = entry.get("resolution") or "0x0"
    try:
        w, h = map(int, res.split("x"))
        area = w * h
    except ValueError:
        area = 0
    return (orient_rank, -area, entry.get("name", "").lower())


class IndexExpander:
    def __init__(self, entries: list[dict]) -> None:
        self.entries = entries
        self.previous_count = len(entries)
        self.total_added = 0
        self.duplicates_skipped = 0
        self.seen_keys: set[tuple[str, str]] = set()
        self.seen_urls: set[str] = set()

        for entry in entries:
            self.seen_urls.add(entry.get("url", ""))
            self.seen_keys.add(self._dedup_key(entry))

    def _dedup_key(self, entry: dict) -> tuple[str, str]:
        raw = entry.get("name", "")
        resolution = entry.get("resolution") or parse_resolution(raw) or ""
        display = clean_game_name(raw)
        norm = re.sub(r"[^a-z0-9]", "", display.lower())
        return (norm, resolution)

    def consider(self, entry: dict, batch: list[dict]) -> bool:
        url = entry.get("url", "")
        if url in self.seen_urls:
            self.duplicates_skipped += 1
            return False
        key = self._dedup_key(entry)
        if key in self.seen_keys:
            self.duplicates_skipped += 1
            return False
        self.seen_keys.add(key)
        self.seen_urls.add(url)
        batch.append(entry)
        return True

    def save(self) -> None:
        with OUTPUT.open("w", encoding="utf-8") as f:
            json.dump(self.entries, f, indent=2)

    def process_collection(self, identifier: str, label: str) -> int:
        print(f"\n=== STAGE: {label} ({identifier}) ===")
        batch: list[dict] = []
        try:
            meta = fetch_metadata(identifier)
            time.sleep(API_DELAY)
        except Exception as exc:  # noqa: BLE001
            print(f"  API ERROR: {exc}", file=sys.stderr)
            return 0

        files = meta.get("files", [])
        jars = [f["name"] for f in files if f.get("name", "").lower().endswith(".jar")]
        zips = [
            f["name"]
            for f in files
            if f.get("name", "").lower().endswith(".zip")
            and not f.get("name", "").endswith("_jp2.zip")
        ]
        print(f"  metadata: {len(jars)} top-level .jar, {len(zips)} .zip")

        for jar_name in jars:
            entry = make_entry(identifier, jar_name, jar_name)
            self.consider(entry, batch)

        for zip_name in zips:
            inner = jars_in_zip(identifier, zip_name)
            print(f"  {zip_name[:70]}: {len(inner)} jars inside")
            for inner_path in inner:
                full_path = f"{zip_name}/{inner_path}"
                entry = make_entry(identifier, full_path, inner_path)
                self.consider(entry, batch)
            time.sleep(0.2)

        if not jars and not zips:
            other = [
                f.get("name", "")
                for f in files
                if f.get("name", "").lower().endswith((".rar", ".7z"))
            ]
            if other:
                print(f"  SKIP non-jar archive (cannot list without download): {other[0][:80]}")
            apk_count = sum(1 for f in files if f.get("name", "").lower().endswith(".apk"))
            if apk_count:
                print(f"  SKIP {apk_count} .apk files (not J2ME .jar)")

        batch.sort(key=entry_sort_key)
        self.entries.extend(batch)
        self.total_added += len(batch)
        self.save()
        print(f"  → added {len(batch)} new | total now {len(self.entries)}")
        print(f"  STAGE COMPLETE: {identifier} — confirm to continue if staged")
        return len(batch)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--only",
        nargs="*",
        default=None,
        help="Only process these collection identifiers",
    )
    parser.add_argument(
        "--skip-huge",
        action="store_true",
        help="Skip HugeJavaMobileGameDump and mobiles24j2me (already mostly indexed)",
    )
    args = parser.parse_args()

    if not OUTPUT.exists():
        print(f"Missing {OUTPUT}", file=sys.stderr)
        return 1

    print("DOWNLOAD_RULES: landscape-first / largest-size apply at download time.")
    print("INDEX: append all unique (name, resolution) variants; never edit existing.\n")
    print("Loading existing file_index.json …")
    with OUTPUT.open(encoding="utf-8") as f:
        entries: list[dict] = json.load(f)

    expander = IndexExpander(entries)
    print(f"Previous count: {expander.previous_count}")

    collections = COLLECTIONS
    if args.only:
        want = set(args.only)
        collections = [c for c in COLLECTIONS if c[0] in want]
    if args.skip_huge:
        collections = [
            c
            for c in collections
            if c[0] not in {"HugeJavaMobileGameDump", "mobiles24j2me"}
        ]

    for identifier, label in collections:
        expander.process_collection(identifier, label)
        time.sleep(API_DELAY)

    print("\n--- SUMMARY ---")
    print(f"Previous count:      {expander.previous_count}")
    print(f"New entries added:   {expander.total_added}")
    print(f"Total:               {len(expander.entries)}")
    print(f"Duplicates skipped:  {expander.duplicates_skipped}")
    print(f"Written to:          {OUTPUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
