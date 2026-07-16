#!/usr/bin/env python3
"""
Download .jar games from a category JSON file (games/categories/{name}.json).

Each entry: {"n": "Game Name", "u": "https://archive.org/download/..."}

Usage:
  python3 download_category.py strategy --limit 100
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

ROOT = Path(__file__).resolve().parent
DESKTOP_DIR = ROOT / "desktop"
MOBILE_DIR = ROOT / "mobile"
PROGRESS_FILE = ROOT / "download_progress.json"

JAR_MAGIC = b"PK\x03\x04"


def load_progress() -> dict:
    if PROGRESS_FILE.exists():
        with PROGRESS_FILE.open(encoding="utf-8") as f:
            return json.load(f)
    return {"downloaded": {}, "failed": []}


def save_progress(progress: dict) -> None:
    with PROGRESS_FILE.open("w", encoding="utf-8") as f:
        json.dump(progress, f, indent=2)


def jar_stem_from_url(url: str) -> tuple[str, str]:
    jar = unquote(url.rsplit("/", 1)[-1])
    jar = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", jar, flags=re.I)
    jar = re.sub(r"\.jar$", "", jar, flags=re.I)
    loose = jar.lower()
    tight = re.sub(r"[^a-z0-9]", "", loose)
    return loose, tight


def normalize_label(label: str) -> str:
    return re.sub(r"[^a-z0-9]", "", label.lower())


def build_existing_index() -> tuple[set[str], set[str]]:
    """Return (url_set, fingerprint_set) for files already on disk."""
    urls: set[str] = set()
    progress = load_progress()
    urls.update(progress.get("downloaded", {}).keys())

    fingerprints: set[str] = set()
    for folder in (DESKTOP_DIR, MOBILE_DIR):
        if not folder.is_dir():
            continue
        for path in folder.iterdir():
            if not path.is_file():
                continue
            stem = path.name.lower()
            for suffix in ("_desktop.jar", "_mobile.jar", ".jar"):
                if stem.endswith(suffix):
                    stem = stem[: -len(suffix)]
                    break
            fingerprints.add(stem)
            fingerprints.add(re.sub(r"[^a-z0-9]", "", stem))
    return urls, fingerprints


def already_have(url: str, name: str, urls: set[str], fingerprints: set[str]) -> bool:
    if url in urls:
        return True

    _, jar_tight = jar_stem_from_url(url)
    name_tight = normalize_label(name)

    if len(jar_tight) >= 4 and jar_tight in fingerprints:
        return True
    if len(name_tight) >= 4 and name_tight in fingerprints:
        return True

    loose, _ = jar_stem_from_url(url)
    for folder in (DESKTOP_DIR, MOBILE_DIR):
        if not folder.is_dir():
            continue
        for path in folder.iterdir():
            fn_tight = re.sub(r"[^a-z0-9]", "", path.name.lower())
            if jar_tight and len(jar_tight) >= 4 and jar_tight in fn_tight:
                return True
            if name_tight and len(name_tight) >= 4 and name_tight in fn_tight:
                return True
            if loose and loose.replace(" ", "") in fn_tight:
                return True
    return False


def make_filename(category: str, name: str, url: str, index: int) -> str:
    _, jar_tight = jar_stem_from_url(url)
    inner = unquote(url.split(".zip/", 1)[-1]) if ".zip/" in url else unquote(url.rsplit("/", 1)[-1])
    inner = re.sub(r"\s*-\s*Mastiwap\.Com\.jar$", "", inner, flags=re.I)
    inner = re.sub(r"\.jar$", "", inner, flags=re.I)

    parts = inner.split("/")
    if len(parts) >= 2:
        head = re.sub(r"[^a-zA-Z0-9]+", "_", parts[0]).strip("_")
        if head.startswith("_"):
            head = head[1:]
        tail = "".join(re.sub(r"[^a-zA-Z0-9]+", "", p) for p in parts[1:])
        base = f"{head}_{tail}" if head else tail
    else:
        base = re.sub(r"[^a-zA-Z0-9]+", "_", inner).strip("_")

    if not base:
        base = re.sub(r"[^a-zA-Z0-9]+", "_", name).strip("_") or jar_tight or f"game_{index}"

    base = re.sub(r"_+", "_", base)
    if len(base) > 180:
        base = base[:180]
    return f"{base}_desktop.jar"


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
    parser = argparse.ArgumentParser(description="Download games from a category JSON file")
    parser.add_argument("category", help="Category key, e.g. strategy")
    parser.add_argument("--limit", type=int, default=100, help="Max entries to process from the list")
    parser.add_argument("--delay", type=float, default=0.4, help="Seconds between downloads")
    args = parser.parse_args()

    category_file = ROOT / "categories" / f"{args.category}.json"
    if not category_file.exists():
        print(f"Missing {category_file}", file=sys.stderr)
        return 1

    with category_file.open(encoding="utf-8") as f:
        games = json.load(f)

    DESKTOP_DIR.mkdir(parents=True, exist_ok=True)
    MOBILE_DIR.mkdir(parents=True, exist_ok=True)

    progress = load_progress()
    urls, fingerprints = build_existing_index()

    to_process = games[: args.limit]
    downloaded = 0
    skipped = 0
    failed = 0

    print(f"Processing first {len(to_process)} entries from {category_file.name}")

    for i, game in enumerate(to_process, start=1):
        name = game.get("n", f"game_{i}")
        url = game.get("u", "")
        if not url:
            print(f"[{i}] SKIP (no url): {name}")
            skipped += 1
            continue

        if already_have(url, name, urls, fingerprints):
            print(f"[{i}] SKIP (exists): {name}")
            skipped += 1
            continue

        filename = make_filename(args.category, name, url, i)
        dest = DESKTOP_DIR / filename
        if dest.exists():
            print(f"[{i}] SKIP (file): {name} -> {filename}")
            skipped += 1
            progress["downloaded"][url] = str(dest.relative_to(ROOT))
            continue

        # Avoid filename collisions
        n = 1
        while dest.exists():
            dest = DESKTOP_DIR / f"{dest.stem}_{n}_desktop.jar"
            n += 1

        print(f"[{i}] GET {name} -> {dest.name}")
        try:
            download_jar(url, dest)
            rel = str(dest.relative_to(ROOT))
            progress["downloaded"][url] = rel
            urls.add(url)
            fingerprints.add(re.sub(r"[^a-z0-9]", "", dest.stem.lower()))
            downloaded += 1
            save_progress(progress)
            time.sleep(args.delay)
        except Exception as exc:  # noqa: BLE001
            print(f"[{i}] FAIL {name}: {exc}")
            progress["failed"].append({"n": name, "u": url, "error": str(exc)})
            failed += 1
            save_progress(progress)
            time.sleep(args.delay)

    save_progress(progress)
    print(
        f"\nDone. downloaded={downloaded} skipped={skipped} failed={failed} "
        f"desktop_total={len(list(DESKTOP_DIR.glob('*.jar')))}"
    )
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
