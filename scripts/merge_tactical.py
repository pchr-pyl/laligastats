# -*- coding: utf-8 -*-
"""Merge WhoScored + FotMob tactical match payloads into public/data/match/<id>.json.

Supports WhoScored-only fallback when FotMob is unavailable, and gracefully leaves
existing match payloads intact when no external tactical files exist yet (Phase 1).

Usage:
  python scripts/merge_tactical.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import LATEST_SEASON, PUBLIC_DATA_DIR, RAW_DIR, sanitize_numbers, write_json


def merge_tactical(season: str) -> dict[str, Any]:
    tactical_dir = RAW_DIR / season / "tactical"
    match_dir = PUBLIC_DATA_DIR / "match"
    merged_count = 0
    skipped_count = 0

    if not tactical_dir.exists() or not match_dir.exists():
        return {"season": season, "merged": 0, "skipped": 0}

    for tf in sorted(tactical_dir.glob("*.json")):
        if tf.name == "tactical_index.json":
            continue
        mid = tf.stem
        target = match_dir / f"{mid}.json"
        if not target.exists():
            skipped_count += 1
            continue
        raw_tact = json.loads(tf.read_text(encoding="utf-8"))
        match_data = json.loads(target.read_text(encoding="utf-8"))

        ws = raw_tact.get("whoscored")
        fm = raw_tact.get("fotmob")
        if not ws and not fm:
            skipped_count += 1
            continue

        tactical = match_data.get("tactical") or {}
        tactical["available"] = True
        tactical["source"] = (
            "whoscored+fotmob" if (ws and fm) else ("whoscored" if ws else "fotmob")
        )
        if ws:
            for k in ("passNetwork", "shots", "ppda", "fieldTilt", "zones", "heatmap"):
                if k in ws:
                    tactical[k] = ws[k]
        if fm:
            for k in ("momentum", "xgFlow", "shotMap"):
                if k in fm:
                    tactical[k] = fm[k]

        match_data["tactical"] = sanitize_numbers(tactical)
        write_json(target, match_data)
        merged_count += 1

    return {"season": season, "merged": merged_count, "skipped": skipped_count}


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge tactical data into match JSONs.")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    res = merge_tactical(args.season)
    print(f"[merge_tactical] season={res['season']} merged={res['merged']} skipped={res['skipped']}")


if __name__ == "__main__":
    main()
