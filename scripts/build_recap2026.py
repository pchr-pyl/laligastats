# -*- coding: utf-8 -*-
"""Generate and verify src/data/recap2026.ts from local 2026 La Liga match logs
and the verified 2026 calendar-year player leaderboards.

Usage:
  python -X utf8 scripts/build_recap2026.py
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
LEAGUE_2526 = ROOT / "public" / "data" / "league-mw" / "2025-2026.json"
LEAGUE_2627 = ROOT / "public" / "data" / "league-mw" / "2026-2027.json"
CLUBS_JSON = ROOT / "public" / "data" / "clubs.json"
MATCH_DIR = ROOT / "public" / "data" / "match"
OUT_TS = ROOT / "src" / "data" / "recap2026.ts"


def round2(value: float) -> float:
    return round(float(value) + 1e-12, 2)


def max_streak(entries: list[dict[str, Any]], allowed: set[str]) -> dict[str, Any]:
    best: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []
    for e in entries:
        if e["result"] in allowed:
            cur.append(e)
            if len(cur) > len(best):
                best = list(cur)
        else:
            cur = []
    if not best:
        return {"length": 0, "fromDate": "", "toDate": ""}
    return {
        "length": len(best),
        "fromDate": best[0]["date"],
        "toDate": best[-1]["date"],
    }


def load_2026_matches() -> tuple[list[dict[str, Any]], int, int]:
    d2526 = json.loads(LEAGUE_2526.read_text(encoding="utf-8"))
    d2627 = json.loads(LEAGUE_2627.read_text(encoding="utf-8"))

    m2526 = [
        {**f, "season": "2025-2026"}
        for f in d2526["fixtures"]
        if f.get("status") == "played" and str(f.get("date", "")).startswith("2026-")
    ]
    m2627 = [
        {**f, "season": "2026-2027"}
        for f in d2627["fixtures"]
        if f.get("status") == "played" and str(f.get("date", "")).startswith("2026-")
    ]
    combined = sorted(
        m2526 + m2627,
        key=lambda m: (m["date"], m.get("timeUtc") or "", m["id"]),
    )
    return combined, len(m2526), len(m2627)


def build() -> None:
    clubs_raw = json.loads(CLUBS_JSON.read_text(encoding="utf-8"))
    clubs_meta = {c["slug"]: c for c in clubs_raw["clubs"]}

    matches, count_2526, count_2627 = load_2026_matches()
    total_matches = len(matches)
    total_goals = sum(int(m["homeGoals"]) + int(m["awayGoals"]) for m in matches)

    assert total_matches == 381, f"Expected 381 matches in 2026, got {total_matches}"
    assert total_goals == 1111, f"Expected 1111 goals in 2026, got {total_goals}"

    home_wins = sum(1 for m in matches if m["homeGoals"] > m["awayGoals"])
    draws = sum(1 for m in matches if m["homeGoals"] == m["awayGoals"])
    away_wins = sum(1 for m in matches if m["homeGoals"] < m["awayGoals"])

    clubs: dict[str, dict[str, Any]] = {}

    def ensure_club(slug: str, name: str, name_th: str, short_name: str) -> dict[str, Any]:
        if slug not in clubs:
            meta = clubs_meta.get(slug, {})
            clubs[slug] = {
                "slug": slug,
                "name": meta.get("name", name),
                "nameTh": meta.get("nameTh", name_th),
                "shortName": meta.get("shortName", short_name),
                "color": meta.get("color", "#6f6a76"),
                "seasons": set(),
                "mp": 0,
                "w": 0,
                "d": 0,
                "l": 0,
                "gf": 0,
                "ga": 0,
                "pts": 0,
                "cs": 0,
                "home": {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0, "cs": 0},
                "away": {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0, "cs": 0},
                "log": [],
            }
        return clubs[slug]

    for m in matches:
        hg = int(m["homeGoals"])
        ag = int(m["awayGoals"])
        hc = ensure_club(m["homeSlug"], m["homeName"], m["homeNameTh"], m.get("homeShort", ""))
        ac = ensure_club(m["awaySlug"], m["awayName"], m["awayNameTh"], m.get("awayShort", ""))

        hc["seasons"].add(m["season"])
        ac["seasons"].add(m["season"])

        hc["mp"] += 1
        hc["gf"] += hg
        hc["ga"] += ag
        hc["home"]["mp"] += 1
        hc["home"]["gf"] += hg
        hc["home"]["ga"] += ag

        ac["mp"] += 1
        ac["gf"] += ag
        ac["ga"] += hg
        ac["away"]["mp"] += 1
        ac["away"]["gf"] += ag
        ac["away"]["ga"] += hg

        if ag == 0:
            hc["cs"] += 1
            hc["home"]["cs"] += 1
        if hg == 0:
            ac["cs"] += 1
            ac["away"]["cs"] += 1

        if hg > ag:
            hc["w"] += 1
            hc["pts"] += 3
            hc["home"]["w"] += 1
            hc["home"]["pts"] += 3
            ac["l"] += 1
            ac["away"]["l"] += 1
            h_res, a_res = "W", "L"
        elif hg < ag:
            ac["w"] += 1
            ac["pts"] += 3
            ac["away"]["w"] += 1
            ac["away"]["pts"] += 3
            hc["l"] += 1
            hc["home"]["l"] += 1
            h_res, a_res = "L", "W"
        else:
            hc["d"] += 1
            hc["pts"] += 1
            hc["home"]["d"] += 1
            hc["home"]["pts"] += 1
            ac["d"] += 1
            ac["pts"] += 1
            ac["away"]["d"] += 1
            ac["away"]["pts"] += 1
            h_res, a_res = "D", "D"

        hc["log"].append({"date": m["date"], "result": h_res})
        ac["log"].append({"date": m["date"], "result": a_res})

    sorted_clubs = sorted(
        clubs.values(),
        key=lambda c: (-c["pts"], -(c["gf"] - c["ga"]), -c["gf"], c["name"]),
    )
    assert len(sorted_clubs) == 23, f"Expected 23 clubs, got {len(sorted_clubs)}"
    assert sorted_clubs[0]["slug"] == "barcelona" and sorted_clubs[0]["pts"] == 99
    assert sorted_clubs[1]["slug"] == "real-madrid" and sorted_clubs[1]["pts"] == 87

    table_rows = []
    for idx, c in enumerate(sorted_clubs, start=1):
        seasons = sorted(c["seasons"])
        span = "full" if len(seasons) == 2 else seasons[0]
        gd = c["gf"] - c["ga"]
        table_rows.append(
            {
                "rank": idx,
                "slug": c["slug"],
                "name": c["name"],
                "nameTh": c["nameTh"],
                "shortName": c["shortName"],
                "color": c["color"],
                "span": span,
                "mp": c["mp"],
                "w": c["w"],
                "d": c["d"],
                "l": c["l"],
                "gf": c["gf"],
                "ga": c["ga"],
                "gd": gd,
                "pts": c["pts"],
                "ppg": round2(c["pts"] / c["mp"]),
                "cs": c["cs"],
                "home": {
                    **c["home"],
                    "ppg": round2(c["home"]["pts"] / c["home"]["mp"]),
                },
                "away": {
                    **c["away"],
                    "ppg": round2(c["away"]["pts"] / c["away"]["mp"]),
                },
            }
        )

    def format_match_row(m: dict[str, Any]) -> dict[str, Any]:
        hs = m["homeSlug"]
        as_ = m["awaySlug"]
        has_detail = bool(m.get("hasDetail")) and (MATCH_DIR / f"{m['id']}.json").exists()
        return {
            "id": m["id"],
            "date": m["date"],
            "season": m["season"],
            "matchweek": int(m["matchweek"]),
            "homeSlug": hs,
            "homeName": clubs_meta.get(hs, {}).get("name", m["homeName"]),
            "homeNameTh": clubs_meta.get(hs, {}).get("nameTh", m["homeNameTh"]),
            "awaySlug": as_,
            "awayName": clubs_meta.get(as_, {}).get("name", m["awayName"]),
            "awayNameTh": clubs_meta.get(as_, {}).get("nameTh", m["awayNameTh"]),
            "homeGoals": int(m["homeGoals"]),
            "awayGoals": int(m["awayGoals"]),
            "totalGoals": int(m["homeGoals"]) + int(m["awayGoals"]),
            "margin": abs(int(m["homeGoals"]) - int(m["awayGoals"])),
            "hasDetail": has_detail,
        }

    highest_scoring_all = sorted(
        matches,
        key=lambda m: (-(int(m["homeGoals"]) + int(m["awayGoals"])), -abs(int(m["homeGoals"]) - int(m["awayGoals"])), m["date"]),
    )
    highest_scoring = [format_match_row(m) for m in highest_scoring_all if (int(m["homeGoals"]) + int(m["awayGoals"])) >= 7]

    biggest_wins_all = sorted(
        matches,
        key=lambda m: (-abs(int(m["homeGoals"]) - int(m["awayGoals"])), -(int(m["homeGoals"]) + int(m["awayGoals"])), m["date"]),
    )
    biggest_wins = [format_match_row(m) for m in biggest_wins_all if abs(int(m["homeGoals"]) - int(m["awayGoals"])) >= 5]

    full_year_clubs = [c for c in sorted_clubs if len(c["seasons"]) == 2]
    assert len(full_year_clubs) == 17

    best_attack = max(full_year_clubs, key=lambda c: (c["gf"], c["pts"]))
    best_defense = min(full_year_clubs, key=lambda c: (c["ga"], -c["pts"]))
    max_cs_val = max(c["cs"] for c in full_year_clubs)
    most_cs_clubs = [c for c in full_year_clubs if c["cs"] == max_cs_val]
    best_home = max(full_year_clubs, key=lambda c: (c["home"]["pts"], c["home"]["pts"] / c["home"]["mp"]))
    best_away = max(full_year_clubs, key=lambda c: (c["away"]["pts"], c["away"]["pts"] / c["away"]["mp"]))
    barca_win_streak = max_streak(clubs["barcelona"]["log"], {"W"})
    valencia = clubs["valencia"]

    # Verified Attacking Kings 2026 (from verified 2026-calendar-year-social-posts-th.md / StatMuse)
    goals_leaders = [
        {"rank": 1, "player": "Raphinha", "clubSlug": "barcelona", "value": 30},
        {"rank": 2, "player": "Kylian Mbappé", "clubSlug": "real-madrid", "value": 24},
        {"rank": 3, "player": "Ante Budimir", "clubSlug": "osasuna", "value": 21},
        {"rank": 3, "player": "Lamine Yamal", "clubSlug": "barcelona", "value": 21},
        {"rank": 5, "player": "Toni Martínez", "clubSlug": "alaves", "value": 18},
    ]
    assists_leaders = [
        {"rank": 1, "player": "Lamine Yamal", "clubSlug": "barcelona", "value": 15},
        {"rank": 2, "player": "Fermín López", "clubSlug": "barcelona", "value": 13},
        {"rank": 3, "player": "Arda Güler", "clubSlug": "real-madrid", "value": 12},
        {"rank": 4, "player": "Alberto Moleiro", "clubSlug": "villarreal", "value": 10},
        {"rank": 4, "player": "Iñaki Williams", "clubSlug": "athletic-club", "value": 10},
    ]
    ga_leaders = [
        {"rank": 1, "player": "Lamine Yamal", "clubSlug": "barcelona", "goals": 21, "assists": 15, "value": 36},
        {"rank": 2, "player": "Raphinha", "clubSlug": "barcelona", "goals": 30, "assists": 5, "value": 35},
        {"rank": 3, "player": "Kylian Mbappé", "clubSlug": "real-madrid", "goals": 24, "assists": 5, "value": 29},
        {"rank": 4, "player": "Fermín López", "clubSlug": "barcelona", "goals": 12, "assists": 13, "value": 25},
        {"rank": 5, "player": "Georges Mikautadze", "clubSlug": "villarreal", "goals": 18, "assists": 5, "value": 23},
    ]

    # Verified Biggest Team Carriers 2026 (G+A >= 12 threshold, verified single-club split)
    team_carriers = [
        {"rank": 1, "player": "Vedat Muriqi", "clubSlug": "mallorca", "ga": 15, "teamGoals": 28},
        {"rank": 2, "player": "Yassir Zabiri", "clubSlug": "racing-santander", "ga": 13, "teamGoals": 25},
        {"rank": 3, "player": "Ante Budimir", "clubSlug": "osasuna", "ga": 21, "teamGoals": 44},
        {"rank": 4, "player": "Toni Martínez", "clubSlug": "alaves", "ga": 20, "teamGoals": 57},
        {"rank": 5, "player": "Roberto Férnandez", "clubSlug": "espanyol", "ga": 14, "teamGoals": 40},
    ]
    for row in team_carriers:
        club_gf = clubs[row["clubSlug"]]["gf"]
        assert club_gf == row["teamGoals"], f"Mismatch for {row['clubSlug']}: {club_gf} != {row['teamGoals']}"
        row["sharePct"] = round2(100.0 * row["ga"] / row["teamGoals"])
        row["clubName"] = clubs[row["clubSlug"]]["name"]
        row["clubNameTh"] = clubs[row["clubSlug"]]["nameTh"]
        row["color"] = clubs[row["clubSlug"]]["color"]

    def enrich_player(row: dict[str, Any]) -> dict[str, Any]:
        c = clubs[row["clubSlug"]]
        return {
            **row,
            "clubName": c["name"],
            "clubNameTh": c["nameTh"],
            "color": c["color"],
        }

    payload = {
        "window": {
            "firstMatchDate": matches[0]["date"],
            "lastMatchDate": matches[-1]["date"],
            "matches2526": count_2526,
            "matches2627": count_2627,
            "totalMatches": total_matches,
            "totalGoals": total_goals,
            "goalsPerMatch": round2(total_goals / total_matches),
            "totalClubs": len(table_rows),
            "fullYearClubs": len(full_year_clubs),
            "partYearClubs": len(table_rows) - len(full_year_clubs),
            "homeWins": home_wins,
            "draws": draws,
            "awayWins": away_wins,
            "homeWinPct": round2(100.0 * home_wins / total_matches),
            "drawPct": round2(100.0 * draws / total_matches),
            "awayWinPct": round2(100.0 * away_wins / total_matches),
        },
        "attackingKings": {
            "goals": [enrich_player(r) for r in goals_leaders],
            "assists": [enrich_player(r) for r in assists_leaders],
            "ga": [enrich_player(r) for r in ga_leaders],
        },
        "calendarTable": table_rows,
        "teamCarriers": team_carriers,
        "highlights": {
            "bestAttack": {
                "slug": best_attack["slug"],
                "name": best_attack["name"],
                "nameTh": best_attack["nameTh"],
                "color": best_attack["color"],
                "gf": best_attack["gf"],
                "mp": best_attack["mp"],
                "perMatch": round2(best_attack["gf"] / best_attack["mp"]),
            },
            "bestDefense": {
                "slug": best_defense["slug"],
                "name": best_defense["name"],
                "nameTh": best_defense["nameTh"],
                "color": best_defense["color"],
                "ga": best_defense["ga"],
                "mp": best_defense["mp"],
                "perMatch": round2(best_defense["ga"] / best_defense["mp"]),
            },
            "mostCleanSheets": {
                "cleanSheets": max_cs_val,
                "clubs": [
                    {
                        "slug": c["slug"],
                        "name": c["name"],
                        "nameTh": c["nameTh"],
                        "color": c["color"],
                        "mp": c["mp"],
                        "pct": round2(100.0 * c["cs"] / c["mp"]),
                    }
                    for c in most_cs_clubs
                ],
            },
            "bestHome": {
                "slug": best_home["slug"],
                "name": best_home["name"],
                "nameTh": best_home["nameTh"],
                "color": best_home["color"],
                **best_home["home"],
                "ppg": round2(best_home["home"]["pts"] / best_home["home"]["mp"]),
            },
            "bestAway": {
                "slug": best_away["slug"],
                "name": best_away["name"],
                "nameTh": best_away["nameTh"],
                "color": best_away["color"],
                **best_away["away"],
                "ppg": round2(best_away["away"]["pts"] / best_away["away"]["mp"]),
            },
            "longestWinStreak": {
                "slug": "barcelona",
                "name": clubs["barcelona"]["name"],
                "nameTh": clubs["barcelona"]["nameTh"],
                "color": clubs["barcelona"]["color"],
                **barca_win_streak,
                "zeroDrawsMp": clubs["barcelona"]["mp"],
            },
            "roadAnomaly": {
                "slug": "valencia",
                "name": valencia["name"],
                "nameTh": valencia["nameTh"],
                "color": valencia["color"],
                "awayPts": valencia["away"]["pts"],
                "awayRecord": f"{valencia['away']['w']}-{valencia['away']['d']}-{valencia['away']['l']}",
                "homePts": valencia["home"]["pts"],
                "homeRecord": f"{valencia['home']['w']}-{valencia['home']['d']}-{valencia['home']['l']}",
            },
            "highestScoringMatches": highest_scoring,
            "biggestWins": biggest_wins,
        },
        "sources": [
            {
                "id": "statmuse-goals",
                "labelEn": "StatMuse — La Liga 2026 Calendar-Year Goals",
                "labelTh": "StatMuse — ดาวซัลโวลาลีกาปีปฏิทิน 2026",
                "url": "https://www.statmuse.com/fc/ask/most-goals-in-calendar-year-2026?l=laliga",
            },
            {
                "id": "statmuse-assists",
                "labelEn": "StatMuse — La Liga 2026 Calendar-Year Assists",
                "labelTh": "StatMuse — แอสซิสต์ลาลีกาปีปฏิทิน 2026",
                "url": "https://www.statmuse.com/fc/ask?l=laliga&q=most+assists+since+1%2F1%2F2026",
            },
            {
                "id": "statmuse-ga",
                "labelEn": "StatMuse — La Liga 2026 Calendar-Year G+A",
                "labelTh": "StatMuse — ประตู+แอสซิสต์ลาลีกาปีปฏิทิน 2026",
                "url": "https://www.statmuse.com/fc/ask/most-goals-and-assists-calendar-year-2026?l=laliga",
            },
            {
                "id": "eurostandings",
                "labelEn": "EuroStandings — La Liga 2026 Calendar-Year Table",
                "labelTh": "EuroStandings — ตารางคะแนนลาลีกาปีปฏิทิน 2026",
                "url": "https://www.eurostandings.com/la-liga/table/calendar-year/2026",
            },
            {
                "id": "si",
                "labelEn": "Sports Illustrated — La Liga 2026 Calendar-Year Standings & Scorers",
                "labelTh": "Sports Illustrated — สรุปตารางและดาวซัลโวลาลีกาปี 2026",
                "url": "https://www.si.com/soccer/la-liga-2026-calendar-year-standings-barcelona-smash-real-madrid",
            },
            {
                "id": "cadena-ser",
                "labelEn": "Cadena SER — El 2026 de LaLiga en cifras",
                "labelTh": "Cadena SER — ตัวเลขลาลีกาปี 2026",
                "url": "https://cadenaser.com/nacional/2026/12/27/el-2026-de-laliga-en-cifras-los-99-puntos-del-barca-el-real-madrid-menos-goleado-y-un-valencia-que-gana-mas-a-domicilio-cadena-ser/",
            },
            {
                "id": "sofascore",
                "labelEn": "SofaScore — 2026 LaLiga Team of the Year",
                "labelTh": "SofaScore — ทีมยอดเยี่ยมลาลีกาปี 2026",
                "url": "https://www.sofascore.com/news/real-madrid-and-barcelona-dominate-the-2026-laliga-team-of-the-year",
            },
        ],
    }

    ts_code = (
        "// Auto-generated and verified by scripts/build_recap2026.py\n"
        "// Calendar-year window: 1 Jan 2026 – 31 Dec 2026 (Europe/Madrid local match dates), La Liga only.\n\n"
        "export interface RecapPlayerRow {\n"
        "  rank: number;\n"
        "  player: string;\n"
        "  clubSlug: string;\n"
        "  clubName: string;\n"
        "  clubNameTh: string;\n"
        "  color: string;\n"
        "  value: number;\n"
        "  goals?: number;\n"
        "  assists?: number;\n"
        "}\n\n"
        "export interface RecapSplitRecord {\n"
        "  mp: number;\n"
        "  w: number;\n"
        "  d: number;\n"
        "  l: number;\n"
        "  gf: number;\n"
        "  ga: number;\n"
        "  pts: number;\n"
        "  cs: number;\n"
        "  ppg: number;\n"
        "}\n\n"
        "export interface RecapClubRow {\n"
        "  rank: number;\n"
        "  slug: string;\n"
        "  name: string;\n"
        "  nameTh: string;\n"
        "  shortName: string;\n"
        "  color: string;\n"
        "  span: 'full' | '2025-2026' | '2026-2027';\n"
        "  mp: number;\n"
        "  w: number;\n"
        "  d: number;\n"
        "  l: number;\n"
        "  gf: number;\n"
        "  ga: number;\n"
        "  gd: number;\n"
        "  pts: number;\n"
        "  ppg: number;\n"
        "  cs: number;\n"
        "  home: RecapSplitRecord;\n"
        "  away: RecapSplitRecord;\n"
        "}\n\n"
        "export interface RecapCarrierRow {\n"
        "  rank: number;\n"
        "  player: string;\n"
        "  clubSlug: string;\n"
        "  clubName: string;\n"
        "  clubNameTh: string;\n"
        "  color: string;\n"
        "  ga: number;\n"
        "  teamGoals: number;\n"
        "  sharePct: number;\n"
        "}\n\n"
        "export interface RecapMatchHighlight {\n"
        "  id: string;\n"
        "  date: string;\n"
        "  season: string;\n"
        "  matchweek: number;\n"
        "  homeSlug: string;\n"
        "  homeName: string;\n"
        "  homeNameTh: string;\n"
        "  awaySlug: string;\n"
        "  awayName: string;\n"
        "  awayNameTh: string;\n"
        "  homeGoals: number;\n"
        "  awayGoals: number;\n"
        "  totalGoals: number;\n"
        "  margin: number;\n"
        "  hasDetail: boolean;\n"
        "}\n\n"
        "export interface RecapSource {\n"
        "  id: string;\n"
        "  labelEn: string;\n"
        "  labelTh: string;\n"
        "  url: string;\n"
        "}\n\n"
        f"export const RECAP_2026 = {json.dumps(payload, ensure_ascii=False, indent=2)} as const;\n"
    )

    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    OUT_TS.write_text(ts_code, encoding="utf-8")
    print(f"Wrote {OUT_TS} ({total_matches} matches, {total_goals} goals, {len(table_rows)} clubs, {len(highest_scoring)} 7+ goal matches, {len(biggest_wins)} 5+ margin wins)")


if __name__ == "__main__":
    build()
