# -*- coding: utf-8 -*-
"""Fetch real FBref La Liga player standard stats for historical seasons (2025-2026, 2024-2025)
via Firecrawl (`formats: ["rawHtml"]`, `maxAge: 0`).

FBref wraps the main player `stats_standard` table inside HTML comments on league `/stats/` pages,
so this parser uncomments HTML comments before locating `table#stats_standard`.

Usage:
  python -X utf8 scripts/fetch_fbref_historical_players.py --seasons 2025-2026 2024-2025
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup as BS, Comment

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_fbref import firecrawl_scrape
from la_liga_config import (
    RAW_DIR,
    RAW_HTML_DIR,
    env_flag,
    load_clubs_by_slug,
    load_dotenv_local,
    norm_name,
    round2,
    write_json,
)

STATS_URL_TMPL = "https://fbref.com/en/comps/12/{season}/stats/{season}-La-Liga-Stats"


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").replace("\xa0", " ")).strip()


def _to_int(val: str | None) -> int | None:
    if not val:
        return None
    s = re.sub(r"[^\d\-]", "", val.strip())
    if not s or s == "-":
        return None
    try:
        return int(s)
    except ValueError:
        return None


def _to_float(val: str | None) -> float | None:
    if not val:
        return None
    s = val.strip().replace(",", "").replace("%", "")
    if not s:
        return None
    try:
        return round2(float(s))
    except ValueError:
        return None


def parse_fbref_league_players_html(html: str, season: str) -> list[dict[str, Any]]:
    soup = BS(html, "html.parser")
    table = soup.find("table", id="stats_standard")

    # FBref often embeds player stats tables inside HTML comments
    if not table:
        for comment in soup.find_all(string=lambda t: isinstance(t, Comment)):
            if "stats_standard" in comment:
                csoup = BS(str(comment), "html.parser")
                table = csoup.find("table", id="stats_standard")
                if table:
                    break

    if not table:
        return []

    clubs_by_slug = load_clubs_by_slug()
    tbody = table.find("tbody") or table
    players: list[dict[str, Any]] = []

    for tr in tbody.find_all("tr", recursive=False):
        if "thead" in (tr.get("class") or []) or "spacer" in (tr.get("class") or []):
            continue
        cells: dict[str, str] = {}
        for cell in tr.find_all(["th", "td"], recursive=False):
            stat = cell.get("data-stat")
            if stat:
                cells[stat] = _clean(cell.get_text(" ", strip=True))
        name = cells.get("player", "")
        team_raw = cells.get("team", "")
        if not name or not team_raw or name.lower() == "player":
            continue
        slug = norm_name(team_raw)
        if slug not in clubs_by_slug:
            continue

        nat_raw = cells.get("nationality", "")
        nat = nat_raw.split()[-1] if nat_raw else None
        pos_raw = cells.get("position", "")
        primary_pos = pos_raw.split(",")[0].strip() if pos_raw else "MF"
        if primary_pos not in ("GK", "DF", "MF", "FW"):
            primary_pos = "MF"
        age_raw = cells.get("age", "")
        age = _to_int(age_raw.split("-")[0]) if age_raw else None
        mp = _to_int(cells.get("games")) or 0
        starts = _to_int(cells.get("games_starts")) or 0
        mins = _to_int(cells.get("minutes")) or 0
        if mp <= 0 and mins <= 0:
            continue
        n90 = max(mins / 90.0, 0.1)
        gls = _to_int(cells.get("goals")) or 0
        ast = _to_int(cells.get("assists")) or 0
        xg = _to_float(cells.get("xg"))
        xa = _to_float(cells.get("xg_assist"))
        prog_p = _to_int(cells.get("progressive_passes"))
        prog_c = _to_int(cells.get("progressive_carries"))
        crdy = _to_int(cells.get("cards_yellow")) or 0
        crdr = _to_int(cells.get("cards_red")) or 0

        pid = f"{slug}-{re.sub(r'[^a-z0-9]+', '-', norm_name(name)).strip('-')}"
        players.append(
            {
                "id": pid,
                "name": name,
                "clubSlug": slug,
                "position": primary_pos,
                "nationality": nat,
                "age": age,
                "appearances": mp,
                "starts": starts,
                "minutes": mins,
                "goals": gls,
                "assists": ast,
                "xg": xg,
                "xa": xa,
                "goalsPer90": round2(gls / n90) if mins >= 90 else 0.0,
                "assistsPer90": round2(ast / n90) if mins >= 90 else 0.0,
                "xgPer90": round2(xg / n90) if (xg is not None and mins >= 90) else None,
                "xaPer90": round2(xa / n90) if (xa is not None and mins >= 90) else None,
                "progressivePassesPer90": round2(prog_p / n90) if (prog_p is not None and mins >= 90) else None,
                "progressiveCarriesPer90": round2(prog_c / n90) if (prog_c is not None and mins >= 90) else None,
                "yellowCards": crdy,
                "redCards": crdr,
            }
        )

    players.sort(key=lambda p: (-p["minutes"], -p["goals"], -p["assists"]))
    return players


def fetch_season_players(season: str, api_key: str, *, force: bool = False) -> dict[str, Any]:
    html_path = RAW_HTML_DIR / "league" / season / "stats.html"
    out_path = RAW_DIR / season / "fbref_players.json"

    html: str | None = None
    if html_path.exists() and html_path.stat().st_size > 20000 and not force:
        html = html_path.read_text(encoding="utf-8", errors="replace")
    else:
        url = STATS_URL_TMPL.format(season=season)
        html = firecrawl_scrape(url, api_key, timeout=75)
        if html:
            html_path.parent.mkdir(parents=True, exist_ok=True)
            html_path.write_text(html, encoding="utf-8")

    if not html:
        return {"season": season, "ok": False, "players": 0}

    players = parse_fbref_league_players_html(html, season)
    if players:
        write_json(
            out_path,
            {
                "season": season,
                "source": "fbref",
                "fetchedAt": datetime.now(timezone.utc).isoformat(),
                "players": players,
            },
        )
    return {"season": season, "ok": bool(players), "players": len(players)}


def main() -> None:
    load_dotenv_local()
    api_key = env_flag("FIRECRAWL_API_KEY")
    parser = argparse.ArgumentParser(description="Fetch FBref La Liga historical player standard stats.")
    parser.add_argument("--seasons", nargs="+", default=["2025-2026", "2024-2025"])
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    results = []
    for idx, s in enumerate(args.seasons):
        res = fetch_season_players(s, api_key, force=args.force)
        results.append(res)
        if idx + 1 < len(args.seasons):
            time.sleep(2.0)
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
