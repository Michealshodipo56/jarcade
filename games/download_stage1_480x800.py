#!/usr/bin/env python3
"""
Stage 1: download 800×480 landscape JARs, falling back to 480×800 portrait.

One winner per game title:
  - Prefer landscape (800×480)
  - Fall back to portrait (480×800) only when no landscape build exists
  - Prefer touch-capable builds when choosing the winner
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
    candidate_from_path,
    existing_by_key,
    is_better_candidate,
    normalize_game_key,
    select_landscape_first,
)

ROOT = Path(__file__).resolve().parent
INDEX_FILE = ROOT / "file_index.json"
MOBILE_DIR = ROOT / "mobile"
PROGRESS_FILE = ROOT / "download_stage1_progress.json"
PLAN_FILE = ROOT / "download_stage1_plan.json"

JAR_MAGIC = b"PK\x03\x04"
STAGE1_SIZES = frozenset({(800, 480), (480, 800)})


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            return json.load(f)
    return {"downloaded": {}, "failed": [], "skipped": []}


def save_progress(progress: dict) -> None:
    with PROGRESS_FILE.open("w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2)


def jar_basename(name_or_url: str) -> str:
    leaf = unquote(name_or_url.rsplit("/", 1)[-1])
    leaf = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", leaf, flags=re.I)
    leaf = re.sub(r"\.jar$", "", leaf, flags=re.I)
    return leaf


def make_filename(entry: dict, index: int) -> str:
    base = jar_basename(entry["name"])
    base = re.sub(r"[^a-zA-Z0-9]+", "_", base).strip("_")
    base = re.sub(r"_+", "_", base)
    if not base:
        base = f"game_{index}"
    if len(base) > 160:
        base = base[:160]
    return f"{base}_mobile.jar"


def collect_candidates() -> list[dict]:
    with INDEX_FILE.open(encoding="utf-8") as f:
        index = json.load(f)

    seen_url: set[str] = set()
    raw = []
    for entry in index:
        candidate = candidate_from_index_entry(entry)
        if not candidate or not candidate.url:
            continue
        if (candidate.width, candidate.height) not in STAGE1_SIZES:
            continue
        if candidate.url in seen_url:
            continue
        seen_url.add(candidate.url)
        raw.append(candidate)

    out: list[dict] = []
    for winner in select_landscape_first(raw):
        out.append(
            {
                "name": winner.name,
                "url": winner.url,
                "orient": winner.orientation,
                "touchHint": winner.touch,
                "jar": jar_basename(winner.name) or winner.path.stem,
                "width": winner.width,
                "height": winner.height,
                "gameKey": normalize_game_key(winner.path.stem),
            }
        )
    out.sort(key=lambda e: (e["orient"] != "landscape", e["jar"].lower()))
    return out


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
    parser = argparse.ArgumentParser(
        description="Stage 1: landscape 800x480 first, portrait 480x800 fallback"
    )
    parser.add_argument("--plan-only", action="store_true", help="Write plan JSON and exit")
    parser.add_argument("--limit", type=int, default=0, help="Max downloads (0 = all)")
    parser.add_argument("--delay", type=float, default=0.35, help="Seconds between downloads")
    args = parser.parse_args()

    if not INDEX_FILE.exists():
        print(f"Missing {INDEX_FILE}", file=sys.stderr)
        return 1

    candidates = collect_candidates()
    plan = {
        "stage": "1-landscape-800x480-then-portrait-480x800",
        "total": len(candidates),
        "portrait480x800": sum(1 for c in candidates if c["orient"] == "portrait"),
        "landscape800x480": sum(1 for c in candidates if c["orient"] == "landscape"),
        "touchHinted": sum(1 for c in candidates if c["touchHint"]),
        "games": candidates,
    }
    PLAN_FILE.write_text(json.dumps(plan, indent=2), encoding="utf-8")
    print(
        f"Plan: {plan['total']} titles "
        f"(landscape={plan['landscape800x480']}, portrait={plan['portrait480x800']}, "
        f"touchHint={plan['touchHinted']}) -> {PLAN_FILE.name}"
    )

    if args.plan_only:
        return 0

    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_progress()
    done_urls = set(progress.get("downloaded", {}).keys())

    to_get = candidates
    if args.limit > 0:
        to_get = candidates[: args.limit]

    owned = existing_by_key(MOBILE_DIR)
    downloaded = 0
    skipped = 0
    replaced = 0
    failed = 0

    for i, entry in enumerate(to_get, start=1):
        url = entry["url"]
        label = entry["jar"]
        filename = make_filename(entry, i)
        dest = MOBILE_DIR / filename
        existing_path = owned.get(entry["gameKey"])
        winner = candidate_from_index_entry({"name": entry["name"], "url": url})

        if existing_path and winner and not is_better_candidate(
            winner, candidate_from_path(existing_path)
        ):
            print(f"[{i}/{len(to_get)}] SKIP have {existing_path.name}")
            skipped += 1
            continue

        if url in done_urls and not existing_path:
            print(f"[{i}/{len(to_get)}] SKIP {label}")
            skipped += 1
            continue

        n = 1
        while dest.exists() and dest != existing_path:
            dest = MOBILE_DIR / f"{Path(filename).stem}_{n}_mobile.jar"
            n += 1

        action = "REPLACE" if existing_path else "GET"
        print(f"[{i}/{len(to_get)}] {action} {label} ({entry['orient']}) -> {dest.name}")
        try:
            download_jar(url, dest)
            progress["downloaded"][url] = f"mobile/{dest.name}"
            done_urls.add(url)
            downloaded += 1
            if existing_path and existing_path != dest and existing_path.exists():
                existing_path.unlink()
                replaced += 1
            owned[entry["gameKey"]] = dest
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
    mobile_total = len(list(MOBILE_DIR.glob("*.jar")))
    print(
        f"\nStage 1 done. downloaded={downloaded} replaced={replaced} "
        f"skipped={skipped} failed={failed} mobile_total={mobile_total}"
    )
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
