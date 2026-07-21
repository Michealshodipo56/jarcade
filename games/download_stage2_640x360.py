#!/usr/bin/env python3
"""
Stage 2: download 640×360 landscape and 360×640 portrait JARs.

Policy per game title:
  1. Prefer 640×360 landscape
  2. Fall back to 360×640 portrait
  3. Skip titles that already have a mobile JAR unless the new build is
     landscape and the existing file is portrait-only (then replace)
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
    JarCandidate,
    candidate_from_index_entry,
    candidate_from_path,
    group_by_game,
    normalize_game_key,
    pick_best_variant,
)

ROOT = Path(__file__).resolve().parent
INDEX_FILE = ROOT / "file_index.json"
MOBILE_DIR = ROOT / "mobile"
PROGRESS_FILE = ROOT / "download_stage2_progress.json"
PLAN_FILE = ROOT / "download_stage2_plan.json"

JAR_MAGIC = b"PK\x03\x04"

SIZE_PATTERNS = [
    re.compile(r"(?:^|[^\d])(640)\s*[x×]\s*(360)(?:[^\d]|$)", re.I),
    re.compile(r"(?:^|[^\d])(360)\s*[x×]\s*(640)(?:[^\d]|$)", re.I),
]


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            return json.load(f)
    return {"downloaded": {}, "failed": [], "replaced": []}


def save_progress(progress: dict) -> None:
    with PROGRESS_FILE.open("w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2)


def jar_basename(name_or_url: str) -> str:
    leaf = unquote(name_or_url.rsplit("/", 1)[-1])
    leaf = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", leaf, flags=re.I)
    leaf = re.sub(r"\.jar$", "", leaf, flags=re.I)
    return leaf


def make_filename(entry: JarCandidate, index: int) -> str:
    base = jar_basename(entry.name)
    base = re.sub(r"[^a-zA-Z0-9]+", "_", base).strip("_")
    base = re.sub(r"_+", "_", base)
    if not base:
        base = f"game_{index}"
    if base.lower().endswith("_mobile"):
        base = base[: -len("_mobile")]
    if len(base) > 160:
        base = base[:160]
    return f"{base}_mobile.jar"


def collect_candidates() -> list[JarCandidate]:
    with INDEX_FILE.open(encoding="utf-8") as f:
        index = json.load(f)

    seen_url: set[str] = set()
    candidates: list[JarCandidate] = []

    for entry in index:
        name = entry.get("name") or ""
        url = entry.get("url") or ""
        if not url.lower().endswith(".jar"):
            continue
        if not any(pat.search(name) for pat in SIZE_PATTERNS):
            continue
        if url in seen_url:
            continue
        seen_url.add(url)
        candidate = candidate_from_index_entry(entry)
        if candidate and candidate.width and candidate.height:
            candidates.append(candidate)

    winners: list[JarCandidate] = []
    for group in group_by_game(candidates).values():
        winner = pick_best_variant(group)
        if winner:
            winners.append(winner)
    winners.sort(key=lambda c: normalize_game_key(c.path.stem))
    return winners


def existing_by_key() -> dict[str, Path]:
    out: dict[str, Path] = {}
    for path in MOBILE_DIR.glob("*.jar"):
        key = normalize_game_key(path.stem)
        if key:
            out[key] = path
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


def should_skip(existing: Path, winner: JarCandidate) -> bool:
    existing_c = candidate_from_path(existing)
    if winner.is_landscape and existing_c.is_portrait:
        return False
    if winner.area > existing_c.area:
        return False
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Stage 2: download 640x360 / 360x640 JARs")
    parser.add_argument("--plan-only", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--delay", type=float, default=0.35)
    args = parser.parse_args()

    if not INDEX_FILE.exists():
        print(f"Missing {INDEX_FILE}", file=sys.stderr)
        return 1

    winners = collect_candidates()
    existing = existing_by_key()
    plan_items = []
    for winner in winners:
        key = normalize_game_key(jar_basename(winner.name))
        plan_items.append(
            {
                "gameKey": key,
                "name": winner.name,
                "url": winner.url,
                "resolution": f"{winner.width}x{winner.height}",
                "orientation": winner.orientation,
                "hasExisting": key in existing,
            }
        )

    plan = {
        "stage": "2-640x360-landscape-first",
        "total": len(plan_items),
        "landscape": sum(1 for p in plan_items if "640x360" in p["resolution"]),
        "portrait": sum(1 for p in plan_items if "360x640" in p["resolution"]),
        "alreadyInLibrary": sum(1 for p in plan_items if p["hasExisting"]),
        "games": plan_items,
    }
    PLAN_FILE.write_text(json.dumps(plan, indent=2), encoding="utf-8")
    print(
        f"Plan: {plan['total']} titles "
        f"(landscape={plan['landscape']}, portrait={plan['portrait']}, "
        f"already={plan['alreadyInLibrary']}) -> {PLAN_FILE.name}"
    )

    if args.plan_only:
        return 0

    MOBILE_DIR.mkdir(parents=True, exist_ok=True)
    progress = load_progress()
    done_urls = set(progress.get("downloaded", {}).keys())

    to_get = winners[: args.limit] if args.limit > 0 else winners
    downloaded = 0
    skipped = 0
    replaced = 0
    failed = 0

    for i, winner in enumerate(to_get, start=1):
        key = normalize_game_key(jar_basename(winner.name))
        label = jar_basename(winner.name)
        url = winner.url

        if url in done_urls:
            skipped += 1
            continue

        existing_path = existing.get(key)
        if existing_path and should_skip(existing_path, winner):
            print(f"[{i}/{len(to_get)}] SKIP have {existing_path.name}")
            skipped += 1
            continue

        filename = make_filename(winner, i)
        dest = MOBILE_DIR / filename
        n = 1
        while dest.exists() and dest != existing_path:
            dest = MOBILE_DIR / f"{Path(filename).stem}_{n}_mobile.jar"
            n += 1

        action = "REPLACE" if existing_path else "GET"
        print(
            f"[{i}/{len(to_get)}] {action} {label} "
            f"({winner.orientation} {winner.width}x{winner.height}) -> {dest.name}"
        )
        try:
            download_jar(url, dest)
            progress["downloaded"][url] = f"mobile/{dest.name}"
            done_urls.add(url)
            downloaded += 1
            if existing_path and existing_path != dest and existing_path.exists():
                existing_path.unlink()
                progress.setdefault("replaced", []).append(
                    {"key": key, "removed": existing_path.name, "added": dest.name}
                )
                existing[key] = dest
                replaced += 1
            else:
                existing[key] = dest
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
        f"\nStage 2 done. downloaded={downloaded} replaced={replaced} "
        f"skipped={skipped} failed={failed} mobile_total={mobile_total}"
    )
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
