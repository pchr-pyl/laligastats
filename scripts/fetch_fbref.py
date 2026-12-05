# -*- coding: utf-8 -*-
"""Fetch La Liga fixtures, tables, and squad stats from FBref (Firecrawl) or zero-key fallbacks.

Usage:
  python scripts/fetch_fbref.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup as BS

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    ALL_SEASONS,
    COMP_MAP,
    FBREF_BASE,
    FBREF_KEEPERADV_URL_TMPL,
    FBREF_LEAGUE_URL_TMPL,
    FBREF_SCHEDULE_URL_TMPL,
    HISTORICAL_SEASONS,
    LATEST_SEASON,
    OPENFOOTBALL_URL_TMPL,
    RAW_DIR,
    RAW_HTML_DIR,
    THESPORTSDB_API_BASE,
    THESPORTSDB_LEAGUE_ID,
    env_flag,
    load_clubs_by_fbref_id,
    load_clubs_by_slug,
    load_dotenv_local,
    norm_name,
    round2,
    season_short,
    write_json,
)

FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v1/scrape"
UA = "LaLigaStatsPipeline/1.0 (+https://laligastats.pages.dev)"


def http_get_json(url: str, timeout: int = 20) -> Any | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception as exc:
        print(f"[fetch_fbref] HTTP GET failed for {url}: {exc}")
        return None


def firecrawl_scrape(url: str, api_key: str, timeout: int = 60) -> str | None:
    payload = json.dumps(
        {
            "url": url,
            "formats": ["rawHtml"],
            "maxAge": 0,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        FIRECRAWL_ENDPOINT,
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8", errors="replace"))
        data = body.get("data") if isinstance(body, dict) else None
        if isinstance(data, dict) and data.get("rawHtml"):
            return str(data["rawHtml"])
        if isinstance(body, dict) and body.get("rawHtml"):
            return str(body["rawHtml"])
        print(f"[fetch_fbref] Firecrawl response missing rawHtml for {url}")
        return None
    except Exception as exc:
        print(f"[fetch_fbref] Firecrawl error for {url}: {exc}")
        return None


def _cell_text(el: Any) -> str:
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True))


def _squad_from_href(href: str | None) -> tuple[str | None, str | None]:
    if not href:
        return None, None
    m = re.search(r"/en/squads/([0-9a-f]+)/([^/]+)", href)
    if not m:
        return None, None
    return m.group(1), re.sub(r"-Stats$", "", m.group(2))


def _to_num(val: str) -> int | float | None:
    s = (val or "").strip().replace(",", "").replace("%", "").replace("+", "")
    if not s:
        return None
    try:
        if "." in s:
            return round2(float(s))
        return int(s)
    except ValueError:
        return None


def parse_fbref_league_html(html: str, season: str) -> dict[str, Any]:
    """Extract overall table, home/away splits, and squad stat tables from FBref league HTML."""
    soup = BS(html, "html.parser")
    by_fid = load_clubs_by_fbref_id()

    def parse_stat_table(tid: str) -> list[dict[str, Any]]:
        t = soup.find("table", id=tid)
        if not t:
            return []
        tbody = t.find("tbody") or t
        rows = []
        for tr in tbody.find_all("tr", recursive=False):
            if "thead" in (tr.get("class") or []) or "spacer" in (tr.get("class") or []):
                continue
            row: dict[str, Any] = {}
            for cell in tr.find_all(["th", "td"], recursive=False):
                stat = cell.get("data-stat")
                if not stat:
                    continue
                txt = _cell_text(cell)
                row[stat] = txt
                if stat == "team":
                    a = cell.find("a")
                    fid, fslug = _squad_from_href(a.get("href") if a else None)
                    row["fbrefId"] = fid
                    row["fbrefSlug"] = fslug
                    club = by_fid.get(fid or "")
                    row["slug"] = club["slug"] if club else norm_name(txt)
            if row.get("team") and row.get("slug"):
                rows.append(row)
        return rows

    overall_id = f"results{season}121_overall"
    home_away_id = f"results{season}121_home_away"
    if not soup.find("table", id=overall_id):
        t_any = soup.find("table", id=re.compile(r"results.*overall"))
        overall_id = t_any.get("id", overall_id) if t_any else overall_id
    if not soup.find("table", id=home_away_id):
        t_any = soup.find("table", id=re.compile(r"results.*home_away"))
        home_away_id = t_any.get("id", home_away_id) if t_any else home_away_id

    tables = {
        "overall": parse_stat_table(overall_id),
        "home_away": parse_stat_table(home_away_id),
        "standard_for": parse_stat_table("stats_squads_standard_for"),
        "standard_against": parse_stat_table("stats_squads_standard_against"),
        "shooting_for": parse_stat_table("stats_squads_shooting_for"),
        "shooting_against": parse_stat_table("stats_squads_shooting_against"),
        "keeper_for": parse_stat_table("stats_squads_keeper_for"),
        "keeper_against": parse_stat_table("stats_squads_keeper_against"),
        "misc_for": parse_stat_table("stats_squads_misc_for"),
        "misc_against": parse_stat_table("stats_squads_misc_against"),
        "playing_time_for": parse_stat_table("stats_squads_playing_time_for"),
    }

    # Numeric normalization for squad tables
    squad_stats: dict[str, dict[str, Any]] = {}
    for row in tables["overall"]:
        slug = row["slug"]
        squad_stats[slug] = {
            "slug": slug,
            "fbrefId": row.get("fbrefId"),
            "rank": _to_num(row.get("rank", "")),
            "mp": _to_num(row.get("games", "")),
            "w": _to_num(row.get("wins", "")),
            "d": _to_num(row.get("ties", "")),
            "l": _to_num(row.get("losses", "")),
            "gf": _to_num(row.get("goals_for", "")),
            "ga": _to_num(row.get("goals_against", "")),
            "gd": _to_num(row.get("goal_diff", "")),
            "pts": _to_num(row.get("points", "")),
            "ppg": _to_num(row.get("points_avg", "")),
            "last5": row.get("last_5", ""),
            "attendancePerGame": _to_num(row.get("attendance_per_g", "")),
            "topScorers": row.get("top_team_scorers", ""),
            "topKeeper": row.get("top_keeper", ""),
        }

    for row in tables["standard_for"]:
        s = squad_stats.setdefault(row["slug"], {"slug": row["slug"]})
        s.update(
            {
                "playersUsed": _to_num(row.get("players_used", "")),
                "avgAge": _to_num(row.get("avg_age", "")),
                "possession": _to_num(row.get("possession", "")),
                "assists": _to_num(row.get("assists", "")),
                "pensMade": _to_num(row.get("pens_made", "")),
                "pensAtt": _to_num(row.get("pens_att", "")),
                "yellowCards": _to_num(row.get("cards_yellow", "")),
                "redCards": _to_num(row.get("cards_red", "")),
            }
        )

    for row in tables["shooting_for"]:
        s = squad_stats.setdefault(row["slug"], {"slug": row["slug"]})
        s.update(
            {
                "shots": _to_num(row.get("shots", "")),
                "shotsOnTarget": _to_num(row.get("shots_on_target", "")),
                "shotsOnTargetPct": _to_num(row.get("shots_on_target_pct", "")),
                "shotsPer90": _to_num(row.get("shots_per90", "")),
                "shotsOnTargetPer90": _to_num(row.get("shots_on_target_per90", "")),
                "goalsPerShot": _to_num(row.get("goals_per_shot", "")),
                "goalsPerShotOnTarget": _to_num(row.get("goals_per_shot_on_target", "")),
            }
        )

    for row in tables["shooting_against"]:
        s = squad_stats.setdefault(row["slug"], {"slug": row["slug"]})
        s.update(
            {
                "shotsAgainst": _to_num(row.get("shots", "")),
                "shotsOnTargetAgainst": _to_num(row.get("shots_on_target", "")),
                "shotsAgainstPer90": _to_num(row.get("shots_per90", "")),
            }
        )

    for row in tables["keeper_for"]:
        s = squad_stats.setdefault(row["slug"], {"slug": row["slug"]})
        s.update(
            {
                "saves": _to_num(row.get("gk_saves", "")),
                "savePct": _to_num(row.get("gk_save_pct", "")),
                "cleanSheets": _to_num(row.get("gk_clean_sheets", "")),
                "cleanSheetsPct": _to_num(row.get("gk_clean_sheets_pct", "")),
                "gaPer90": _to_num(row.get("gk_goals_against_per90", "")),
                "pensSaved": _to_num(row.get("gk_pens_saved", "")),
                "pensAllowed": _to_num(row.get("gk_pens_allowed", "")),
            }
        )

    for row in tables["misc_for"]:
        s = squad_stats.setdefault(row["slug"], {"slug": row["slug"]})
        s.update(
            {
                "fouls": _to_num(row.get("fouls", "")),
                "fouled": _to_num(row.get("fouled", "")),
                "offsides": _to_num(row.get("offsides", "")),
                "crosses": _to_num(row.get("crosses", "")),
                "interceptions": _to_num(row.get("interceptions", "")),
                "tacklesWon": _to_num(row.get("tackles_won", "")),
                "pensWon": _to_num(row.get("pens_won", "")),
                "pensConceded": _to_num(row.get("pens_conceded", "")),
                "ownGoals": _to_num(row.get("own_goals", "")),
                "secondYellows": _to_num(row.get("cards_yellow_red", "")),
            }
        )

    return {
        "season": season,
        "source": "fbref_html",
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "squadStats": squad_stats,
        "rawTables": tables,
    }


def fetch_openfootball_fallback(season: str) -> dict[str, Any] | None:
    """Zero-key fallback fetching official openfootball es.1.json fixtures."""
    url = OPENFOOTBALL_URL_TMPL.format(short=season_short(season))
    data = http_get_json(url)
    if not data or "matches" not in data:
        return None
    clubs_by_slug = load_clubs_by_slug()
    matches = []
    for idx, m in enumerate(data["matches"], start=1):
        round_str = str(m.get("round", ""))
        mw_m = re.search(r"(\d+)", round_str)
        mw = mw_m.group(1) if mw_m else ""
        h_slug = norm_name(m.get("team1", ""))
        a_slug = norm_name(m.get("team2", ""))
        h_club = clubs_by_slug.get(h_slug, {})
        a_club = clubs_by_slug.get(a_slug, {})
        raw_score = m.get("score")
        if isinstance(raw_score, dict):
            ft = raw_score.get("ft")
        elif isinstance(raw_score, list):
            ft = raw_score
        else:
            ft = None
        played = isinstance(ft, list) and len(ft) == 2 and ft[0] is not None and ft[1] is not None
        hs = int(ft[0]) if played else None
        as_ = int(ft[1]) if played else None
        matches.append(
            {
                "matchweek": mw,
                "day": "",
                "date": m.get("date", ""),
                "time": m.get("time", ""),
                "home": {
                    "name": h_club.get("name", m.get("team1", "")),
                    "slug": h_slug,
                    "fbrefId": h_club.get("fbrefId"),
                    "fbrefSlug": h_club.get("fbrefSlug"),
                },
                "away": {
                    "name": a_club.get("name", m.get("team2", "")),
                    "slug": a_slug,
                    "fbrefId": a_club.get("fbrefId"),
                    "fbrefSlug": a_club.get("fbrefSlug"),
                },
                "score": f"{hs}–{as_}" if played else "",
                "homeScore": hs,
                "awayScore": as_,
                "played": played,
                "attendance": "",
                "venue": h_club.get("stadium", ""),
                "referee": "",
                "matchId": f"{season.replace('-', '')}-mw{mw or '0'}-{h_slug[:3]}-{a_slug[:3]}-{idx:03d}",
                "reportUrl": None,
            }
        )
    return {
        "season": season,
        "competition": "La Liga",
        "source": "openfootball",
        "url": url,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "matches": matches,
    }


def fetch_thesportsdb_teams() -> dict[str, Any] | None:
    """Optional free TheSportsDB league metadata & team badge directory (key=123)."""
    url = f"{THESPORTSDB_API_BASE}/lookup_all_teams.php?id={THESPORTSDB_LEAGUE_ID}"
    data = http_get_json(url, timeout=15)
    if not data or not isinstance(data.get("teams"), list):
        return None
    teams = []
    for t in data["teams"]:
        slug = norm_name(t.get("strTeam", ""))
        teams.append(
            {
                "slug": slug,
                "idTeam": t.get("idTeam"),
                "name": t.get("strTeam"),
                "badge": t.get("strBadge") or t.get("strTeamBadge"),
                "stadium": t.get("strStadium"),
                "formedYear": t.get("intFormedYear"),
            }
        )
    return {
        "leagueId": THESPORTSDB_LEAGUE_ID,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "teams": teams,
    }


def fetch_season(season: str) -> dict[str, Any]:
    load_dotenv_local()
    out_dir = RAW_DIR / season
    out_dir.mkdir(parents=True, exist_ok=True)
    api_key = env_flag("FIRECRAWL_API_KEY")

    summary: dict[str, Any] = {
        "season": season,
        "mode": "firecrawl" if api_key else "local_and_fallback",
        "competitions": list(COMP_MAP.keys()),
        "sources": [],
    }

    # 1. If FIRECRAWL_API_KEY is present, scrape fresh FBref pages
    if api_key:
        for kind, url in [
            ("table", FBREF_LEAGUE_URL_TMPL.format(season=season)),
            ("fixtures", FBREF_SCHEDULE_URL_TMPL.format(season=season)),
            ("keeperadv", FBREF_KEEPERADV_URL_TMPL.format(season=season)),
        ]:
            html = firecrawl_scrape(url, api_key)
            if html:
                html_path = RAW_HTML_DIR / "league" / f"{kind}.html"
                html_path.parent.mkdir(parents=True, exist_ok=True)
                html_path.write_text(html, encoding="utf-8")
                summary["sources"].append(f"firecrawl:{kind}")

    # 2. Parse existing local FBref raw_html/league/table.html if available
    table_html_path = RAW_HTML_DIR / "league" / "table.html"
    if table_html_path.exists():
        html = table_html_path.read_text(encoding="utf-8", errors="replace")
        parsed_stats = parse_fbref_league_html(html, season)
        write_json(out_dir / "fbref_squad_stats.json", parsed_stats)
        summary["sources"].append("fbref_raw_html:table")
        summary["squadStatsCount"] = len(parsed_stats.get("squadStats", {}))

    # 3. Copy/normalize existing FBref parsed fixtures if available, else openfootball
    existing_fbref_fx = RAW_DIR / "league" / season / "fixtures.json"
    existing_fbref_tbl = RAW_DIR / "league" / season / "table.json"
    fbref_loaded = False
    if existing_fbref_fx.exists():
        fx = json.loads(existing_fbref_fx.read_text(encoding="utf-8"))
        if fx.get("matches"):
            fx["source"] = "fbref"
            write_json(out_dir / "fbref_fixtures.json", fx)
            summary["sources"].append("fbref_local:fixtures")
            summary["fbrefMatches"] = len(fx["matches"])
            summary["fbrefPlayed"] = sum(1 for m in fx["matches"] if m.get("played"))
            fbref_loaded = True
    if existing_fbref_tbl.exists():
        tbl = json.loads(existing_fbref_tbl.read_text(encoding="utf-8"))
        write_json(out_dir / "fbref_table.json", tbl)
        summary["sources"].append("fbref_local:table")

    # 4. Also fetch OpenFootball 2026-27 es.1.json (real 380 fixtures) as verified fallback/mirror
    of_data = fetch_openfootball_fallback(season)
    if of_data:
        write_json(out_dir / "openfootball_es1.json", of_data)
        summary["sources"].append("openfootball:es.1.json")
        summary["openfootballMatches"] = len(of_data["matches"])
        if not fbref_loaded:
            write_json(out_dir / "fbref_fixtures.json", of_data)
            summary["fbrefMatches"] = len(of_data["matches"])
            summary["fbrefPlayed"] = sum(1 for m in of_data["matches"] if m.get("played"))

    # 5. Fetch TheSportsDB free metadata if reachable
    tsdb = fetch_thesportsdb_teams()
    if tsdb:
        write_json(out_dir / "thesportsdb_teams.json", tsdb)
        summary["sources"].append("thesportsdb:4335")
        summary["thesportsdbTeams"] = len(tsdb["teams"])

    write_json(out_dir / "fetch_meta.json", summary)
    return summary


def fetch_historical_openfootball(*, force: bool = False) -> dict[str, Any]:
    """Fetch all 12 historical La Liga top-flight seasons (2014-2015..2025-2026) from OpenFootball."""
    clubs_by_slug = load_clubs_by_slug()
    report: dict[str, Any] = {"seasons": {}, "unmappedTeams": []}
    unmapped: set[str] = set()

    for season in HISTORICAL_SEASONS:
        out_dir = RAW_DIR / season
        out_dir.mkdir(parents=True, exist_ok=True)
        of_path = out_dir / "openfootball_es1.json"

        if of_path.exists() and not force:
            of_data = json.loads(of_path.read_text(encoding="utf-8"))
            cached = True
        else:
            of_data = fetch_openfootball_fallback(season)
            cached = False
            if of_data:
                write_json(of_path, of_data)
                if not (out_dir / "fbref_fixtures.json").exists():
                    write_json(out_dir / "fbref_fixtures.json", of_data)

        if not of_data:
            report["seasons"][season] = {"ok": False, "matches": 0, "played": 0}
            continue

        ms = of_data.get("matches", [])
        season_slugs = set()
        for m in ms:
            for side in ("home", "away"):
                s = (m.get(side) or {}).get("slug") or norm_name((m.get(side) or {}).get("name", ""))
                season_slugs.add(s)
                if s not in clubs_by_slug:
                    unmapped.add(f"{season}:{s} ({(m.get(side) or {}).get('name', '')})")
        report["seasons"][season] = {
            "ok": True,
            "cached": cached,
            "matches": len(ms),
            "played": sum(1 for m in ms if m.get("played")),
            "clubs": len(season_slugs),
        }

    report["unmappedTeams"] = sorted(unmapped)
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch La Liga FBref / fallback raw data.")
    parser.add_argument("--season", default=LATEST_SEASON, help="Season e.g. 2026-2027")
    parser.add_argument("--historical", action="store_true", help="Backfill all 12 historical seasons (2014-2015..2025-2026) via OpenFootball")
    parser.add_argument("--force", action="store_true", help="Re-fetch even if cached locally")
    args = parser.parse_args()
    if args.historical:
        summary = fetch_historical_openfootball(force=args.force)
    else:
        summary = fetch_season(args.season)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
