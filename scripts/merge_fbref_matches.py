# -*- coding: utf-8 -*-
"""Merge parsed FBref match report HTMLs into public/data/match/<id>.json.

PRESERVES any existing real `tactical` payloads (e.g. Sofascore shot maps, xG flow,
momentum) and existing real Sofascore `home.xg`/`away.xg`, while populating real FBref
`events`, `lineups`, `bench`, `stats`, `players`, `venue`/`attendance`/`referee`,
and explicit `provenance` tags with strict 2-decimal precision (`round2`).

Usage:
  python -X utf8 scripts/merge_fbref_matches.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
    PUBLIC_DATA_DIR,
    RAW_HTML_DIR,
    sanitize_numbers,
    write_json,
)
from parse_fbref_match import parse_fbref_match_html


def merge_fbref_matches(season: str = LATEST_SEASON) -> dict[str, Any]:
    html_dir = RAW_HTML_DIR / "matches"
    match_dir = PUBLIC_DATA_DIR / "match"
    if not html_dir.exists() or not match_dir.exists():
        return {"season": season, "merged": 0, "skipped": 0, "preservedTactical": 0}

    merged = 0
    skipped = 0
    preserved_tactical = 0
    total_events = 0
    total_players = 0

    for html_path in sorted(html_dir.glob("*.html")):
        mid = html_path.stem
        target = match_dir / f"{mid}.json"
        if not target.exists():
            skipped += 1
            continue

        try:
            html = html_path.read_text(encoding="utf-8", errors="replace")
            parsed = parse_fbref_match_html(html)
        except Exception as exc:
            print(f"[merge_fbref_matches] Parse error for {mid}: {exc}")
            skipped += 1
            continue

        # Must have at least one substantive block to merge
        has_lineups = bool(parsed["home"]["lineup"] or parsed["away"]["lineup"])
        has_events = bool(parsed["events"])
        has_stats = bool(parsed["stats"])
        has_players = bool(parsed["players"])
        if not (has_lineups or has_events or has_stats or has_players):
            skipped += 1
            continue

        match_data = json.loads(target.read_text(encoding="utf-8"))
        if match_data.get("season") and match_data["season"] != season:
            skipped += 1
            continue

        # Preserve any existing real tactical payload (e.g. Sofascore)
        existing_tact = match_data.get("tactical")
        if isinstance(existing_tact, dict) and existing_tact.get("source"):
            preserved_tactical += 1

        # Update metadata only when present in FBref HTML
        if parsed.get("venue"):
            match_data["venue"] = parsed["venue"]
        if parsed.get("attendance") is not None:
            match_data["attendance"] = parsed["attendance"]
        if parsed.get("referee"):
            match_data["referee"] = parsed["referee"]

        for side in ("home", "away"):
            p_side = parsed[side]
            m_side = match_data.get(side) or {}
            if p_side.get("formation"):
                m_side["formation"] = p_side["formation"]
            if p_side.get("manager"):
                m_side["manager"] = p_side["manager"]
            # Preserve existing real Sofascore xG if present; else use FBref xG if present
            if m_side.get("xg") is None and p_side.get("xg") is not None:
                m_side["xg"] = p_side["xg"]
            if p_side.get("lineup"):
                m_side["lineup"] = p_side["lineup"]
            if p_side.get("bench"):
                m_side["bench"] = p_side["bench"]
            match_data[side] = m_side

        if has_events:
            match_data["events"] = parsed["events"]
            total_events += len(parsed["events"])
        if has_stats:
            match_data["stats"] = parsed["stats"]
        if has_players:
            match_data["players"] = parsed["players"]
            total_players += len(parsed["players"])

        prov = match_data.get("provenance") if isinstance(match_data.get("provenance"), dict) else {}
        if has_events:
            prov["events"] = "fbref"
        if has_stats:
            prov["stats"] = "fbref"
        if has_lineups:
            prov["lineups"] = "fbref"
        if has_players:
            prov["players"] = "fbref"
        if parsed["home"].get("formation") or parsed["away"].get("formation"):
            prov["formation"] = "fbref"
        match_data["provenance"] = prov

        # Re-assert preserved tactical untouched
        match_data["tactical"] = existing_tact

        write_json(target, sanitize_numbers(match_data))
        merged += 1

    return {
        "season": season,
        "merged": merged,
        "skipped": skipped,
        "preservedTactical": preserved_tactical,
        "totalEvents": total_events,
        "totalPlayers": total_players,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge parsed FBref match HTMLs into public/data/match/*.json.")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    summary = merge_fbref_matches(args.season)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
