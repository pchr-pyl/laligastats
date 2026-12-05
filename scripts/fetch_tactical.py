# -*- coding: utf-8 -*-
"""WhoScored + FotMob La Liga tactical match fetcher & auto-mapper.

Phase 1: Maps match IDs using Spanish-aware `norm_name()` and produces graceful
null/empty tactical envelopes when live scraping keys or feeds are unavailable.
Phase 3: Populates full WhoScored pass networks / shot maps / PPDA and FotMob momentum.

Usage:
  python scripts/fetch_tactical.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import LATEST_SEASON, RAW_DIR, env_flag, norm_name, write_json

WHOSCORED_LA_LIGA_TOURNAMENT_ID = 4
FOTMOB_LA_LIGA_LEAGUE_ID = 87


def make_match_key(date_str: str, home_raw: str, away_raw: str) -> str:
    return f"{date_str[:10]}|{norm_name(home_raw)}|{norm_name(away_raw)}"


def fetch_tactical(season: str) -> dict[str, Any]:
    out_dir = RAW_DIR / season / "tactical"
    out_dir.mkdir(parents=True, exist_ok=True)

    fx_path = RAW_DIR / season / "fbref_fixtures.json"
    if not fx_path.exists():
        fx_path = RAW_DIR / "league" / season / "fixtures.json"

    fixtures: list[dict[str, Any]] = []
    if fx_path.exists():
        fixtures = json.loads(fx_path.read_text(encoding="utf-8")).get("matches", [])

    played = [m for m in fixtures if m.get("played")]
    ws_enabled = bool(env_flag("WHOSCORED_ENABLED") or env_flag("FIRECRAWL_API_KEY"))
    fm_enabled = bool(env_flag("FOTMOB_ENABLED"))

    id_map: dict[str, dict[str, Any]] = {}
    for m in played:
        mid = m.get("matchId")
        if not mid:
            continue
        h_name = (m.get("home") or {}).get("name", "")
        a_name = (m.get("away") or {}).get("name", "")
        key = make_match_key(m.get("date", ""), h_name, a_name)
        id_map[mid] = {
            "matchId": mid,
            "matchKey": key,
            "date": m.get("date", ""),
            "homeSlug": norm_name(h_name),
            "awaySlug": norm_name(a_name),
            "whoscoredId": None,
            "fotmobId": None,
            "sourceMode": "whoscored_only_fallback" if ws_enabled and not fm_enabled else "pending_phase3",
        }

    manifest = {
        "season": season,
        "league": "La Liga",
        "whoscoredTournamentId": WHOSCORED_LA_LIGA_TOURNAMENT_ID,
        "fotmobLeagueId": FOTMOB_LA_LIGA_LEAGUE_ID,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "playedMatches": len(played),
        "mappedMatches": len(id_map),
        "whoscoredAvailable": False,
        "fotmobAvailable": False,
        "matches": id_map,
    }
    write_json(out_dir / "tactical_index.json", manifest)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Auto-map La Liga WhoScored/FotMob tactical IDs.")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    res = fetch_tactical(args.season)
    print(
        f"[fetch_tactical] season={res['season']} played={res['playedMatches']} "
        f"mapped={res['mappedMatches']}"
    )


if __name__ == "__main__":
    main()
