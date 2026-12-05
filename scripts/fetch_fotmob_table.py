# -*- coding: utf-8 -*-
"""Fetch La Liga team xG / xGA / xPoints table from FotMob league page __NEXT_DATA__.

FotMob embeds the full "Expected Goals" standings table (xg, xgConceded, xPoints)
inside the league overview HTML, so no API token is required. Used as fallback
when Understat is unavailable; output is consumed by build_all.py via
`data/raw/<season>/fotmob_table.json`.

Usage:
  python scripts/fetch_fotmob_table.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import LATEST_SEASON, RAW_DIR, norm_name, round2, write_json

FOTMOB_LEAGUE_URL = "https://www.fotmob.com/leagues/87/overview/laliga"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
NEXT_DATA_RE = re.compile(
    r'<script id="__NEXT_DATA__" type="application/json"[^>]*>(.*?)</script>', re.S
)


def _season_to_fotmob(season: str) -> str:
    start, end = season.split("-")
    return f"{start}/{end}"


def fetch_fotmob_table(season: str) -> dict[str, Any]:
    out_dir = RAW_DIR / season
    out_dir.mkdir(parents=True, exist_ok=True)

    result: dict[str, Any] = {
        "season": season,
        "league": "La Liga",
        "url": FOTMOB_LEAGUE_URL,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "available": False,
        "source": "fotmob",
        "teams": {},
    }

    req = urllib.request.Request(FOTMOB_LEAGUE_URL, headers={"User-Agent": UA})
    html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", errors="replace")
    m = NEXT_DATA_RE.search(html)
    if not m:
        result["note"] = "__NEXT_DATA__ not found in FotMob league page."
        write_json(out_dir / "fotmob_table.json", result)
        return result

    page = json.loads(m.group(1))
    props = (page.get("props") or {}).get("pageProps") or {}

    # Confirm the page is showing the requested season
    available = props.get("allAvailableSeasons") or []
    wanted = _season_to_fotmob(season)
    current = (available[0] if available else "") or (props.get("details") or {}).get("season", "")
    if available and current != wanted:
        result["note"] = f"FotMob page season={current!r}, expected {wanted!r}."
        write_json(out_dir / "fotmob_table.json", result)
        return result

    # table.xg may live under several pageProps keys depending on active tab
    xg_rows: list[dict[str, Any]] = []
    for container in (props.get("table"), props.get("overview", {}).get("table")):
        if not isinstance(container, list) or not container:
            continue
        tbl = (container[0] or {}).get("data", {}).get("table", {})
        rows = tbl.get("xg")
        if isinstance(rows, list) and rows:
            xg_rows = rows
            break

    if not xg_rows:
        result["note"] = "No xG table found in FotMob __NEXT_DATA__."
        write_json(out_dir / "fotmob_table.json", result)
        return result

    teams: dict[str, Any] = {}
    for row in xg_rows:
        name = row.get("teamName") or row.get("name") or ""
        slug = norm_name(name)
        if not slug:
            continue
        xg = row.get("xg")
        xga = row.get("xgConceded")
        xpts = row.get("xPoints")
        teams[slug] = {
            "slug": slug,
            "fotmobName": name,
            "played": row.get("played"),
            "xG": round2(float(xg)) if xg is not None else None,
            "xGA": round2(float(xga)) if xga is not None else None,
            "xGD": round2(float(xg) - float(xga))
            if xg is not None and xga is not None
            else None,
            "xPTS": round2(float(xpts)) if xpts is not None else None,
        }

    result["available"] = len(teams) > 0
    result["teams"] = teams
    write_json(out_dir / "fotmob_table.json", result)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch FotMob La Liga xG table.")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    res = fetch_fotmob_table(args.season)
    print(
        f"[fetch_fotmob_table] season={res['season']} available={res['available']} "
        f"teams={len(res['teams'])} note={res.get('note')}"
    )


if __name__ == "__main__":
    main()
