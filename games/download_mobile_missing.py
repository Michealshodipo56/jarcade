#!/usr/bin/env python3
"""
Download mobile-resolution JAR variants for games that exist in games/desktop
but not yet in games/mobile.

Uses file_index.json to find phone-friendly builds (240x320, touch, 176x220, etc.)
of the same title. Falls back to copying the desktop JAR when no alternate exists.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import time
from pathlib import Path
from urllib.parse import unquote

import requests

ROOT = Path(__file__).resolve().parent
DESKTOP_DIR = ROOT / "desktop"
MOBILE_DIR = ROOT / "mobile"
INDEX_FILE = ROOT / "file_index.json"
PROGRESS_FILE = ROOT / "download_progress.json"

JAR_MAGIC = b"PK\x03\x04"

MOBILE_HINTS: list[tuple[str, int]] = [
    ("touch", 120),
    ("480x800", 115),
    ("360x640", 110),
    ("320x240", 105),
    ("240x320", 100),
    ("240x400", 98),
    ("208x208", 95),
    ("176x220", 92),
    ("176x208", 90),
    ("128x160", 85),
    ("128x128", 80),
    ("5800", 75),
    ("n97", 70),
    ("xpressmusic", 68),
    ("s40v2", 45),
    ("s40v3", 42),
    ("s60v3", 38),
]

DESKTOP_HINTS: list[tuple[str, int]] = [
    ("352x416", -45),
    ("640x480", -40),
    ("800x480", -40),
    ("1024x", -35),
    ("n80", -25),
    ("e60", -25),
]


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            return json.load(f)
    return {"downloaded": {}, "failed": []}


def save_progress(progress: dict) -> None:
    with PROGRESS_FILE.open("w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2)


def norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.lower())


def mobile_dest_for_desktop(desktop_path: Path) -> Path:
    name = desktop_path.name.replace("_desktop.jar", "_mobile.jar")
    if name == desktop_path.name:
        name = f"{desktop_path.stem}_mobile.jar"
    return MOBILE_DIR / name


def has_mobile_variant(desktop_path: Path) -> bool:
    dest = mobile_dest_for_desktop(desktop_path)
    if dest.exists():
        return True

    desktop_key = norm(desktop_path.stem.replace("_desktop", ""))
    for mobile_path in MOBILE_DIR.glob("*.jar"):
        mobile_key = norm(mobile_path.stem.replace("_mobile", ""))
        if not desktop_key or not mobile_key:
            continue
        shorter, longer = sorted((desktop_key, mobile_key), key=len)
        if len(shorter) >= 10 and shorter in longer:
            return True
    return False


def path_keys_from_url(url: str) -> dict[str, str]:
    inner = unquote(url.split(".zip/", 1)[-1] if ".zip/" in url else url.rsplit("/", 1)[-1])
    jar_name = inner.split("/")[-1]
    folder = inner.split("/")[-2] if "/" in inner else ""
    jar_stem = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", jar_name, flags=re.I)
    jar_stem = re.sub(r"\.jar$", "", jar_stem, flags=re.I)
    return {
        "folder": norm(folder),
        "jar": norm(jar_stem),
    }


def keys_from_desktop_stem(stem: str) -> dict[str, str]:
    base = stem.replace("_desktop", "")
    # Prefer trailing game slug after collection prefixes.
    parts = re.split(r"(?<=[a-z])(?=[A-Z])|_", base)
    tail = "".join(parts[-3:]) if parts else base
    tail = norm(tail)
    return {"folder": tail, "jar": tail}


def score_entry(entry: dict) -> int:
    text = (entry.get("name", "") + " " + entry.get("url", "")).lower()
    score = 0
    for hint, pts in MOBILE_HINTS:
        if hint in text:
            score += pts
    for hint, pts in DESKTOP_HINTS:
        if hint in text:
            score += pts
    if "/mobile_games/" in text or "mobile games" in text:
        score += 8
    if "nokia games" in text:
        score += 6
    if "samsung" in text and "240x320" in text:
        score += 10
    return score


def entry_keys(entry: dict) -> dict[str, str]:
    return path_keys_from_url(entry["url"])


def jars_match(a: str, b: str, min_len: int = 8) -> bool:
    if not a or not b:
        return False
    if a == b:
        return True
    shorter, longer = sorted((a, b), key=len)
    if len(shorter) < min_len:
        return False
    return shorter in longer


def build_search_index(index: list[dict]) -> dict[str, list[dict]]:
    """Map normalized jar stems to candidate index entries."""
    lookup: dict[str, list[dict]] = {}
    for entry in index:
        jar_key = entry_keys(entry)["jar"]
        if len(jar_key) < 6:
            continue
        lookup.setdefault(jar_key, []).append(entry)
        # Also index significant substrings for near-miss jar names.
        for length in (12, 10, 8):
            if len(jar_key) >= length:
                lookup.setdefault(jar_key[:length], []).append(entry)
    return lookup


def find_mobile_candidate(
    desktop_path: Path,
    desktop_url: str | None,
    lookup: dict[str, list[dict]],
) -> tuple[dict | None, str]:
    if desktop_url:
        keys = path_keys_from_url(desktop_url)
        source = "url"
    else:
        keys = keys_from_desktop_stem(desktop_path.stem)
        source = "stem"

    jar_key = keys["jar"]
    if len(jar_key) < 8:
        return None, source

    seen_urls: set[str] = set()
    candidates: list[tuple[int, dict]] = []

    probe_keys = {jar_key}
    for length in (14, 12, 10, 8):
        if len(jar_key) >= length:
            probe_keys.add(jar_key[:length])

    for probe in probe_keys:
        for entry in lookup.get(probe, []):
            url = entry.get("url", "")
            if url in seen_urls:
                continue
            if desktop_url and url == desktop_url:
                continue
            entry_jar = entry_keys(entry)["jar"]
            if not jars_match(jar_key, entry_jar):
                continue
            seen_urls.add(url)
            candidates.append((score_entry(entry), entry))

    if not candidates:
        return None, source

    candidates.sort(key=lambda item: item[0], reverse=True)
    best_score, best = candidates[0]

    if desktop_url:
        desktop_score = score_entry({"name": desktop_url, "url": desktop_url})
        if best_score <= desktop_score:
            for score, entry in candidates[1:]:
                if score > desktop_score:
                    return entry, source
            return None, source

    return best, source


def download_jar(url: str, dest: Path, retries: int = 3) -> None:
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            with requests.get(url, stream=True, timeout=180) as resp:
                resp.raise_for_status()
                tmp = dest.with_suffix(dest.suffix + ".part")
                size = 0
                with tmp.open("wb") as f:
                    for chunk in resp.iter_content(chunk_size=65536):
                        if chunk:
                            f.write(chunk)
                            size += len(chunk)
                if size < 512:
                    tmp.unlink(missing_ok=True)
                    raise ValueError(f"download too small ({size} bytes)")
                with tmp.open("rb") as f:
                    if f.read(4) != JAR_MAGIC:
                        tmp.unlink(missing_ok=True)
                        raise ValueError("not a valid jar/zip file")
                tmp.replace(dest)
                return
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            dest.unlink(missing_ok=True)
            dest.with_suffix(dest.suffix + ".part").unlink(missing_ok=True)
            if attempt < retries:
                time.sleep(2 * attempt)
    raise RuntimeError(str(last_err))


def main() -> int:
    parser = argparse.ArgumentParser(description="Download mobile JARs for desktop-only games")
    parser.add_argument("--limit", type=int, default=0, help="Max downloads (0 = all)")
    parser.add_argument("--delay", type=float, default=0.35, help="Seconds between downloads")
    parser.add_argument("--dry-run", action="store_true", help="Plan only, do not download")
    args = parser.parse_args()

    if not INDEX_FILE.exists():
        print(f"Missing {INDEX_FILE}", file=sys.stderr)
        return 1

    with INDEX_FILE.open(encoding="utf-8") as f:
        index = json.load(f)
    lookup = build_search_index(index)

    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_progress()
    url_by_desktop = {path: url for url, path in progress.get("downloaded", {}).items()}

    pending: list[tuple[Path, str | None]] = []
    for desktop_path in sorted(DESKTOP_DIR.glob("*.jar")):
        if has_mobile_variant(desktop_path):
            continue
        rel = f"desktop/{desktop_path.name}"
        pending.append((desktop_path, url_by_desktop.get(rel)))

    if args.limit > 0:
        pending = pending[: args.limit]

    downloaded = 0
    copied = 0
    skipped = 0
    failed = 0
    no_match: list[str] = []

    print(f"Desktop-only games to process: {len(pending)}")

    for i, (desktop_path, desktop_url) in enumerate(pending, start=1):
        dest = mobile_dest_for_desktop(desktop_path)
        candidate, match_source = find_mobile_candidate(desktop_path, desktop_url, lookup)

        if args.dry_run:
            if candidate:
                print(
                    f"[{i}] PLAN {desktop_path.name} -> {dest.name} "
                    f"(score={score_entry(candidate)}, via={match_source})"
                )
            else:
                print(f"[{i}] COPY  {desktop_path.name} -> {dest.name} (no better mobile build)")
            continue

        print(f"[{i}] {desktop_path.name}")
        try:
            if candidate and candidate.get("url"):
                print(f"     GET  {candidate['name'][-90:]}")
                download_jar(candidate["url"], dest)
                progress.setdefault("downloaded", {})[candidate["url"]] = str(
                    dest.relative_to(ROOT)
                )
                downloaded += 1
            else:
                print("     COPY desktop jar (no distinct mobile build found)")
                shutil.copy2(desktop_path, dest)
                copied += 1

            save_progress(progress)
            time.sleep(args.delay)
        except Exception as exc:  # noqa: BLE001
            print(f"     FAIL {exc}")
            progress.setdefault("failed", []).append(
                {
                    "desktop": desktop_path.name,
                    "dest": dest.name,
                    "error": str(exc),
                }
            )
            failed += 1
            save_progress(progress)
            if not candidate:
                no_match.append(desktop_path.name)
            time.sleep(args.delay)

    if not args.dry_run:
        mobile_total = len(list(MOBILE_DIR.glob("*.jar")))
        print(
            f"\nDone. downloaded={downloaded} copied={copied} failed={failed} "
            f"mobile_total={mobile_total}"
        )
        if no_match:
            print(f"No distinct mobile match for {len(no_match)} games (used desktop copy).")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
