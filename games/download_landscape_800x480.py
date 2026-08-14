#!/usr/bin/env python3
"""
Download 800×480 landscape JARs (one winner per title, touch preferred)
into games/mobile/, then remove portrait builds of the same games.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import unquote

import requests

from mobile_selection import (
    candidate_from_index_entry,
    candidate_from_path,
    existing_by_key,
    normalize_game_key,
    pick_best_variant,
)

ROOT = Path(__file__).resolve().parent
INDEX_FILE = ROOT / "file_index.json"
MOBILE_DIR = ROOT / "mobile"
PROGRESS_FILE = ROOT / "download_landscape_800x480_progress.json"
PLAN_FILE = ROOT / "download_landscape_800x480_plan.json"
CURATE_SCRIPT = ROOT / "curate_mobile.py"
MANIFEST_SCRIPT = ROOT / "build_test_manifest.py"

JAR_MAGIC = b"PK\x03\x04"
LANDSCAPE_800X480_RE = re.compile(
    r"(\d{2,4})\s*[xX×]\s*(\d{2,4})",
    re.I,
)


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            return json.load(f)
    return {"downloaded": {}, "failed": [], "skipped": []}


def save_progress(progress: dict) -> None:
    with PROGRESS_FILE.open("w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2)


def is_landscape_800x480_jar(name: str) -> bool:
    jar = name.split("/")[-1]
    match = LANDSCAPE_800X480_RE.search(jar)
    if not match:
        return False
    w, h = int(match.group(1)), int(match.group(2))
    return w == 800 and h == 480


def collect_landscape_entries() -> list[dict]:
    with INDEX_FILE.open(encoding="utf-8") as f:
        index = json.load(f)

    seen_urls: set[str] = set()
    grouped: dict[str, list] = {}

    for item in index:
        name = item.get("name") or ""
        url = item.get("url") or ""
        if not url.lower().endswith(".jar"):
            continue
        if not is_landscape_800x480_jar(name) and not is_landscape_800x480_jar(url):
            continue
        if url in seen_urls:
            continue
        seen_urls.add(url)

        candidate = candidate_from_index_entry(item)
        if not candidate:
            continue
        key = normalize_game_key(candidate.path.stem)
        if not key:
            continue
        grouped.setdefault(key, []).append(candidate)

    entries: list[dict] = []
    for key in sorted(grouped):
        winner = pick_best_variant(grouped[key])
        if not winner:
            continue
        entries.append(
            {
                "name": winner.name,
                "url": winner.url,
                "jar": winner.path.name,
                "gameKey": key,
            }
        )
    return entries


def make_filename(entry: dict, index: int) -> str:
    jar = unquote(entry["jar"])
    base = re.sub(r"\.jar$", "", jar, flags=re.I)
    base = re.sub(r"[^a-zA-Z0-9]+", "_", base).strip("_")
    base = re.sub(r"_+", "_", base)
    if not base:
        base = f"game_{index}"
    if len(base) > 160:
        base = base[:160]
    return f"{base}_mobile.jar"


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


def remove_portraits_replaced_by_landscape(entries: list[dict]) -> list[str]:
    landscape_keys = {e["gameKey"] for e in entries}
    owned = existing_by_key(MOBILE_DIR)
    removed: list[str] = []
    for key, path in list(owned.items()):
        if key not in landscape_keys:
            continue
        existing = candidate_from_path(path)
        if existing.is_landscape:
            continue
        path.unlink()
        removed.append(path.name)
    return removed


def run_curate_and_manifest() -> None:
    subprocess.run(
        [sys.executable, str(CURATE_SCRIPT), "--apply"],
        cwd=ROOT,
        check=True,
    )
    subprocess.run(
        [sys.executable, str(MANIFEST_SCRIPT)],
        cwd=ROOT,
        check=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Download all 800x480 landscape JARs and prefer them over portrait"
    )
    parser.add_argument("--plan-only", action="store_true")
    parser.add_argument("--delay", type=float, default=0.35)
    args = parser.parse_args()

    if not INDEX_FILE.exists():
        print(f"Missing {INDEX_FILE}", file=sys.stderr)
        return 1

    entries = collect_landscape_entries()
    unique_games = len({e["gameKey"] for e in entries})
    plan = {
        "stage": "landscape-800x480-all",
        "totalJars": len(entries),
        "uniqueGames": unique_games,
        "games": entries,
    }
    PLAN_FILE.write_text(json.dumps(plan, indent=2), encoding="utf-8")
    print(
        f"Plan: {plan['totalJars']} landscape JARs across "
        f"{plan['uniqueGames']} game titles -> {PLAN_FILE.name}"
    )

    if args.plan_only:
        return 0

    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_progress()
    done_urls = set(progress.get("downloaded", {}).keys())

    downloaded = 0
    skipped = 0
    failed = 0

    for i, entry in enumerate(entries, start=1):
        url = entry["url"]
        label = entry["jar"]
        filename = make_filename(entry, i)
        dest = MOBILE_DIR / filename

        if url in done_urls:
            skipped += 1
            continue

        n = 1
        while dest.exists():
            dest = MOBILE_DIR / f"{Path(filename).stem}_{n}_mobile.jar"
            n += 1

        print(f"[{i}/{len(entries)}] GET {label} -> {dest.name}")
        try:
            download_jar(url, dest)
            progress["downloaded"][url] = f"mobile/{dest.name}"
            done_urls.add(url)
            downloaded += 1
            save_progress(progress)
            time.sleep(args.delay)
        except Exception as exc:  # noqa: BLE001
            print(f"[{i}/{len(entries)}] FAIL {label}: {exc}")
            progress.setdefault("failed", []).append(
                {"n": label, "u": url, "error": str(exc)}
            )
            failed += 1
            save_progress(progress)
            time.sleep(args.delay)

    removed_portraits = remove_portraits_replaced_by_landscape(entries)
    if removed_portraits:
        print(f"\nRemoved {len(removed_portraits)} portrait build(s) replaced by landscape:")
        for name in removed_portraits:
            print(f"  - {name}")

    print("\nRunning landscape-first curation...")
    run_curate_and_manifest()

    landscape_count = sum(
        1
        for path in MOBILE_DIR.glob("*.jar")
        if is_landscape_800x480_jar(path.name)
    )
    mobile_total = len(list(MOBILE_DIR.glob("*.jar")))
    print(
        f"\nDone. downloaded={downloaded} skipped={skipped} failed={failed} "
        f"landscape_800x480={landscape_count} mobile_total={mobile_total}"
    )
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
