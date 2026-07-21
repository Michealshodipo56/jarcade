#!/usr/bin/env python3
"""
Stage 2: download touch games at 640×360 / 360×640 / 400×240 / 240×400 / 352×416
for titles not already in games/mobile/.

Landscape-first per title (via mobile_selection.py).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import unquote

import requests

from mobile_selection import (
    candidate_from_index_entry,
    normalize_game_key,
    pick_best_variant,
)

ROOT = Path(__file__).resolve().parent
INDEX_FILE = ROOT / "file_index.json"
MOBILE_DIR = ROOT / "mobile"
PROGRESS_FILE = ROOT / "download_stage2_progress.json"
PLAN_FILE = ROOT / "download_stage2_plan.json"

JAR_MAGIC = b"PK\x03\x04"

STAGE2_SIZES = frozenset(
    {
        (640, 360),
        (360, 640),
        (400, 240),
        (240, 400),
        (352, 416),
    }
)


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            return json.load(f)
    return {"downloaded": {}, "failed": [], "skipped": []}


def save_progress(progress: dict) -> None:
    with PROGRESS_FILE.open("w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2)


def owned_game_keys() -> set[str]:
    keys: set[str] = set()
    for path in MOBILE_DIR.glob("*.jar"):
        stem = path.stem
        if stem.endswith("_mobile"):
            stem = stem[: -len("_mobile")]
        keys.add(normalize_game_key(stem))
    return keys


def make_filename(entry_name: str, index: int) -> str:
    leaf = unquote(entry_name.rsplit("/", 1)[-1])
    leaf = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", leaf, flags=re.I)
    leaf = re.sub(r"\.jar$", "", leaf, flags=re.I)
    base = re.sub(r"[^a-zA-Z0-9]+", "_", leaf).strip("_")
    base = re.sub(r"_+", "_", base) or f"game_{index}"
    if len(base) > 160:
        base = base[:160]
    return f"{base}_mobile.jar"


def collect_plan() -> list[dict]:
    with INDEX_FILE.open(encoding="utf-8") as f:
        index = json.load(f)

    have = owned_game_keys()
    grouped: dict[str, list] = {}

    for entry in index:
        candidate = candidate_from_index_entry(entry)
        if not candidate:
            continue
        if (candidate.width, candidate.height) not in STAGE2_SIZES:
            continue
        key = normalize_game_key(candidate.path.stem)
        if not key or key in have:
            continue
        grouped.setdefault(key, []).append(candidate)

    plan: list[dict] = []
    for key in sorted(grouped):
        winner = pick_best_variant(grouped[key])
        if not winner:
            continue
        plan.append(
            {
                "gameKey": key,
                "name": winner.path.name,
                "url": winner.url,
                "width": winner.width,
                "height": winner.height,
                "orientation": winner.orientation,
            }
        )
    return plan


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
    parser = argparse.ArgumentParser(description="Stage 2 mobile downloads")
    parser.add_argument("--plan-only", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--delay", type=float, default=0.35)
    args = parser.parse_args()

    if not INDEX_FILE.exists():
        print(f"Missing {INDEX_FILE}", file=sys.stderr)
        return 1

    candidates = collect_plan()
    payload = {
        "stage": "2-mid-touch-sizes",
        "total": len(candidates),
        "sizes": sorted({f"{c['width']}x{c['height']}" for c in candidates}),
        "games": candidates,
    }
    PLAN_FILE.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Plan: {payload['total']} new games -> {PLAN_FILE.name}")

    if args.plan_only:
        return 0

    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_progress()
    done_urls = set(progress.get("downloaded", {}).keys())
    to_get = candidates[: args.limit] if args.limit > 0 else candidates

    downloaded = skipped = failed = 0
    for i, entry in enumerate(to_get, start=1):
        url = entry["url"]
        label = entry["name"]
        if url in done_urls:
            skipped += 1
            continue

        dest = MOBILE_DIR / make_filename(label, i)
        n = 1
        while dest.exists():
            dest = MOBILE_DIR / f"{dest.stem}_{n}_mobile.jar"
            n += 1

        print(
            f"[{i}/{len(to_get)}] GET {label} "
            f"({entry['orientation']} {entry['width']}x{entry['height']}) -> {dest.name}"
        )
        try:
            download_jar(url, dest)
            progress["downloaded"][url] = f"mobile/{dest.name}"
            done_urls.add(url)
            downloaded += 1
            save_progress(progress)
            time.sleep(args.delay)
        except Exception as exc:  # noqa: BLE001
            print(f"[{i}/{len(to_get)}] FAIL {label}: {exc}")
            progress.setdefault("failed", []).append(
                {"n": label, "u": url, "error": str(exc)}
            )
            failed += 1
            save_progress(progress)
            time.sleep(args.delay)

    save_progress(progress)
    print(
        f"\nStage 2 done. downloaded={downloaded} skipped={skipped} failed={failed} "
        f"mobile_total={len(list(MOBILE_DIR.glob('*.jar')))}"
    )
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
