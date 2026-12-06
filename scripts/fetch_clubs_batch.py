# -*- coding: utf-8 -*-
"""Batch-fetch all 2026-2027 club pages from data/manifest.json via Firecrawl,
then emit data/batch_clubs.json for tools/apply_batch.py.

Resumable: skips tmp files that already contain valid rawHtml.
Usage:
  python -X utf8 scripts/fetch_clubs_batch.py [--workers 4] [--force]
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
from fc_scrape import scrape
from la_liga_config import DATA_DIR, env_flag, load_dotenv_local

ROOT = Path(__file__).resolve().parent.parent
TMP_DIR = ROOT / "data" / "tmp_scrape" / "clubs"
SPEC_OUT = ROOT / "data" / "batch_clubs.json"


def tmp_path(entry: dict) -> Path:
    slug = entry["slug"]
    if entry["kind"] == "club_matchlog":
        name = f"{slug}-{entry['log']}"
    else:
        name = f"{slug}-{entry['kind']}"
    return TMP_DIR / f"{name}.json"


def valid_tmp(p: Path) -> bool:
    if not p.exists() or p.stat().st_size < 20000:
        return False
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
        html = d.get("rawHtml", "") if isinstance(d, dict) else ""
        return "stats_table" in html or "matchlog" in html or "lineup" in html
    except Exception:
        return False


def fetch_one(entry: dict, api_key: str) -> tuple[dict, bool, str]:
    p = tmp_path(entry)
    if valid_tmp(p) and not FORCE:
        return entry, True, "cached"
    html = None
    for attempt in range(1, 4):
        html = scrape(entry["url"], api_key, timeout=90)
        if html and len(html) > 20000:
            break
        time.sleep(10 * attempt)
    if not html or len(html) <= 20000:
        return entry, False, "fetch_failed"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps({"rawHtml": html}), encoding="utf-8")
    return entry, True, "fetched"


FORCE = False


def main() -> None:
    global FORCE
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    FORCE = args.force

    load_dotenv_local()
    api_key = env_flag("FIRECRAWL_API_KEY")
    if not api_key:
        raise SystemExit("FIRECRAWL_API_KEY not set")

    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    entries = [e for e in manifest if "/squads/" in e.get("url", "") and "2026-2027" in e["url"]]
    print(f"[clubs] {len(entries)} club page fetches")

    specs = []
    ok = fail = cached = 0
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(fetch_one, e, api_key): e for e in entries}
        for i, fut in enumerate(as_completed(futs), 1):
            entry, success, how = fut.result()
            if success:
                ok += 1
                if how == "cached":
                    cached += 1
                spec = {"tmp": str(tmp_path(entry)), "kind": entry["kind"], "slug": entry["slug"]}
                if entry["kind"] == "club_matchlog":
                    spec["log"] = entry["log"]
                specs.append(spec)
            else:
                fail += 1
                print(f"[clubs] FAIL {entry['kind']} {entry['slug']} {entry['url']}")
            if i % 10 == 0 or i == len(entries):
                print(f"[clubs] progress {i}/{len(entries)} ok={ok} fail={fail} cached={cached}")

    SPEC_OUT.write_text(json.dumps(specs, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"[clubs] spec -> {SPEC_OUT} ({len(specs)} specs, {fail} failed)")


if __name__ == "__main__":
    main()
