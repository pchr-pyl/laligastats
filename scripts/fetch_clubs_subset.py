# -*- coding: utf-8 -*-
"""Fetch a subset of club pages (by fbrefSlug) via Firecrawl -> data/batch_clubs_subset.json.

Resumable like fetch_clubs_batch.py: skips tmp files that already contain valid rawHtml.
Usage:
  python -X utf8 scripts/fetch_clubs_subset.py Osasuna Elche Athletic-Club --workers 2
"""
from __future__ import annotations

import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import fetch_clubs_batch as fcb
from la_liga_config import DATA_DIR, env_flag, load_dotenv_local

ROOT = Path(__file__).resolve().parent.parent
SPEC_OUT = ROOT / "data" / "batch_clubs_subset.json"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("slugs", nargs="+")
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    fcb.FORCE = args.force

    load_dotenv_local()
    api_key = env_flag("FIRECRAWL_API_KEY")
    if not api_key:
        raise SystemExit("FIRECRAWL_API_KEY not set")

    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    wanted = set(args.slugs)
    entries = [e for e in manifest if "/squads/" in e.get("url", "") and "2026-2027" in e["url"] and e["slug"] in wanted]
    print(f"[clubs-subset] {len(entries)} fetches for {sorted(wanted)}")

    specs = []
    ok = fail = cached = 0
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(fcb.fetch_one, e, api_key): e for e in entries}
        for i, fut in enumerate(as_completed(futs), 1):
            entry, success, how = fut.result()
            if success:
                ok += 1
                if how == "cached":
                    cached += 1
                spec = {"tmp": str(fcb.tmp_path(entry)), "kind": entry["kind"], "slug": entry["slug"]}
                if entry["kind"] == "club_matchlog":
                    spec["log"] = entry["log"]
                specs.append(spec)
            else:
                fail += 1
                print(f"[clubs-subset] FAIL {entry['kind']} {entry['slug']}")
            if i % 10 == 0 or i == len(entries):
                print(f"[clubs-subset] progress {i}/{len(entries)} ok={ok} fail={fail} cached={cached}")

    SPEC_OUT.write_text(json.dumps(specs, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"[clubs-subset] spec -> {SPEC_OUT} ({len(specs)} specs, {fail} failed)")


if __name__ == "__main__":
    main()
