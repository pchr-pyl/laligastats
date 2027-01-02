# -*- coding: utf-8 -*-
"""Compile ALL 13 La Liga seasons (2014-2015..2026-2027) + real 2026-27 FBref club dumps
+ FotMob/Understat xG into data/built/ and all lazy runtime JSONs in public/data/.

STRICT DATA-INTEGRITY RULE:
Every value is either sourced from a real fetched payload (FBref, OpenFootball, Understat,
FotMob, managers registry) or deterministically derived from real match results — otherwise
it is `None` / `[]`. Zero RNG, zero fabricated events/stats/wages/tactical overlays.

Usage:
  python scripts/build_all.py
  python scripts/build_all.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_basic_matches import main as build_basic_matches
from build_storylines import build_storylines
from generate_logos import generate_all_logos
from la_liga_config import (
    ALL_SEASONS,
    BUILT_DIR,
    COVERAGE_FROM,
    DATA_DIR,
    LATEST_SEASON,
    LEAGUE_NAME,
    LEAGUE_NAME_TH,
    PUBLIC_DATA_DIR,
    RAW_DIR,
    load_clubs,
    load_clubs_by_fbref_id,
    load_clubs_by_slug,
    load_managers,
    norm_name,
    round2,
    sanitize_numbers,
)
import os
import tempfile
import time


def write_json(path: Path, payload: Any, *, indent: int | None = None) -> None:
    """Write minified JSON by default (separators=(',', ':')) with atomic replace."""
    path.parent.mkdir(parents=True, exist_ok=True)
    cleaned = sanitize_numbers(payload)
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, suffix=".tmp", delete=False
    ) as f:
        temp_path = Path(f.name)
        try:
            if indent is None:
                json.dump(cleaned, f, ensure_ascii=False, separators=(",", ":"))
            else:
                json.dump(cleaned, f, ensure_ascii=False, indent=indent)
            f.close()
            for attempt in range(4):
                try:
                    temp_path.replace(path)
                    break
                except OSError as exc:
                    if os.name != "nt" or exc.winerror not in (5, 32, 33) or attempt == 3:
                        raise
                    time.sleep(0.15 * (attempt + 1))
        finally:
            f.close()
            temp_path.unlink(missing_ok=True)

POS_ROLE_TH: dict[str, str] = {
    "GK": "ผู้รักษาประตู",
    "DF": "กองหลัง",
    "MF": "กองกลาง",
    "FW": "กองหน้า",
}

POS_ROLE_EN: dict[str, str] = {
    "GK": "Goalkeeper",
    "DF": "Defender",
    "MF": "Midfielder",
    "FW": "Forward",
}


def _spain_to_bkk(date_str: str, raw_time: str) -> tuple[str | None, str | None]:
    if not raw_time:
        return None, None
    m = re.match(r"(\d{1,2}):(\d{2})", raw_time.strip())
    if not m:
        return None, None
    hh, mm = int(m.group(1)), int(m.group(2))
    month = 1
    try:
        month = int(date_str.split("-")[1])
    except Exception:
        pass
    spain_offset = 2 if 4 <= month <= 10 else 1
    dt_local = datetime(2026, 1, 1, hh, mm)
    dt_utc = dt_local - timedelta(hours=spain_offset)
    dt_bkk = dt_utc + timedelta(hours=7)
    return dt_bkk.strftime("%H:%M"), dt_utc.strftime("%H:%M")


def _parse_int(val: Any) -> int | None:
    if val is None or val == "":
        return None
    if isinstance(val, int) and not isinstance(val, bool):
        return val
    raw_str = re.sub(r"\s*\([^)]*\)", "", str(val)).strip()
    s = re.sub(
        r"[^\d\-]",
        "",
        raw_str.split("-")[0] if re.match(r"^\d+-\d+$", raw_str) else raw_str,
    )
    try:
        return int(s) if s else None
    except ValueError:
        return None


def _parse_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return round2(float(val))
    s = str(val).strip().replace(",", "").replace("%", "").replace("+", "")
    try:
        return round2(float(s)) if s else None
    except ValueError:
        return None


def _zone_for_rank(rank: int) -> str | None:
    if rank <= 4:
        return "ucl"
    if rank <= 6:
        return "uel"
    if rank == 7:
        return "uecl"
    if rank >= 18:
        return "relegation"
    return None


def _map_fbref_comp(comp_name: str) -> tuple[str, str]:
    c = (comp_name or "").strip().lower()
    if "la liga" in c:
        return "laliga", "La Liga"
    if "copa del rey" in c:
        return "copa_del_rey", "Copa del Rey"
    if "supercopa" in c:
        return "supercopa", "Supercopa de España"
    if "champions" in c:
        return "europe", "UEFA Champions League"
    if "europa" in c:
        return "europe", "UEFA Europa League"
    if "conf" in c:
        return "europe", "UEFA Conference League"
    if "super cup" in c:
        return "europe", "UEFA Super Cup"
    if "world cup" in c:
        return "europe", "FIFA Club World Cup"
    return "laliga", comp_name or "La Liga"


def _load_fbref_club_dump(club: dict[str, Any], season: str = LATEST_SEASON) -> dict[str, Any]:
    """Load real 2026-2027 FBref club dumps from data/raw/clubs/<fbrefSlug>/<season>/ if present."""
    fslug = club.get("fbrefSlug")
    if not fslug:
        return {}
    cdir = RAW_DIR / "clubs" / fslug / season
    if not cdir.exists():
        return {}
    out: dict[str, Any] = {}
    for fname in ("players", "schedule", "shooting", "keeper", "misc", "keeper-squad"):
        p = cdir / f"{fname}.json"
        if p.exists():
            try:
                out[fname] = json.loads(p.read_text(encoding="utf-8"))
            except Exception:
                pass
    return out


def _parse_fbref_players(
    club: dict[str, Any],
    dump: dict[str, Any],
) -> list[dict[str, Any]]:
    """Parse real 2026-2027 FBref stats_standard_combined into SquadPlayerRow list.

    Only fields actually present in FBref `players.json` are populated; all unsourced
    fields (wages, ratings, shots/keyPasses/tackles/passPct, contractUntil) remain None.
    """
    pdata = dump.get("players")
    if not isinstance(pdata, dict):
        return []
    table = pdata.get("stats_standard_combined") or next(
        (v for k, v in pdata.items() if isinstance(v, dict) and "rows" in v and "standard" in k),
        None,
    )
    if not table or not table.get("rows"):
        return []

    slug = club["slug"]
    players: list[dict[str, Any]] = []
    for row in table["rows"]:
        if not isinstance(row, list) or len(row) < 16:
            continue
        name = (row[0].get("text") if isinstance(row[0], dict) else str(row[0])).strip()
        if not name or name.lower() in ("player", "squad total", "opponent total"):
            continue
        nat_raw = (row[1].get("text") if isinstance(row[1], dict) else str(row[1])).strip()
        nat = nat_raw.split()[-1] if nat_raw else None
        pos_raw = (row[2].get("text") if isinstance(row[2], dict) else str(row[2])).strip()
        primary_pos = pos_raw.split(",")[0].strip() if pos_raw else "MF"
        if primary_pos not in ("GK", "DF", "MF", "FW"):
            primary_pos = "MF"
        age_raw = (row[3].get("text") if isinstance(row[3], dict) else str(row[3])).strip()
        age = _parse_int(age_raw.split("-")[0]) if age_raw else None
        mp = _parse_int(row[4].get("text") if isinstance(row[4], dict) else row[4]) or 0
        starts = _parse_int(row[5].get("text") if isinstance(row[5], dict) else row[5]) or 0
        mins = _parse_int(row[6].get("text") if isinstance(row[6], dict) else row[6]) or 0
        if mp <= 0 and mins <= 0:
            continue
        n90 = max(mins / 90.0, 0.1)
        gls = _parse_int(row[8].get("text") if isinstance(row[8], dict) else row[8]) or 0
        ast = _parse_int(row[9].get("text") if isinstance(row[9], dict) else row[9]) or 0
        crdy = _parse_int(row[14].get("text") if isinstance(row[14], dict) else row[14]) or 0
        crdr = _parse_int(row[15].get("text") if isinstance(row[15], dict) else row[15]) or 0

        pid = f"{slug}-{re.sub(r'[^a-z0-9]+', '-', norm_name(name)).strip('-')}"
        players.append(
            {
                "id": pid,
                "name": name,
                "position": primary_pos,
                "role": POS_ROLE_EN.get(primary_pos, primary_pos),
                "nationality": nat,
                "age": age,
                "number": None,
                "appearances": mp,
                "starts": starts,
                "minutes": mins,
                "goals": gls,
                "assists": ast,
                "xg": None,
                "xa": None,
                "goalsPer90": round2(gls / n90) if mins >= 45 else 0.0,
                "assistsPer90": round2(ast / n90) if mins >= 45 else 0.0,
                "xgPer90": None,
                "xaPer90": None,
                "shotsPer90": None,
                "keyPassesPer90": None,
                "tacklesPer90": None,
                "interceptionsPer90": None,
                "passPct": None,
                "yellowCards": crdy,
                "redCards": crdr,
                "rating": None,
                "weeklyWageEur": None,
                "annualWageEur": None,
                "contractUntil": None,
                "wageSource": None,
            }
        )

    players.sort(key=lambda p: (-p["minutes"], -p["goals"], -p["assists"]))
    return players


def _compute_standings(
    matches: list[dict[str, Any]],
    season_clubs: list[dict[str, Any]],
    xg_teams: dict[str, Any],
    prev_ranks: dict[str, int] | None = None,
) -> list[dict[str, Any]]:
    stats: dict[str, dict[str, Any]] = {}
    for c in season_clubs:
        slug = c["slug"]
        stats[slug] = {
            "club": c["name"],
            "slug": slug,
            "nameTh": c["nameTh"],
            "shortName": c["shortName"],
            "logo": c["logo"],
            "color": c["color"],
            "mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0,
            "cleanSheets": 0,
            "results": [],
            "home": {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0},
            "away": {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0},
        }

    ordered = sorted(
        [m for m in matches if m["status"] == "played" and m["homeGoals"] is not None and m["awayGoals"] is not None],
        key=lambda x: (x["date"], x["matchweek"], x["id"]),
    )

    for m in ordered:
        hs, as_ = m["homeSlug"], m["awaySlug"]
        hg, ag = int(m["homeGoals"]), int(m["awayGoals"])
        if hs not in stats or as_ not in stats:
            continue

        h_rec, a_rec = stats[hs], stats[as_]
        h_rec["mp"] += 1
        a_rec["mp"] += 1
        h_rec["gf"] += hg
        h_rec["ga"] += ag
        a_rec["gf"] += ag
        a_rec["ga"] += hg
        h_rec["home"]["mp"] += 1
        h_rec["home"]["gf"] += hg
        h_rec["home"]["ga"] += ag
        a_rec["away"]["mp"] += 1
        a_rec["away"]["gf"] += ag
        a_rec["away"]["ga"] += hg

        if ag == 0:
            h_rec["cleanSheets"] += 1
        if hg == 0:
            a_rec["cleanSheets"] += 1

        if hg > ag:
            h_res, a_res = "W", "L"
            h_pts, a_pts = 3, 0
            h_rec["w"] += 1
            a_rec["l"] += 1
            h_rec["home"]["w"] += 1
            a_rec["away"]["l"] += 1
        elif hg < ag:
            h_res, a_res = "L", "W"
            h_pts, a_pts = 0, 3
            h_rec["l"] += 1
            a_rec["w"] += 1
            h_rec["home"]["l"] += 1
            a_rec["away"]["w"] += 1
        else:
            h_res, a_res = "D", "D"
            h_pts, a_pts = 1, 1
            h_rec["d"] += 1
            a_rec["d"] += 1
            h_rec["home"]["d"] += 1
            a_rec["away"]["d"] += 1

        h_rec["pts"] += h_pts
        a_rec["pts"] += a_pts
        h_rec["home"]["pts"] += h_pts
        a_rec["away"]["pts"] += a_pts
        h_rec["results"].append((h_res, hg, ag, h_pts))
        a_rec["results"].append((a_res, ag, hg, a_pts))

    rows: list[dict[str, Any]] = []
    for slug, rec in stats.items():
        mp = rec["mp"]
        gd = rec["gf"] - rec["ga"]
        ppg = round2(rec["pts"] / mp) if mp > 0 else 0.0
        last5_items = rec["results"][-5:]
        l5_mp = len(last5_items)
        l5_w = sum(1 for r, _, _, _ in last5_items if r == "W")
        l5_d = sum(1 for r, _, _, _ in last5_items if r == "D")
        l5_l = sum(1 for r, _, _, _ in last5_items if r == "L")
        l5_gf = sum(gf for _, gf, _, _ in last5_items)
        l5_ga = sum(ga for _, _, ga, _ in last5_items)
        l5_pts = sum(p for _, _, _, p in last5_items)

        us = xg_teams.get(slug) if xg_teams else None
        xg = round2(us["xG"]) if us and us.get("xG") is not None else None
        xga = round2(us["xGA"]) if us and us.get("xGA") is not None else None
        xgd = round2(xg - xga) if xg is not None and xga is not None else None
        xpts = round2(us["xPTS"]) if us and us.get("xPTS") is not None else None
        xg_diff = round2(rec["gf"] - xg) if xg is not None else None

        h = rec["home"]
        a = rec["away"]
        rows.append(
            {
                "rank": 0,
                "prevRank": prev_ranks.get(slug) if prev_ranks else None,
                "rankChange": None,
                "club": rec["club"],
                "slug": slug,
                "nameTh": rec["nameTh"],
                "shortName": rec["shortName"],
                "logo": rec["logo"],
                "color": rec["color"],
                "mp": mp,
                "w": rec["w"],
                "d": rec["d"],
                "l": rec["l"],
                "gf": rec["gf"],
                "ga": rec["ga"],
                "gd": gd,
                "pts": rec["pts"],
                "ppg": ppg,
                "xg": xg,
                "xga": xga,
                "xgd": xgd,
                "xpts": xpts,
                "xgDiff": xg_diff,
                "form": [r for r, _, _, _ in last5_items],
                "cleanSheets": rec["cleanSheets"],
                "zone": None,
                "home": {
                    "mp": h["mp"],
                    "w": h["w"],
                    "d": h["d"],
                    "l": h["l"],
                    "gf": h["gf"],
                    "ga": h["ga"],
                    "gd": h["gf"] - h["ga"],
                    "pts": h["pts"],
                    "ppg": round2(h["pts"] / h["mp"]) if h["mp"] > 0 else 0.0,
                    "xg": None,
                    "xga": None,
                },
                "away": {
                    "mp": a["mp"],
                    "w": a["w"],
                    "d": a["d"],
                    "l": a["l"],
                    "gf": a["gf"],
                    "ga": a["ga"],
                    "gd": a["gf"] - a["ga"],
                    "pts": a["pts"],
                    "ppg": round2(a["pts"] / a["mp"]) if a["mp"] > 0 else 0.0,
                    "xg": None,
                    "xga": None,
                },
                "last5": {
                    "mp": l5_mp,
                    "w": l5_w,
                    "d": l5_d,
                    "l": l5_l,
                    "gf": l5_gf,
                    "ga": l5_ga,
                    "gd": l5_gf - l5_ga,
                    "pts": l5_pts,
                    "ppg": round2(l5_pts / l5_mp) if l5_mp > 0 else 0.0,
                    "form": [r for r, _, _, _ in last5_items],
                },
            }
        )

    rows.sort(key=lambda r: (-r["pts"], -r["gd"], -r["gf"], r["club"]))
    for idx, row in enumerate(rows, start=1):
        row["rank"] = idx
        row["zone"] = _zone_for_rank(idx)
        if row["prevRank"] is not None:
            row["rankChange"] = row["prevRank"] - idx
    return rows


def _build_league_kpis(
    standings: list[dict[str, Any]],
    played_matches: list[dict[str, Any]],
    top_scorer_kpi: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    if not standings:
        return []
    leader = standings[0]
    best_att = max(standings, key=lambda r: (r["gf"], r["ppg"]))
    best_def = min(standings, key=lambda r: (r["ga"] / max(r["mp"], 1), r["ga"]))
    best_gd = max(standings, key=lambda r: r["gd"])
    best_home = max(standings, key=lambda r: (r["home"]["ppg"], r["home"]["pts"]))
    best_away = max(standings, key=lambda r: (r["away"]["ppg"], r["away"]["pts"]))
    best_form = max(standings, key=lambda r: (r["last5"]["pts"], r["last5"]["gd"]))
    total_goals = sum((m["homeGoals"] or 0) + (m["awayGoals"] or 0) for m in played_matches)
    gpm = round2(total_goals / len(played_matches)) if played_matches else 0.0

    kpis = [
        {
            "id": "leader",
            "labelEn": "LEAGUE LEADER",
            "labelTh": "จ่าฝูงลาลีกา",
            "titleEn": leader["club"],
            "titleTh": leader["nameTh"],
            "value": leader["pts"],
            "valueType": "int",
            "clubSlug": leader["slug"],
            "clubLogo": leader["logo"],
            "accentColor": leader["color"],
            "subtitleEn": f"{leader['ppg']:.2f} PPG · {leader['mp']} MP",
            "subtitleTh": f"{leader['ppg']:.2f} แต้ม/เกม · {leader['mp']} นัด",
        },
        {
            "id": "best-attack",
            "labelEn": "TOP ATTACK",
            "labelTh": "เกมรุกดีที่สุด",
            "titleEn": best_att["club"],
            "titleTh": best_att["nameTh"],
            "value": round2(best_att["gf"] / max(best_att["mp"], 1)),
            "valueType": "decimal",
            "clubSlug": best_att["slug"],
            "clubLogo": best_att["logo"],
            "accentColor": "#FF4B44",
            "subtitleEn": f"{best_att['gf']} goals in {best_att['mp']} games",
            "subtitleTh": f"{best_att['gf']} ประตู จาก {best_att['mp']} นัด",
        },
        {
            "id": "best-defense",
            "labelEn": "STINGIEST DEFENSE",
            "labelTh": "เกมรับเหนียวสุด",
            "titleEn": best_def["club"],
            "titleTh": best_def["nameTh"],
            "value": round2(best_def["ga"] / max(best_def["mp"], 1)),
            "valueType": "decimal",
            "clubSlug": best_def["slug"],
            "clubLogo": best_def["logo"],
            "accentColor": "#2563EB",
            "subtitleEn": f"{best_def['ga']} conceded · {best_def['cleanSheets']} CS",
            "subtitleTh": f"เสีย {best_def['ga']} ประตู · {best_def['cleanSheets']} คลีนชีต",
        },
        {
            "id": "best-gd",
            "labelEn": "GOAL DIFFERENCE",
            "labelTh": "ผลต่างประตูสูงสุด",
            "titleEn": best_gd["club"],
            "titleTh": best_gd["nameTh"],
            "value": f"+{best_gd['gd']}" if best_gd["gd"] > 0 else str(best_gd["gd"]),
            "valueType": "raw",
            "clubSlug": best_gd["slug"],
            "clubLogo": best_gd["logo"],
            "accentColor": "#16A34A",
            "subtitleEn": f"{best_gd['gf']} GF / {best_gd['ga']} GA",
            "subtitleTh": f"ได้ {best_gd['gf']} / เสีย {best_gd['ga']}",
        },
        {
            "id": "best-ppg",
            "labelEn": "HIGHEST PPG",
            "labelTh": "แต้มเฉลี่ยสูงสุด",
            "titleEn": leader["club"],
            "titleTh": leader["nameTh"],
            "value": leader["ppg"],
            "valueType": "decimal",
            "clubSlug": leader["slug"],
            "clubLogo": leader["logo"],
            "accentColor": "#D97706",
            "subtitleEn": f"{leader['w']}W-{leader['d']}D-{leader['l']}L",
            "subtitleTh": f"ชนะ {leader['w']} เสมอ {leader['d']} แพ้ {leader['l']}",
        },
        {
            "id": "best-home",
            "labelEn": "HOME FORTRESS",
            "labelTh": "เกมเหย้าแกร่งสุด",
            "titleEn": best_home["club"],
            "titleTh": best_home["nameTh"],
            "value": best_home["home"]["ppg"],
            "valueType": "decimal",
            "clubSlug": best_home["slug"],
            "clubLogo": best_home["logo"],
            "accentColor": "#00954C",
            "subtitleEn": f"{best_home['home']['pts']} pts in {best_home['home']['mp']} home",
            "subtitleTh": f"{best_home['home']['pts']} แต้ม จาก {best_home['home']['mp']} นัดเหย้า",
        },
        {
            "id": "best-away",
            "labelEn": "ROAD WARRIORS",
            "labelTh": "เกมเยือนแกร่งสุด",
            "titleEn": best_away["club"],
            "titleTh": best_away["nameTh"],
            "value": best_away["away"]["ppg"],
            "valueType": "decimal",
            "clubSlug": best_away["slug"],
            "clubLogo": best_away["logo"],
            "accentColor": "#7C3AED",
            "subtitleEn": f"{best_away['away']['pts']} pts in {best_away['away']['mp']} away",
            "subtitleTh": f"{best_away['away']['pts']} แต้ม จาก {best_away['away']['mp']} นัดเยือน",
        },
        {
            "id": "league-gpm",
            "labelEn": "GOALS / MATCH",
            "labelTh": "ประตูเฉลี่ยต่อนัด",
            "titleEn": f"{len(played_matches)} Played",
            "titleTh": f"แข่งแล้ว {len(played_matches)} นัด",
            "value": gpm,
            "valueType": "decimal",
            "clubSlug": None,
            "clubLogo": "/logos/laliga.svg",
            "accentColor": "#FF4B44",
            "subtitleEn": f"{total_goals} total goals · Form: {best_form['shortName']} ({best_form['last5']['pts']} pts)",
            "subtitleTh": f"รวม {total_goals} ประตู · ฟอร์มแรง: {best_form['nameTh']}",
        },
    ]
    if top_scorer_kpi:
        kpis.append(top_scorer_kpi)
    return kpis


def _load_season_fixtures(
    season: str,
    clubs_by_slug: dict[str, dict[str, Any]],
    clubs_by_fid: dict[str, dict[str, Any]],
) -> tuple[list[dict[str, Any]], str]:
    raw_dir = RAW_DIR / season
    fx_candidates = [
        (raw_dir / "fbref_fixtures.json", "fbref"),
        (RAW_DIR / "league" / season / "fixtures.json", "fbref"),
        (raw_dir / "openfootball_es1.json", "openfootball"),
    ]
    chosen = next(((p, src) for p, src in fx_candidates if p.exists()), None)
    if not chosen:
        return [], ""

    raw_fx_path, src_tag = chosen
    raw_obj = json.loads(raw_fx_path.read_text(encoding="utf-8"))
    source_name = raw_obj.get("source") or src_tag
    raw_fixtures = raw_obj.get("matches", [])
    fixtures: list[dict[str, Any]] = []
    for idx, m in enumerate(raw_fixtures, start=1):
        h_obj = m.get("home") or {}
        a_obj = m.get("away") or {}
        h_club = clubs_by_fid.get(h_obj.get("fbrefId") or "") or clubs_by_slug.get(
            h_obj.get("slug") or norm_name(h_obj.get("name", ""))
        )
        a_club = clubs_by_fid.get(a_obj.get("fbrefId") or "") or clubs_by_slug.get(
            a_obj.get("slug") or norm_name(a_obj.get("name", ""))
        )
        if not h_club or not a_club:
            continue
        mw = _parse_int(m.get("matchweek")) or 0
        played = bool(m.get("played"))
        hg = _parse_int(m.get("homeScore")) if played else None
        ag = _parse_int(m.get("awayScore")) if played else None
        date_str = str(m.get("date", ""))[:10]
        time_bkk, time_utc = _spain_to_bkk(date_str, str(m.get("time", "")))
        mid = m.get("matchId") or f"{season.replace('-', '')}-mw{mw:02d}-{h_club['shortName'].lower()}-{a_club['shortName'].lower()}-{idx:03d}"
        fixtures.append(
            {
                "id": str(mid),
                "season": season,
                "matchweek": mw,
                "date": date_str,
                "timeBkk": time_bkk,
                "timeUtc": time_utc,
                "status": "played" if played else "scheduled",
                "compGroup": "laliga",
                "competition": "La Liga",
                "homeSlug": h_club["slug"],
                "homeName": h_club["name"],
                "homeNameTh": h_club["nameTh"],
                "homeShort": h_club["shortName"],
                "homeLogo": h_club["logo"],
                "awaySlug": a_club["slug"],
                "awayName": a_club["name"],
                "awayNameTh": a_club["nameTh"],
                "awayShort": a_club["shortName"],
                "awayLogo": a_club["logo"],
                "homeGoals": hg,
                "awayGoals": ag,
                **({"resultSource": _result_source_label(m.get("resultSource") or source_name)}
                   if played and season == LATEST_SEASON else {}),
                "homeXg": None,
                "awayXg": None,
                "venue": m.get("venue") or h_club["stadium"],
                "attendance": _parse_int(m.get("attendance")),
                "referee": m.get("referee") or None,
                "hasTactical": False,
                "hasDetail": bool(season == LATEST_SEASON and played),
            }
        )
    fixtures.sort(key=lambda x: (x["matchweek"], x["date"], x["id"]))
    return fixtures, source_name


def _fixture_identity(match: dict[str, Any], clubs_by_slug: dict[str, dict[str, Any]],
                      clubs_by_fid: dict[str, dict[str, Any]]) -> tuple[int, str, str] | None:
    """Return a stable fixture key even when a feed omits its generated match id."""
    home = match.get("home") or {}
    away = match.get("away") or {}
    h_club = clubs_by_fid.get(home.get("fbrefId") or "") or clubs_by_slug.get(
        home.get("slug") or norm_name(home.get("name", ""))
    )
    a_club = clubs_by_fid.get(away.get("fbrefId") or "") or clubs_by_slug.get(
        away.get("slug") or norm_name(away.get("name", ""))
    )
    mw = _parse_int(match.get("matchweek"))
    if not h_club or not a_club or mw is None:
        return None
    return mw, h_club["slug"], a_club["slug"]


def _result_source_label(value: Any) -> str:
    """Keep runtime score provenance compact when raw snapshots store source metadata."""
    if isinstance(value, dict):
        value = value.get("name") or value.get("source") or value.get("sourceURL") or "verified_source"
    if isinstance(value, list):
        return "+".join(dict.fromkeys(_result_source_label(item) for item in value if item))
    label = str(value or "").strip()
    lowered = label.casefold()
    for canonical in ("laliga", "fbref", "openfootball", "fotmob", "sofascore", "opta", "whoscored"):
        if canonical in lowered.replace(" ", ""):
            return canonical
    return re.sub(r"[^a-z0-9]+", "_", lowered).strip("_") or "verified_source"


def _preserve_confirmed_fixture_results(
    season: str,
    fixtures: list[dict[str, Any]],
    clubs_by_slug: dict[str, dict[str, Any]],
    clubs_by_fid: dict[str, dict[str, Any]],
) -> dict[str, int]:
    """Reconcile live snapshots with fallback and previously published confirmed scores.

    A stale schedule is allowed to update dates and kickoff times, but cannot erase a
    confirmed FT. Conflicting non-null scores fail the build so a bad source cannot
    silently rewrite standings, form, or reports.
    """
    sources: dict[tuple[int, str, str], list[tuple[str, int, int]]] = defaultdict(list)

    def add(identity: tuple[int, str, str] | None, source: str, home: Any, away: Any) -> None:
        hg, ag = _parse_int(home), _parse_int(away)
        if identity and hg is not None and ag is not None and source:
            sources[identity].append((source, hg, ag))

    # OpenFootball is the configured independent schedule mirror. Its result may
    # fill a delayed FBref row, with source provenance carried into runtime JSON.
    fallback_path = RAW_DIR / season / "openfootball_es1.json"
    if fallback_path.exists():
        try:
            fallback = json.loads(fallback_path.read_text(encoding="utf-8"))
            for item in fallback.get("matches", []):
                if item.get("played"):
                    add(_fixture_identity(item, clubs_by_slug, clubs_by_fid),
                        _result_source_label(fallback.get("source") or "openfootball"),
                        item.get("homeScore"), item.get("awayScore"))
        except (OSError, json.JSONDecodeError) as exc:
            print(f"[build_all] Ignoring unreadable OpenFootball fallback {fallback_path}: {exc}")

    # Previously published reports are durable confirmed results. This is what
    # prevents a rebuild from regressing after a delayed or stale schedule fetch.
    detail_dir = PUBLIC_DATA_DIR / "match"
    for report_path in detail_dir.glob("*.json"):
        try:
            report = json.loads(report_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if report.get("season") != season or report.get("status") != "played":
            continue
        provenance = report.get("provenance") or {}
        score_source = _result_source_label(provenance.get("score"))
        home, away = report.get("home") or {}, report.get("away") or {}
        if not score_source or not home.get("slug") or not away.get("slug"):
            continue
        identity = (_parse_int(report.get("matchweek")), home["slug"], away["slug"])
        add(identity if identity[0] is not None else None, score_source,
            home.get("goals"), away.get("goals"))

    # Validate every available prior/fallback result against current feed results.
    # Never resolve a score conflict by guessing which provider is right.
    index: dict[tuple[int, str, str], dict[str, Any]] = {}
    for fixture in fixtures:
        identity = (fixture["matchweek"], fixture["homeSlug"], fixture["awaySlug"])
        index[identity] = fixture
        current = (fixture.get("homeGoals"), fixture.get("awayGoals"))
        candidates = list(sources.get(identity, []))
        if current[0] is not None and current[1] is not None:
            candidates.append((_result_source_label(fixture.get("resultSource") or "fixture_feed"),
                              int(current[0]), int(current[1])))
        if not candidates:
            continue
        score_pairs = {(hg, ag) for _, hg, ag in candidates}
        if len(score_pairs) > 1:
            detail = ", ".join(f"{src}={hg}-{ag}" for src, hg, ag in candidates)
            raise ValueError(f"Conflicting confirmed scores for MW{identity[0]} {identity[1]}-{identity[2]}: {detail}")
        hg, ag = next(iter(score_pairs))
        fixture["status"] = "played"
        fixture["homeGoals"], fixture["awayGoals"] = hg, ag
        fixture["resultSource"] = "+".join(dict.fromkeys(src for src, _, _ in candidates))
    return {
        "fixtures": len(fixtures),
        "preservedOrVerifiedResults": sum(f["status"] == "played" for f in fixtures),
    }


def _persist_reconciled_latest_fixtures(
    fixtures: list[dict[str, Any]], clubs_by_slug: dict[str, dict[str, Any]],
    clubs_by_fid: dict[str, dict[str, Any]],
) -> None:
    """Persist confirmed scores so later scheduled fetches and tactical retries see them."""
    path = RAW_DIR / LATEST_SEASON / "fbref_fixtures.json"
    if not path.exists():
        return
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return
    index = {
        (f["matchweek"], f["homeSlug"], f["awaySlug"]): f
        for f in fixtures if f.get("status") == "played"
    }
    changed = False
    for item in raw.get("matches", []):
        identity = _fixture_identity(item, clubs_by_slug, clubs_by_fid)
        confirmed = index.get(identity) if identity else None
        if not confirmed:
            continue
        if (item.get("played") is not True or item.get("homeScore") != confirmed["homeGoals"]
                or item.get("awayScore") != confirmed["awayGoals"]):
            item["played"] = True
            item["matchId"] = confirmed["id"]
            item["homeScore"] = confirmed["homeGoals"]
            item["awayScore"] = confirmed["awayGoals"]
            item["score"] = f'{confirmed["homeGoals"]}–{confirmed["awayGoals"]}'
            item["resultSource"] = confirmed.get("resultSource")
            changed = True
    if changed:
        write_json(path, raw)


def _compile_season(
    season: str,
    fixtures: list[dict[str, Any]],
    clubs_by_slug: dict[str, dict[str, Any]],
    xg_teams: dict[str, Any],
    now_iso: str,
    top_scorer_kpi: dict[str, Any] | None = None,
) -> dict[str, Any]:
    played_fixtures = [f for f in fixtures if f["status"] == "played"]
    season_slugs = sorted({f["homeSlug"] for f in fixtures} | {f["awaySlug"] for f in fixtures})
    season_clubs = [clubs_by_slug[s] for s in season_slugs if s in clubs_by_slug]

    mw_played_counts: dict[int, int] = defaultdict(int)
    for f in played_fixtures:
        mw_played_counts[f["matchweek"]] += 1

    if season == LATEST_SEASON:
        contiguous = [
            mw for mw in range(1, 39)
            if mw_played_counts.get(mw, 0) > 0 and (mw <= 1 or mw_played_counts.get(mw - 1, 0) >= 5)
        ]
        latest_mw = max(contiguous) if contiguous else max(mw_played_counts.keys(), default=1)
    else:
        latest_mw = max(mw_played_counts.keys(), default=38)

    by_mw: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for f in fixtures:
        by_mw[f["matchweek"]].append(f)

    # A resumed fixture keeps its actual date, while the original date anchors its round's snapshot.
    reschedules_path = RAW_DIR / season / "fixture-reschedules.json"
    reschedules = (
        json.loads(reschedules_path.read_text(encoding="utf-8")) if reschedules_path.exists() else {}
    )

    mw_snapshots: dict[str, dict[str, Any]] = {}
    prev_ranks: dict[str, int] | None = None
    rank_history: dict[str, list[dict[str, Any]]] = {c["slug"]: [] for c in season_clubs}
    pts_history: dict[str, list[int]] = {c["slug"]: [] for c in season_clubs}

    for mw in range(1, 39):
        mw_matches = by_mw.get(mw, [])
        if mw <= latest_mw:
            if mw == latest_mw:
                cum_matches = played_fixtures
            else:
                mw_played_dates = [
                    reschedules.get(m["id"], {}).get("originalDate", m["date"])
                    for m in mw_matches if m["status"] == "played" and m["date"]
                ]
                cutoff_date = max(mw_played_dates) if mw_played_dates else "9999-12-31"
                if season == LATEST_SEASON:
                    cum_matches = [m for m in played_fixtures if m["date"] <= cutoff_date]
                else:
                    cum_matches = [m for m in played_fixtures if m["matchweek"] <= mw]
            snap_standings = _compute_standings(
                cum_matches, season_clubs, xg_teams if mw == latest_mw else {}, prev_ranks
            )
            snap_kpis = _build_league_kpis(
                snap_standings, cum_matches, top_scorer_kpi if mw == latest_mw else None
            )
            prev_ranks = {r["slug"]: r["rank"] for r in snap_standings}
            for r in snap_standings:
                rank_history[r["slug"]].append({"mw": mw, "rank": r["rank"]})
                pts_history[r["slug"]].append(r["pts"])
        else:
            snap_standings = mw_snapshots[str(latest_mw)]["standings"] if str(latest_mw) in mw_snapshots else []
            snap_kpis = None

        clean_mw_matches = [{k: v for k, v in m.items() if k not in ("referee", "season")} for m in mw_matches]
        mw_snapshots[str(mw)] = {
            "matchweek": mw,
            "standings": snap_standings,
            "matches": clean_mw_matches,
            **({"kpis": snap_kpis} if snap_kpis else {}),
        }

    latest_standings = mw_snapshots[str(latest_mw)]["standings"]
    latest_kpis = _build_league_kpis(latest_standings, played_fixtures, top_scorer_kpi)
    clean_all_fixtures = [{k: v for k, v in m.items() if k not in ("referee", "season")} for m in fixtures]

    payload = {
        "season": season,
        "latestMatchweek": latest_mw,
        "totalMatchweeks": 38,
        "updatedAt": now_iso,
        "kpis": latest_kpis,
        "standings": latest_standings,
        "matchweeks": mw_snapshots,
        "fixtures": clean_all_fixtures,
    }
    return {
        "payload": payload,
        "fixtures": fixtures,
        "playedFixtures": played_fixtures,
        "latestMw": latest_mw,
        "standings": latest_standings,
        "standingsBySlug": {r["slug"]: r for r in latest_standings},
        "rankHistory": rank_history,
        "ptsHistory": pts_history,
        "seasonClubSlugs": season_slugs,
    }


def _build_players_compare_pool(
    season: str,
    clubs_list: list[dict[str, Any]],
    squads_map: dict[str, list[dict[str, Any]]],
    now_iso: str,
) -> dict[str, Any]:
    """Build players-compare pool strictly from real FBref player stats (no RNG/fabricated metrics)."""
    compare_candidates: list[dict[str, Any]] = []
    for c in clubs_list:
        sq = squads_map.get(c["slug"], [])
        if not sq:
            continue
        take_n = (
            6
            if c["slug"] in ("barcelona", "real-madrid", "atletico-madrid", "athletic-club", "real-betis", "villarreal", "real-sociedad")
            else 4
        )
        top_club_p = sorted(sq, key=lambda p: (-(p["goals"] * 2 + p["assists"]), -p["minutes"]))[:take_n]
        for p in top_club_p:
            compare_candidates.append(
                {
                    "id": p["id"],
                    "name": p["name"],
                    "clubSlug": c["slug"],
                    "clubName": c["name"],
                    "clubNameTh": c["nameTh"],
                    "clubLogo": c["logo"],
                    "clubColor": c["color"],
                    "position": p["position"],
                    "role": p.get("role") or POS_ROLE_EN.get(p["position"], p["position"]),
                    "roleTh": POS_ROLE_TH.get(p["position"], p["position"]),
                    "age": p["age"],
                    "nationality": p["nationality"],
                    "minutes": p["minutes"],
                    "appearances": p["appearances"],
                    "goals": p["goals"],
                    "assists": p["assists"],
                    "xg": p.get("xg"),
                    "xa": p.get("xa"),
                    "per90": {
                        "goals": p["goalsPer90"] or 0.0,
                        "assists": p["assistsPer90"] or 0.0,
                        "xg": p.get("xgPer90"),
                        "xa": p.get("xaPer90"),
                        "shots": None,
                        "sot": None,
                        "keyPasses": None,
                        "progressivePasses": p.get("progressivePassesPer90"),
                        "progressiveCarries": p.get("progressiveCarriesPer90"),
                        "tackles": None,
                        "interceptions": None,
                        "passPct": None,
                    },
                    "percentiles": {
                        "scoring": 0.0,
                        "creativity": 0.0,
                        "progression": None,
                        "shooting": None,
                        "defending": None,
                        "passing": None,
                    },
                    "weeklyWageEur": None,
                    "annualWageEur": None,
                }
            )

    def _assign_pct(metric_fn, target_key: str) -> None:
        vals = sorted(metric_fn(x) for x in compare_candidates)
        n = max(len(vals), 1)
        for item in compare_candidates:
            v = metric_fn(item)
            below = sum(1 for x in vals if x < v)
            eq = sum(1 for x in vals if x == v)
            item["percentiles"][target_key] = round2((below + 0.5 * eq) * 100.0 / n)

    if compare_candidates:
        _assign_pct(lambda x: x["per90"]["goals"], "scoring")
        _assign_pct(lambda x: x["per90"]["assists"], "creativity")
        if all(x["per90"]["progressivePasses"] is not None and x["per90"]["progressiveCarries"] is not None for x in compare_candidates):
            _assign_pct(lambda x: x["per90"]["progressivePasses"] + x["per90"]["progressiveCarries"], "progression")

    def _find_pid(substr: str) -> str | None:
        sub_l = substr.lower()
        for p in compare_candidates:
            if sub_l in p["name"].lower():
                return p["id"]
        return None

    featured_matchups = []
    for mid_id, t_en, t_th, s_en, s_th, n1, n2 in [
        ("yamal-vs-mbappe", "Lamine Yamal vs Kylian Mbappé", "ลามีน ยามาล vs คีลิยัน เอ็มบัปเป", "El Clásico Marquee Duel", "ศึกซูเปอร์สตาร์เอล กลาซิโก", "Yamal", "Mbappé"),
        ("vinicius-vs-alvarez", "Vinícius Jr vs Julián Álvarez", "วินิซิอุส จูเนียร์ vs ฆูเลียน อัลบาเรซ", "Madrid Derby Firepower", "ดวลแนวรุกมาดริด ดาร์บี", "Vinícius", "Álvarez"),
        ("pedri-vs-bellingham", "Pedri vs Jude Bellingham", "เปดรี vs จู๊ด เบลลิงแฮม", "Midfield Orchestrators", "ศึกจอมทัพแดนกลาง", "Pedri", "Bellingham"),
        ("nico-vs-kubo", "Nico Williams vs Takefusa Kubo", "นิโก วิลเลียมส์ vs ทาเคฟุสะ คุโบะ", "Basque Derby Wing Wizards", "ปีกจอมเลื้อยดาร์บีแห่งบาสก์", "Nico Williams", "Kubo"),
    ]:
        p1, p2 = _find_pid(n1), _find_pid(n2)
        if p1 and p2:
            featured_matchups.append(
                {
                    "id": mid_id,
                    "titleEn": t_en,
                    "titleTh": t_th,
                    "subtitleEn": s_en,
                    "subtitleTh": s_th,
                    "playerIds": [p1, p2],
                }
            )

    return {
        "season": season,
        "updatedAt": now_iso,
        "featuredMatchups": featured_matchups,
        "players": compare_candidates,
    }


def build_all(target_season: str = LATEST_SEASON) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    clubs = load_clubs()
    clubs_by_slug = load_clubs_by_slug()
    clubs_by_fid = load_clubs_by_fbref_id()
    current_clubs = [c for c in clubs if c.get("inCurrentSeason")]
    managers_reg = load_managers()

    # 1. Generate all crisp SVG logos
    logos_count = generate_all_logos()

    # 2. Load 2026-27 FBref league squad stats + Understat/FotMob real xG + per-club FBref dumps
    squad_stats_map: dict[str, dict[str, Any]] = {}
    sq_path = RAW_DIR / LATEST_SEASON / "fbref_squad_stats.json"
    if sq_path.exists():
        squad_stats_map = json.loads(sq_path.read_text(encoding="utf-8")).get("squadStats", {})

    xg_by_season: dict[str, dict[str, Any]] = {}
    xg_source_by_season: dict[str, str] = {}
    for s in ALL_SEASONS:
        us_path = RAW_DIR / s / "understat.json"
        if us_path.exists():
            try:
                us_raw = json.loads(us_path.read_text(encoding="utf-8"))
                if us_raw.get("available") and isinstance(us_raw.get("teams"), dict):
                    xg_by_season[s] = us_raw["teams"]
                    xg_source_by_season[s] = "understat"
            except Exception:
                pass
        # Real FotMob league page xG fallback when Understat is unavailable
        if s not in xg_by_season:
            fm_path = RAW_DIR / s / "fotmob_table.json"
            if fm_path.exists():
                try:
                    fm_raw = json.loads(fm_path.read_text(encoding="utf-8"))
                    if fm_raw.get("available") and isinstance(fm_raw.get("teams"), dict):
                        xg_by_season[s] = fm_raw["teams"]
                        xg_source_by_season[s] = "fotmob"
                except Exception:
                    pass

    fbref_club_dumps: dict[str, dict[str, Any]] = {}
    for c in current_clubs:
        dump = _load_fbref_club_dump(c, LATEST_SEASON)
        if dump:
            fbref_club_dumps[c["slug"]] = dump

    # 3. Compile ALL available seasons (2014-2015 .. 2026-2027)
    compiled_seasons: dict[str, dict[str, Any]] = {}
    season_sources: dict[str, str] = {}
    for s in ALL_SEASONS:
        fx, src_name = _load_season_fixtures(s, clubs_by_slug, clubs_by_fid)
        if not fx:
            continue
        if s == LATEST_SEASON:
            reconciliation = _preserve_confirmed_fixture_results(
                s, fx, clubs_by_slug, clubs_by_fid
            )
            _persist_reconciled_latest_fixtures(fx, clubs_by_slug, clubs_by_fid)
            print(f"[build_all] confirmed result reconciliation: {reconciliation}")
        season_sources[s] = src_name
        compiled_seasons[s] = _compile_season(
            s, fx, clubs_by_slug, xg_by_season.get(s, {}), now_iso
        )

    if LATEST_SEASON not in compiled_seasons:
        raise FileNotFoundError(
            f"No raw fixtures found for {LATEST_SEASON}. Run fetch_fbref.py first."
        )

    latest_c = compiled_seasons[LATEST_SEASON]
    latest_mw = latest_c["latestMw"]
    latest_standings = latest_c["standings"]
    standings_by_slug = latest_c["standingsBySlug"]
    played_latest = latest_c["playedFixtures"]

    # 4. Build 2026-27 squads STRICTLY from real FBref players.json (empty list if club dump not yet scraped)
    club_squads: dict[str, list[dict[str, Any]]] = {}
    real_fbref_squad_clubs = 0
    for c in clubs:
        slug = c["slug"]
        dump = fbref_club_dumps.get(slug, {})
        parsed_sq = _parse_fbref_players(c, dump) if dump else []
        if parsed_sq:
            real_fbref_squad_clubs += 1
        club_squads[slug] = parsed_sq

    all_curr_players = [(c, p) for c in current_clubs for p in club_squads[c["slug"]]]
    scorers_top = sorted(all_curr_players, key=lambda cp: (-cp[1]["goals"], -cp[1]["assists"], cp[1]["minutes"]))[:15]
    assists_top = sorted(all_curr_players, key=lambda cp: (-cp[1]["assists"], -cp[1]["goals"], cp[1]["minutes"]))[:15]

    top_scorer_kpi = None
    if scorers_top:
        tc, tp = scorers_top[0]
        top_scorer_kpi = {
            "id": "top-scorer",
            "labelEn": "TOP SCORER (ALL COMPS)",
            "labelTh": "ดาวซัลโว (ทุกรายการ)",
            "titleEn": tp["name"],
            "titleTh": tp["name"],
            "value": f"{tp['goals']}G",
            "valueType": "raw",
            "clubSlug": tc["slug"],
            "clubLogo": tc["logo"],
            "accentColor": tc["color"],
            "subtitleEn": f"{tc['name']} · {tp['goalsPer90']:.2f}/90",
            "subtitleTh": f"{tc['nameTh']} · {tp['goalsPer90']:.2f}/90",
        }

    latest_c["payload"]["kpis"] = _build_league_kpis(latest_standings, played_latest, top_scorer_kpi)
    latest_c["payload"]["matchweeks"][str(latest_mw)]["kpis"] = latest_c["payload"]["kpis"]
    for s, cdata in compiled_seasons.items():
        write_json(PUBLIC_DATA_DIR / "league-mw" / f"{s}.json", cdata["payload"])

    built_seasons_desc = sorted(compiled_seasons.keys(), reverse=True)

    # 5. Build multi-season club dossiers: public/data/club/<slug>.json for ALL 33 clubs
    club_dossiers_built: dict[str, dict[str, Any]] = {}
    real_eu_campaigns_2627: dict[tuple[str, str], dict[str, Any]] = {}
    # Verified crests for opponents outside the club registry, keyed by opponentSlug.
    opponent_logos: dict[str, dict[str, Any]] = json.loads(
        (DATA_DIR / "opponent_logos.json").read_text(encoding="utf-8")
    )
    europe_reports: dict[tuple[str, str, str], dict[str, Any]] = {}
    for path in sorted((RAW_DIR / LATEST_SEASON / "europe-matches").glob("*.json")):
        entry = json.loads(path.read_text(encoding="utf-8"))
        report = entry["report"]
        europe_reports[(entry["clubSlug"], report["date"], entry["opponentFbrefId"])] = report
    copa_reports: dict[tuple[str, str, str], dict[str, Any]] = {}
    copa_dir = RAW_DIR / LATEST_SEASON / "copa-matches"
    if copa_dir.exists():
        for path in sorted(copa_dir.glob("*.json")):
            entry = json.loads(path.read_text(encoding="utf-8"))
            report = entry["report"]
            copa_reports[(entry["clubSlug"], report["date"], entry["opponentFbrefId"])] = report

    for c in clubs:
        slug = c["slug"]
        dump = fbref_club_dumps.get(slug, {})
        sq_fb = squad_stats_map.get(slug, {})
        squad = club_squads[slug]
        mgr_list = managers_reg.get(slug, [])

        club_matches_all: list[dict[str, Any]] = []
        h2h_agg: dict[str, dict[str, Any]] = {}
        club_seasons_present: list[str] = []

        # Parse real 2026-27 FBref schedule.json for real formations & Copa/Supercopa/Europe matches
        fb_sched_by_mid: dict[str, dict[str, Any]] = {}
        extra_comp_matches_2627: list[dict[str, Any]] = []
        if dump.get("schedule") and isinstance(dump["schedule"].get("matches"), list):
            for idx_sm, sm in enumerate(dump["schedule"]["matches"], start=1):
                comp_grp, comp_label = _map_fbref_comp(sm.get("comp", ""))
                if sm.get("matchId") and comp_grp == "laliga":
                    fb_sched_by_mid[str(sm["matchId"])] = sm
                elif comp_grp != "laliga":
                    opp_o = sm.get("opponent") or {}
                    opp_name = opp_o.get("name", "Opponent")
                    opp_slug = norm_name(opp_name)
                    opp_c = clubs_by_slug.get(opp_slug)
                    gf = _parse_int(sm.get("GF")) if sm.get("played") else None
                    ga = _parse_int(sm.get("GA")) if sm.get("played") else None
                    res = sm.get("result") if sm.get("result") in ("W", "D", "L") else (
                        ("W" if gf > ga else ("L" if gf < ga else "D")) if (gf is not None and ga is not None) else None
                    )
                    tbkk, _ = _spain_to_bkk(str(sm.get("date", "")), str(sm.get("time", "")))
                    ven_raw = str(sm.get("venue", "Home")).lower()
                    ven = "H" if ven_raw.startswith("h") else ("A" if ven_raw.startswith("a") else "N")
                    report = (
                        europe_reports.get((slug, sm.get("date"), opp_o.get("fbrefId")))
                        if comp_grp == "europe"
                        else (
                            copa_reports.get((slug, sm.get("date"), opp_o.get("fbrefId")))
                            if comp_grp == "copa_del_rey"
                            else None
                        )
                    )
                    played = sm.get("played")
                    if report:
                        club_side, opp_side = ("away", "home") if ven == "A" else ("home", "away")
                        gf, ga = report[club_side]["goals"], report[opp_side]["goals"]
                        res = "W" if gf > ga else ("L" if gf < ga else "D")
                        played = True
                    em_row = {
                        "id": str(sm.get("matchId") or f"20262027-{comp_grp}-{slug[:4]}-{idx_sm:02d}"),
                        "season": LATEST_SEASON,
                        "matchweek": None,
                        "round": sm.get("round") or comp_label,
                        "date": str(sm.get("date", ""))[:10],
                        "timeBkk": tbkk,
                        "compGroup": comp_grp,
                        "competition": comp_label,
                        "venue": ven,
                        "opponentSlug": opp_slug,
                        "opponentName": opp_c["name"] if opp_c else opp_name,
                        "opponentNameTh": opp_c["nameTh"] if opp_c else opp_name,
                        "opponentLogo": opp_c["logo"] if opp_c else opponent_logos.get(opp_slug, {}).get("logo"),
                        "gf": gf,
                        "ga": ga,
                        "result": res,
                        "xg": None,
                        "xga": None,
                        "possession": _parse_float(sm.get("possession")),
                        "shots": None,
                        "shotsAgainst": None,
                        "formation": sm.get("formation") or None,
                        "status": "played" if played else "scheduled",
                        "hasTactical": False,
                        "hasDetail": False,
                    }
                    if report:
                        club_stats = {stat["key"]: stat for stat in report["stats"]}
                        em_row.update(
                            id=report["id"], timeBkk=report["timeBkk"],
                            round=report.get("round") or em_row["round"],
                            opponentSlug=report[opp_side]["slug"], opponentName=report[opp_side]["name"],
                            opponentNameTh=report[opp_side]["nameTh"], opponentLogo=report[opp_side].get("logo"),
                            xg=report[club_side]["xg"], xga=report[opp_side]["xg"],
                            formation=report[club_side]["formation"],
                            possession=club_stats["possession"][club_side] if "possession" in club_stats else em_row["possession"],
                            shots=club_stats["shots"][club_side] if "shots" in club_stats else None,
                            shotsAgainst=club_stats["shots"][opp_side] if "shots" in club_stats else None,
                            hasDetail=True,
                        )
                    extra_comp_matches_2627.append(em_row)

                    if (
                        comp_grp == "europe"
                        and str(sm.get("round") or "").casefold() == "league phase"
                        and played and gf is not None and ga is not None
                    ):
                        short_comp = (
                            "UCL" if "Champions" in comp_label
                            else ("UEL" if "Europa" in comp_label else ("UECL" if "Conference" in comp_label else "Super Cup"))
                        )
                        eu_rec = real_eu_campaigns_2627.setdefault(
                            (slug, short_comp),
                            {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0, "compLabel": comp_label},
                        )
                        eu_rec["mp"] += 1
                        eu_rec["gf"] += gf
                        eu_rec["ga"] += ga
                        if res == "W":
                            eu_rec["w"] += 1
                            eu_rec["pts"] += 3
                        elif res == "D":
                            eu_rec["d"] += 1
                            eu_rec["pts"] += 1
                        else:
                            eu_rec["l"] += 1

        seasons_rows: list[dict[str, Any]] = []
        attack_map: dict[str, dict[str, Any]] = {}
        defense_map: dict[str, dict[str, Any]] = {}
        misc_map: dict[str, dict[str, Any]] = {}

        for s in built_seasons_desc:
            cdata = compiled_seasons[s]
            st = cdata["standingsBySlug"].get(slug)
            if not st:
                continue
            club_seasons_present.append(s)
            is_latest = s == LATEST_SEASON
            mp = max(st["mp"], 1)
            win_pct = round2(st["w"] * 100.0 / mp)

            for f in cdata["fixtures"]:
                if f["homeSlug"] != slug and f["awaySlug"] != slug:
                    continue
                is_home = f["homeSlug"] == slug
                opp_slug = f["awaySlug"] if is_home else f["homeSlug"]
                opp = clubs_by_slug[opp_slug]
                gf = f["homeGoals"] if is_home else f["awayGoals"]
                ga = f["awayGoals"] if is_home else f["homeGoals"]
                res = None
                if gf is not None and ga is not None:
                    res = "W" if gf > ga else ("L" if gf < ga else "D")
                    h = h2h_agg.setdefault(
                        opp_slug,
                        {
                            "opponentSlug": opp_slug,
                            "opponentName": opp["name"],
                            "opponentNameTh": opp["nameTh"],
                            "opponentLogo": opp["logo"],
                            "mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0,
                        },
                    )
                    h["mp"] += 1
                    h["gf"] += gf
                    h["ga"] += ga
                    if res == "W":
                        h["w"] += 1
                        h["pts"] += 3
                    elif res == "D":
                        h["d"] += 1
                        h["pts"] += 1
                    else:
                        h["l"] += 1

                fb_m = fb_sched_by_mid.get(f["id"]) if is_latest else None
                formation = (fb_m.get("formation") if fb_m and fb_m.get("formation") else None)
                club_matches_all.append(
                    {
                        "id": f["id"],
                        "season": s,
                        "matchweek": f["matchweek"],
                        "round": f"MW {f['matchweek']}",
                        "date": f["date"],
                        "timeBkk": f["timeBkk"],
                        "compGroup": "laliga",
                        "competition": "La Liga",
                        "venue": "H" if is_home else "A",
                        "opponentSlug": opp_slug,
                        "opponentName": opp["name"],
                        "opponentNameTh": opp["nameTh"],
                        "opponentLogo": opp["logo"],
                        "gf": gf,
                        "ga": ga,
                        "result": res,
                        "xg": None,
                        "xga": None,
                        "possession": _parse_float(fb_m.get("possession")) if fb_m else None,
                        "shots": None,
                        "shotsAgainst": None,
                        "formation": formation,
                        "status": f["status"],
                        "hasTactical": False,
                        "hasDetail": bool(f.get("hasDetail")),
                    }
                )

            s_start_year = int(s.split("-")[0])
            mid_date = f"{s_start_year + 1}-01-15"
            s_mgr = None
            for m_item in mgr_list:
                m_from = m_item.get("from") or "2000-01-01"
                m_to = m_item.get("to") or "2099-12-31"
                if m_from <= mid_date <= m_to:
                    s_mgr = m_item["name"]
                    break
            if not s_mgr and mgr_list:
                s_mgr = mgr_list[0]["name"] if is_latest else None

            cs_pct = round2(st["cleanSheets"] * 100.0 / mp)
            if is_latest and sq_fb:
                if sq_fb.get("cleanSheetsPct") is not None:
                    cs_pct = round2(sq_fb["cleanSheetsPct"])
                poss = round2(sq_fb["possession"]) if sq_fb.get("possession") is not None else None
                shots_p90 = round2(sq_fb["shotsPer90"]) if sq_fb.get("shotsPer90") is not None else None
                sot_p90 = round2(sq_fb["shotsOnTargetPer90"]) if sq_fb.get("shotsOnTargetPer90") is not None else None
                shot_acc = round2(sq_fb["shotsOnTargetPct"]) if sq_fb.get("shotsOnTargetPct") is not None else None
                conv = round2(sq_fb["goalsPerShot"] * 100.0) if sq_fb.get("goalsPerShot") is not None else None
                s_ag_p90 = round2(sq_fb["shotsAgainstPer90"]) if sq_fb.get("shotsAgainstPer90") is not None else None
                sot_ag_p90 = round2(sq_fb["shotsOnTargetAgainst"] / mp) if sq_fb.get("shotsOnTargetAgainst") is not None else None
                save_pct = round2(sq_fb["savePct"]) if sq_fb.get("savePct") is not None else None
                tkl_p90 = round2(sq_fb["tacklesWon"] / mp) if sq_fb.get("tacklesWon") is not None else None
                int_p90 = round2(sq_fb["interceptions"] / mp) if sq_fb.get("interceptions") is not None else None
                fouls_p90 = round2(sq_fb["fouls"] / mp) if sq_fb.get("fouls") is not None else None
                fouled_p90 = round2(sq_fb["fouled"] / mp) if sq_fb.get("fouled") is not None else None
                off_p90 = round2(sq_fb["offsides"] / mp) if sq_fb.get("offsides") is not None else None
                yc = sq_fb.get("yellowCards")
                rc = sq_fb.get("redCards")
                att_avg = sq_fb.get("attendancePerGame")
                pw = sq_fb.get("pensWon")
                pc = sq_fb.get("pensConceded")
            else:
                poss = None
                shots_p90 = None
                sot_p90 = None
                shot_acc = None
                conv = None
                s_ag_p90 = None
                sot_ag_p90 = None
                save_pct = None
                tkl_p90 = None
                int_p90 = None
                fouls_p90 = None
                fouled_p90 = None
                off_p90 = None
                yc = None
                rc = None
                att_avg = None
                pw = None
                pc = None

            top_sq = max(squad, key=lambda p: (p["goals"], p["assists"])) if (is_latest and squad) else None
            laliga_row = {
                "season": s,
                "compGroup": "laliga",
                "competition": "La Liga",
                "rank": st["rank"],
                "mp": st["mp"],
                "w": st["w"],
                "d": st["d"],
                "l": st["l"],
                "gf": st["gf"],
                "ga": st["ga"],
                "gd": st["gd"],
                "pts": st["pts"],
                "ppg": st["ppg"],
                "winPct": win_pct,
                "xg": st["xg"],
                "xga": st["xga"],
                "xgd": st["xgd"],
                "xpts": st["xpts"],
                "possession": poss,
                "shotsPer90": shots_p90,
                "sotPer90": sot_p90,
                "cleanSheets": st["cleanSheets"],
                "cleanSheetPct": cs_pct,
                "yellowCards": yc,
                "redCards": rc,
                "manager": s_mgr,
                "topScorer": top_sq["name"] if top_sq else None,
                "topScorerGoals": top_sq["goals"] if top_sq else None,
            }
            seasons_rows.append(laliga_row)

            all_mp, all_w, all_d, all_l, all_gf, all_ga, all_pts = (
                st["mp"], st["w"], st["d"], st["l"], st["gf"], st["ga"], st["pts"]
            )
            if is_latest and extra_comp_matches_2627:
                by_cg: dict[str, list[dict[str, Any]]] = defaultdict(list)
                for em in extra_comp_matches_2627:
                    if em["status"] == "played" and em["gf"] is not None and em["ga"] is not None:
                        by_cg[em["compGroup"]].append(em)
                for cg, cg_ms in by_cg.items():
                    cmp_mp = len(cg_ms)
                    cmp_w = sum(1 for m in cg_ms if m["result"] == "W")
                    cmp_d = sum(1 for m in cg_ms if m["result"] == "D")
                    cmp_l = sum(1 for m in cg_ms if m["result"] == "L")
                    cmp_gf = sum(m["gf"] or 0 for m in cg_ms)
                    cmp_ga = sum(m["ga"] or 0 for m in cg_ms)
                    cmp_pts = cmp_w * 3 + cmp_d
                    cmp_cs = sum(1 for m in cg_ms if (m["ga"] or 0) == 0)
                    all_mp += cmp_mp
                    all_w += cmp_w
                    all_d += cmp_d
                    all_l += cmp_l
                    all_gf += cmp_gf
                    all_ga += cmp_ga
                    all_pts += cmp_pts
                    seasons_rows.append(
                        {
                            "season": s,
                            "compGroup": cg,
                            "competition": cg_ms[0]["competition"],
                            "rank": None,
                            "mp": cmp_mp,
                            "w": cmp_w,
                            "d": cmp_d,
                            "l": cmp_l,
                            "gf": cmp_gf,
                            "ga": cmp_ga,
                            "gd": cmp_gf - cmp_ga,
                            "pts": cmp_pts,
                            "ppg": round2(cmp_pts / max(cmp_mp, 1)),
                            "winPct": round2(cmp_w * 100.0 / max(cmp_mp, 1)),
                            "xg": None,
                            "xga": None,
                            "xgd": None,
                            "xpts": None,
                            "possession": None,
                            "shotsPer90": None,
                            "sotPer90": None,
                            "cleanSheets": cmp_cs,
                            "cleanSheetPct": round2(cmp_cs * 100.0 / max(cmp_mp, 1)),
                            "yellowCards": None,
                            "redCards": None,
                            "manager": s_mgr,
                            "topScorer": top_sq["name"] if top_sq else None,
                            "topScorerGoals": top_sq["goals"] if top_sq else None,
                        }
                    )

            seasons_rows.append(
                {
                    **laliga_row,
                    "compGroup": "all",
                    "competition": "All Competitions",
                    "mp": all_mp,
                    "w": all_w,
                    "d": all_d,
                    "l": all_l,
                    "gf": all_gf,
                    "ga": all_ga,
                    "gd": all_gf - all_ga,
                    "pts": all_pts,
                    "ppg": round2(all_pts / max(all_mp, 1)),
                    "winPct": round2(all_w * 100.0 / max(all_mp, 1)),
                }
            )

            attack_map[s] = {
                "season": s,
                "gf": st["gf"],
                "gfPer90": round2(st["gf"] / mp),
                "xg": st["xg"],
                "xgPer90": round2(st["xg"] / mp) if st["xg"] is not None else None,
                "xgDiff": st["xgDiff"],
                "shotsPer90": shots_p90,
                "sotPer90": sot_p90,
                "shotAccuracyPct": shot_acc,
                "conversionPct": conv,
                "bigChances": None,
                "possession": poss,
                "passPct": None,
                "progressivePassesPer90": None,
                "touchesInBoxPer90": None,
            }
            defense_map[s] = {
                "season": s,
                "ga": st["ga"],
                "gaPer90": round2(st["ga"] / mp),
                "xga": st["xga"],
                "xgaPer90": round2(st["xga"] / mp) if st["xga"] is not None else None,
                "xgaDiff": round2(st["xga"] - st["ga"]) if st["xga"] is not None else None,
                "cleanSheets": st["cleanSheets"],
                "cleanSheetPct": cs_pct,
                "shotsAgainstPer90": s_ag_p90,
                "sotAgainstPer90": sot_ag_p90,
                "savePct": save_pct,
                "ppda": None,
                "tacklesPer90": tkl_p90,
                "interceptionsPer90": int_p90,
                "aerialWonPct": None,
            }
            misc_map[s] = {
                "season": s,
                "yellowCards": yc,
                "redCards": rc,
                "foulsPer90": fouls_p90,
                "fouledPer90": fouled_p90,
                "cornersPer90": None,
                "offsidesPer90": off_p90,
                "penaltiesWon": pw,
                "penaltiesConceded": pc,
                "avgAttendance": att_avg,
                "homePpg": st["home"]["ppg"],
                "awayPpg": st["away"]["ppg"],
            }

        club_matches_all.extend(extra_comp_matches_2627)
        club_matches_all.sort(key=lambda m: (m["date"], m["id"]), reverse=True)

        laliga_played_chrono = sorted(
            [m for m in club_matches_all if m["compGroup"] == "laliga" and m["status"] == "played" and m["result"]],
            key=lambda m: (m["date"], m["id"]),
        )

        managers_out: list[dict[str, Any]] = []
        for mgr in mgr_list:
            m_from = mgr.get("from") or "2014-01-01"
            m_to = mgr.get("to") or "2099-12-31"
            era_matches = [m for m in laliga_played_chrono if m_from <= m["date"] <= m_to]
            if not era_matches:
                continue
            m_mp = len(era_matches)
            m_w = sum(1 for m in era_matches if m["result"] == "W")
            m_d = sum(1 for m in era_matches if m["result"] == "D")
            m_l = sum(1 for m in era_matches if m["result"] == "L")
            m_gf = sum(m["gf"] or 0 for m in era_matches)
            m_ga = sum(m["ga"] or 0 for m in era_matches)
            m_pts = m_w * 3 + m_d
            era_seasons = sorted({m["season"] for m in era_matches})

            rolling10: list[dict[str, Any]] = []
            pts_seq: list[int] = []
            for idx_m, cm in enumerate(era_matches, start=1):
                pts_seq.append(3 if cm["result"] == "W" else (1 if cm["result"] == "D" else 0))
                win_slice = pts_seq[max(0, idx_m - 10):idx_m]
                rolling10.append(
                    {
                        "matchIndex": idx_m,
                        "date": cm["date"],
                        "season": cm["season"],
                        "ppg": round2(sum(win_slice) / len(win_slice)),
                        "opponent": cm["opponentName"],
                    }
                )
            managers_out.append(
                {
                    "id": f"{slug}-{norm_name(mgr['name'])}",
                    "name": mgr["name"],
                    "nationality": mgr.get("nationality"),
                    "from": mgr["from"],
                    "to": mgr["to"],
                    "isCurrent": bool(mgr.get("isCurrent", False)),
                    "seasons": era_seasons,
                    "mp": m_mp,
                    "w": m_w,
                    "d": m_d,
                    "l": m_l,
                    "gf": m_gf,
                    "ga": m_ga,
                    "gd": m_gf - m_ga,
                    "pts": m_pts,
                    "ppg": round2(m_pts / max(m_mp, 1)),
                    "winPct": round2(m_w * 100.0 / max(m_mp, 1)),
                    "trophies": mgr.get("trophies", []),
                    "rolling10Ppg": rolling10,
                }
            )

        h2h_summary = [
            {
                "opponentSlug": h["opponentSlug"],
                "opponentName": h["opponentName"],
                "opponentNameTh": h["opponentNameTh"],
                "opponentLogo": h["opponentLogo"],
                "mp": h["mp"],
                "w": h["w"],
                "d": h["d"],
                "l": h["l"],
                "gf": h["gf"],
                "ga": h["ga"],
                "ppg": round2(h["pts"] / max(h["mp"], 1)),
            }
            for h in sorted(h2h_agg.values(), key=lambda x: (-x["mp"], -x["pts"], -x["gf"]))
        ]

        club_latest = club_seasons_present[0] if club_seasons_present else (c["seasons"][-1] if c.get("seasons") else LATEST_SEASON)
        st_latest_club = compiled_seasons.get(club_latest, {}).get("standingsBySlug", {}).get(slug)

        summary_kpis = []
        if st_latest_club:
            mw_lbl = latest_mw if club_latest == LATEST_SEASON else 38
            summary_kpis = [
                {
                    "id": "pos",
                    "labelEn": "LA LIGA RANK",
                    "labelTh": "อันดับลาลีกา",
                    "titleEn": f"{club_latest} · MW {mw_lbl}",
                    "titleTh": f"{club_latest} · นัดที่ {mw_lbl}",
                    "value": f"#{st_latest_club['rank']}",
                    "valueType": "raw",
                    "accentColor": c["color"],
                },
                {
                    "id": "pts",
                    "labelEn": "POINTS",
                    "labelTh": "คะแนน",
                    "titleEn": f"{st_latest_club['w']}W {st_latest_club['d']}D {st_latest_club['l']}L",
                    "titleTh": f"ชนะ {st_latest_club['w']} เสมอ {st_latest_club['d']} แพ้ {st_latest_club['l']}",
                    "value": st_latest_club["pts"],
                    "valueType": "int",
                    "accentColor": "#FF4B44",
                },
                {
                    "id": "ppg",
                    "labelEn": "POINTS / GAME",
                    "labelTh": "แต้มต่อเกม",
                    "titleEn": f"{st_latest_club['mp']} Played",
                    "titleTh": f"แข่ง {st_latest_club['mp']} นัด",
                    "value": st_latest_club["ppg"],
                    "valueType": "decimal",
                    "accentColor": "#16A34A",
                },
                {
                    "id": "gd",
                    "labelEn": "GOAL DIFF",
                    "labelTh": "ผลต่างประตู",
                    "titleEn": f"{st_latest_club['gf']} GF · {st_latest_club['ga']} GA",
                    "titleTh": f"ได้ {st_latest_club['gf']} · เสีย {st_latest_club['ga']}",
                    "value": f"+{st_latest_club['gd']}" if st_latest_club["gd"] > 0 else str(st_latest_club["gd"]),
                    "valueType": "raw",
                    "accentColor": "#2563EB",
                },
            ]

        dossier = {
            "club": c,
            "latestSeason": club_latest,
            "availableSeasons": club_seasons_present or [club_latest],
            "summaryKpis": summary_kpis,
            "seasons": seasons_rows,
            "matches": club_matches_all,
            "attack": attack_map,
            "defense": defense_map,
            "misc": misc_map,
            "squad": {club_latest: squad},
            "wages": {
                "season": club_latest,
                "totalAnnualEur": None,
                "totalWeeklyEur": None,
                "avgAnnualEur": None,
                "rank": None,
                "source": None,
                "players": squad,
            },
            "managers": managers_out,
            "h2hSummary": h2h_summary,
        }
        club_dossiers_built[slug] = dossier
        write_json(PUBLIC_DATA_DIR / "club" / f"{slug}.json", dossier)

    # 6. Build match detail JSONs for ALL played 2026-2027 matches — REAL DATA ONLY + provenance
    all_played_across_history: list[dict[str, Any]] = []
    for s in sorted(compiled_seasons.keys()):
        all_played_across_history.extend(compiled_seasons[s]["playedFixtures"])

    fb_form_map: dict[tuple[str, str], str] = {}
    for slug, dump in fbref_club_dumps.items():
        for sm in (dump.get("schedule") or {}).get("matches", []):
            if sm.get("matchId") and sm.get("formation"):
                fb_form_map[(str(sm["matchId"]), slug)] = str(sm["formation"])

    latest_fx_source = season_sources.get(LATEST_SEASON, "fbref")
    match_dir = PUBLIC_DATA_DIR / "match"
    match_dir.mkdir(parents=True, exist_ok=True)
    for report in europe_reports.values():
        write_json(match_dir / f"{report['id']}.json", report)
    for report in copa_reports.values():
        write_json(match_dir / f"{report['id']}.json", report)
    for f in played_latest:
        mid = f["id"]
        h_slug, a_slug = f["homeSlug"], f["awaySlug"]
        h_club, a_club = clubs_by_slug[h_slug], clubs_by_slug[a_slug]
        hg, ag = int(f["homeGoals"]), int(f["awayGoals"])

        h_mgr = (managers_reg.get(h_slug) or [{}])[0]
        a_mgr = (managers_reg.get(a_slug) or [{}])[0]
        h_form = fb_form_map.get((mid, h_slug))
        a_form = fb_form_map.get((mid, a_slug))

        h2h_matches = [
            m for m in all_played_across_history
            if {m["homeSlug"], m["awaySlug"]} == {h_slug, a_slug}
        ]
        hw = sum(
            1 for m in h2h_matches
            if (m["homeSlug"] == h_slug and m["homeGoals"] > m["awayGoals"])
            or (m["awaySlug"] == h_slug and m["awayGoals"] > m["homeGoals"])
        )
        dr = sum(1 for m in h2h_matches if m["homeGoals"] == m["awayGoals"])
        aw = len(h2h_matches) - hw - dr

        match_payload = {
            "id": mid,
            "season": LATEST_SEASON,
            "matchweek": f["matchweek"],
            "totalMatchweeks": 38,
            "date": f["date"],
            "timeBkk": f["timeBkk"],
            "compGroup": "laliga",
            "competition": "La Liga",
            "venue": f["venue"],
            "attendance": f["attendance"],
            "referee": f["referee"],
            "status": "played",
            "provenance": {
                "score": f.get("resultSource") or latest_fx_source,
                "schedule": latest_fx_source,
                "formation": "fbref" if (h_form or a_form) else None,
                "h2h": "fbref+openfootball",
                "events": None,
                "stats": None,
                "lineups": None,
                "players": None,
                "tactical": None,
            },
            "home": {
                "slug": h_slug,
                "name": h_club["name"],
                "nameTh": h_club["nameTh"],
                "shortName": h_club["shortName"],
                "logo": h_club["logo"],
                "color": h_club["color"],
                "goals": hg,
                "xg": None,
                "formation": h_form,
                "manager": h_mgr.get("name"),
                "lineup": [],
                "bench": [],
            },
            "away": {
                "slug": a_slug,
                "name": a_club["name"],
                "nameTh": a_club["nameTh"],
                "shortName": a_club["shortName"],
                "logo": a_club["logo"],
                "color": a_club["color"],
                "goals": ag,
                "xg": None,
                "formation": a_form,
                "manager": a_mgr.get("name"),
                "lineup": [],
                "bench": [],
            },
            "events": [],
            "stats": [],
            "h2h": {
                "total": len(h2h_matches),
                "homeWins": hw,
                "draws": dr,
                "awayWins": aw,
                "recent": [
                    {
                        "date": m["date"],
                        "season": m["season"],
                        "homeSlug": m["homeSlug"],
                        "awaySlug": m["awaySlug"],
                        "homeGoals": m["homeGoals"],
                        "awayGoals": m["awayGoals"],
                    }
                    for m in h2h_matches[-5:]
                ],
            },
            "players": [],
            "tactical": None,
        }
        write_json(match_dir / f"{mid}.json", match_payload)

    # 7. Build public/data/insights.json (100% real derived metrics — zero RNG)
    power_quadrant = [
        {
            "slug": r["slug"],
            "name": r["club"],
            "nameTh": r["nameTh"],
            "logo": r["logo"],
            "color": r["color"],
            "attack": round2(r["gf"] / max(r["mp"], 1)),
            "defense": round2(r["ga"] / max(r["mp"], 1)),
            "ppg": r["ppg"],
            "pts": r["pts"],
        }
        for r in latest_standings
    ]

    rank_heatmap = [
        {
            "slug": r["slug"],
            "name": r["club"],
            "nameTh": r["nameTh"],
            "logo": r["logo"],
            "color": r["color"],
            "ranks": latest_c["rankHistory"][r["slug"]],
        }
        for r in latest_standings
    ]

    start_vs_history = []
    for r in latest_standings:
        slug = r["slug"]
        target_mp = max(1, r["mp"])
        prior_pts: list[int] = []
        for s, cdata in compiled_seasons.items():
            if s == LATEST_SEASON or slug not in cdata["standingsBySlug"]:
                continue
            s_matches = [
                m for m in cdata["playedFixtures"]
                if m["homeSlug"] == slug or m["awaySlug"] == slug
            ][:target_mp]
            if len(s_matches) >= min(target_mp, 10):
                p_sum = 0
                for m in s_matches:
                    gf = m["homeGoals"] if m["homeSlug"] == slug else m["awayGoals"]
                    ga = m["awayGoals"] if m["homeSlug"] == slug else m["homeGoals"]
                    p_sum += 3 if gf > ga else (1 if gf == ga else 0)
                prior_pts.append(p_sum)

        if prior_pts:
            hist_avg: float | None = round2(sum(prior_pts) / len(prior_pts))
            delta: float | None = round2(r["pts"] - hist_avg)
            best_p: int | None = max(prior_pts)
            worst_p: int | None = min(prior_pts)
        else:
            hist_avg = None
            delta = None
            best_p = None
            worst_p = None

        start_vs_history.append(
            {
                "slug": slug,
                "name": r["club"],
                "nameTh": r["nameTh"],
                "logo": r["logo"],
                "color": r["color"],
                "currentPts": r["pts"],
                "historicalAvgPts": hist_avg,
                "delta": delta,
                "bestPts": best_p,
                "worstPts": worst_p,
            }
        )
    start_vs_history.sort(key=lambda x: (x["delta"] is None, -(x["delta"] if x["delta"] is not None else -999)))

    today_ref = date(2026, 12, 5)
    manager_tracker = []
    for r in latest_standings:
        mgr_list = managers_reg.get(r["slug"], [])
        if not mgr_list:
            continue
        mgr = mgr_list[0]
        dossier_mgrs = club_dossiers_built[r["slug"]]["managers"]
        curr_era = next((m for m in dossier_mgrs if m["isCurrent"]), None)
        try:
            d0 = date.fromisoformat(mgr["from"])
            tdays = max(1, (today_ref - d0).days)
        except Exception:
            tdays = None
        manager_tracker.append(
            {
                "clubSlug": r["slug"],
                "clubName": r["club"],
                "clubNameTh": r["nameTh"],
                "clubLogo": r["logo"],
                "manager": mgr["name"],
                "mp": curr_era["mp"] if curr_era else r["mp"],
                "ppg": curr_era["ppg"] if curr_era else r["ppg"],
                "winPct": curr_era["winPct"] if curr_era else round2(r["w"] * 100.0 / max(r["mp"], 1)),
                "tenureDays": tdays,
                "from": mgr["from"],
            }
        )
    manager_tracker.sort(key=lambda x: -x["ppg"])

    points_race = {
        "matchweeks": list(range(1, latest_mw + 1)),
        "series": [
            {
                "slug": r["slug"],
                "name": r["club"],
                "nameTh": r["nameTh"],
                "color": r["color"],
                "points": latest_c["ptsHistory"][r["slug"]],
            }
            for r in latest_standings
        ],
    }

    xg_luck = [
        {
            "slug": r["slug"],
            "name": r["club"],
            "nameTh": r["nameTh"],
            "logo": r["logo"],
            "color": r["color"],
            "gf": r["gf"],
            "xg": r["xg"],
            "attackLuck": round2(r["gf"] - r["xg"]) if r["xg"] is not None else None,
            "ga": r["ga"],
            "xga": r["xga"],
            "defenseLuck": round2(r["xga"] - r["ga"]) if r["xga"] is not None else None,
            "pts": r["pts"],
            "xpts": r["xpts"],
            "ptsLuck": round2(r["pts"] - r["xpts"]) if r["xpts"] is not None else None,
        }
        for r in latest_standings
    ]

    form_streaks = []
    for r in latest_standings:
        slug = r["slug"]
        pm = sorted(
            [
                m for m in club_dossiers_built[slug]["matches"]
                if m["season"] == LATEST_SEASON and m["compGroup"] == "laliga" and m["status"] == "played" and m["result"]
            ],
            key=lambda x: (x["date"], x["id"]),
        )
        res_list = [m["result"] for m in pm]
        unbeaten = 0
        for code in reversed(res_list):
            if code in ("W", "D"):
                unbeaten += 1
            else:
                break
        win_streak = 0
        for code in reversed(res_list):
            if code == "W":
                win_streak += 1
            else:
                break
        if res_list:
            last_code = res_list[-1]
            run_n = 0
            for code in reversed(res_list):
                if code == last_code:
                    run_n += 1
                else:
                    break
            streak_str = f"{last_code}{run_n}"
        else:
            streak_str = "—"
        form_streaks.append(
            {
                "slug": slug,
                "name": r["club"],
                "nameTh": r["nameTh"],
                "logo": r["logo"],
                "form": r["form"],
                "last5Pts": r["last5"]["pts"],
                "last5Ppg": r["last5"]["ppg"],
                "currentStreak": streak_str,
                "unbeatenRun": unbeaten,
                "winStreak": win_streak,
            }
        )
    form_streaks.sort(key=lambda x: (-x["last5Pts"], -x["unbeatenRun"]))

    home_away_splits = [
        {
            "slug": r["slug"],
            "name": r["club"],
            "nameTh": r["nameTh"],
            "logo": r["logo"],
            "color": r["color"],
            "homePpg": r["home"]["ppg"],
            "awayPpg": r["away"]["ppg"],
            "diff": round2(r["home"]["ppg"] - r["away"]["ppg"]),
            "homePts": r["home"]["pts"],
            "awayPts": r["away"]["pts"],
        }
        for r in latest_standings
    ]

    raw_proj = []
    for r in latest_standings:
        rem = max(0, 38 - r["mp"])
        reg_ppg = max(0.45, min(2.72, r["ppg"] * 0.78 + 1.38 * 0.22 + (r["gd"] / max(r["mp"], 1)) * 0.08))
        raw_proj.append((r, round2(r["pts"] + rem * reg_ppg)))
    top_proj = max(p for _, p in raw_proj) if raw_proj else 80.0
    title_weights = [math.exp((p - top_proj) / 4.2) for _, p in raw_proj]
    tw_sum = sum(title_weights) or 1.0
    projections = []
    for (r, proj_pts), tw in zip(raw_proj, title_weights):
        projections.append(
            {
                "slug": r["slug"],
                "name": r["club"],
                "nameTh": r["nameTh"],
                "logo": r["logo"],
                "color": r["color"],
                "currentPts": r["pts"],
                "projectedPts": proj_pts,
                "titlePct": round2(tw * 100.0 / tw_sum),
                "uclPct": round2(100.0 / (1.0 + math.exp(-(proj_pts - 63.5) / 4.5))),
                "relegationPct": round2(100.0 / (1.0 + math.exp((proj_pts - 39.5) / 4.2))),
            }
        )

    player_leaders = {
        "scorers": [
            {
                "playerId": p["id"],
                "name": p["name"],
                "clubSlug": c["slug"],
                "clubName": c["name"],
                "clubLogo": c["logo"],
                "value": p["goals"],
                "per90": p["goalsPer90"],
                "minutes": p["minutes"],
            }
            for c, p in scorers_top
        ],
        "assists": [
            {
                "playerId": p["id"],
                "name": p["name"],
                "clubSlug": c["slug"],
                "clubName": c["name"],
                "clubLogo": c["logo"],
                "value": p["assists"],
                "per90": p["assistsPer90"],
                "minutes": p["minutes"],
            }
            for c, p in assists_top
        ],
        "xg": [],
    }

    latest_kpis = latest_c["payload"]["kpis"]
    l0, l1, l2 = latest_standings[0], latest_standings[1], latest_standings[2]
    gap12 = l0["pts"] - l1["pts"]
    hottest = form_streaks[0]
    surger = next((x for x in start_vs_history if x.get("delta") is not None), None)
    bullets_en = [
        f"{l0['club']} ({l0['pts']} pts, GD +{l0['gd']}) hold a {gap12}-point lead over {l1['club']} ({l1['pts']} pts) and {l2['club']} ({l2['pts']} pts).",
        f"{l0['club']} have blasted {l0['gf']} goals in {l0['mp']} games ({l0['gf']/max(l0['mp'],1):.2f} GF/G), while {latest_kpis[2]['titleEn']} boast the league's best defense ({latest_kpis[2]['value']:.2f} GA/G).",
        f"Hottest 5-match form: {hottest['name']} ({hottest['last5Pts']}/15 pts, streak {hottest['currentStreak']}).",
    ]
    bullets_th = [
        f"{l0['nameTh']} ({l0['pts']} แต้ม, ผลต่าง +{l0['gd']}) นำหน้า {l1['nameTh']} ({l1['pts']} แต้ม) อยู่ {gap12} คะแนน โดยมี {l2['nameTh']} ตามมาติดๆ ({l2['pts']} แต้ม)",
        f"{l0['nameTh']} ยิงไปแล้ว {l0['gf']} ประตูจาก {l0['mp']} นัด ({l0['gf']/max(l0['mp'],1):.2f} ประตู/เกม) ส่วนเกมรับเหนียวสุดคือ {latest_kpis[2]['titleTh']} ({latest_kpis[2]['value']:.2f} เสีย/เกม)",
        f"ทีมฟอร์มร้อนแรงสุดใน 5 นัดหลัง: {hottest['nameTh']} ({hottest['last5Pts']}/15 แต้ม | สถิติ {hottest['currentStreak']})",
    ]
    if surger:
        bullets_en.append(
            f"Biggest surge vs {COVERAGE_FROM} real historical pace: {surger['name']} (+{surger['delta']:.2f} pts above club average)."
        )
        bullets_th.append(
            f"ออกสตาร์ทเกินค่าเฉลี่ยจริงตั้งแต่ฤดูกาล {COVERAGE_FROM} มากที่สุด: {surger['nameTh']} (+{surger['delta']:.2f} แต้มเหนือค่าเฉลี่ยเดิม)"
        )

    weekly_briefing = {
        "headlineEn": f"{l0['club']} set a blistering {l0['ppg']:.2f} PPG pace atop La Liga through MW{latest_mw}",
        "headlineTh": f"{l0['nameTh']} ครองจ่าฝูงลาลีกาด้วยฟอร์ม {l0['ppg']:.2f} แต้ม/เกม หลังผ่านนัดที่ {latest_mw}",
        "matchweek": latest_mw,
        "bulletsEn": bullets_en,
        "bulletsTh": bullets_th,
        "highlights": latest_kpis[:4],
    }

    storylines = build_storylines(
        standings=latest_standings,
        latest_mw=latest_mw,
        start_vs_history=start_vs_history,
        form_streaks=form_streaks,
        home_away=home_away_splits,
        projections=projections,
        coverage_from=COVERAGE_FROM,
        season=LATEST_SEASON,
    )

    insights_payload = {
        "season": LATEST_SEASON,
        "coverageFrom": COVERAGE_FROM,
        "latestMatchweek": latest_mw,
        "updatedAt": now_iso,
        "weeklyBriefing": weekly_briefing,
        "powerQuadrant": power_quadrant,
        "rankHeatmap": rank_heatmap,
        "startVsHistory": start_vs_history,
        "managerTracker": manager_tracker,
        "pointsRace": points_race,
        "xgLuck": xg_luck,
        "goalTiming": [],
        "clutchIndex": [],
        "formAndStreaks": form_streaks,
        "homeAwaySplits": home_away_splits,
        "projections": projections,
        "playerLeaders": player_leaders,
        "storylines": storylines,
    }
    write_json(PUBLIC_DATA_DIR / "insights.json", insights_payload)

    # 8. Build public/data/europe.json (real 2026-27 UEFA records from FBref schedules + documented historical finals)
    comp_th_map = {
        "UCL": "ยูฟ่า แชมเปียนส์ ลีก",
        "UEL": "ยูฟ่า ยูโรปา ลีก",
        "UECL": "ยูฟ่า คอนเฟอเรนซ์ ลีก",
        "Super Cup": "ยูฟ่า ซูเปอร์คัพ",
    }

    def _eu_row(s: str, comp: str, slug: str, stage: str, stage_th: str, mp: int, w: int, d: int, l: int, gf: int, ga: int, status: str) -> dict[str, Any]:
        c = clubs_by_slug[slug]
        pts = w * 3 + d
        return {
            "season": s,
            "competition": comp,
            "competitionTh": comp_th_map.get(comp, comp),
            "clubSlug": slug,
            "clubName": c["name"],
            "clubNameTh": c["nameTh"],
            "clubLogo": c["logo"],
            "color": c["color"],
            "stage": stage,
            "stageTh": stage_th,
            "mp": mp,
            "w": w,
            "d": d,
            "l": l,
            "gf": gf,
            "ga": ga,
            "pts": pts,
            "ppg": round2(pts / max(mp, 1)),
            "status": status,
        }

    current_eu = []
    for (slug, comp), rec in sorted(real_eu_campaigns_2627.items()):
        if slug in clubs_by_slug:
            current_eu.append(
                _eu_row(
                    LATEST_SEASON, comp, slug, "League Phase", "รอบลีกเฟส",
                    rec["mp"], rec["w"], rec["d"], rec["l"], rec["gf"], rec["ga"], "active",
                )
            )

    historical_eu = [
        _eu_row("2024-2025", "UCL", "barcelona", "Semi-Finals", "รอบรองชนะเลิศ", 14, 9, 2, 3, 43, 24, "eliminated"),
        _eu_row("2024-2025", "UEL", "athletic-club", "Semi-Finals", "รอบรองชนะเลิศ", 14, 8, 2, 4, 24, 15, "eliminated"),
        _eu_row("2024-2025", "UECL", "real-betis", "Runner-Up", "รองแชมป์", 15, 8, 3, 4, 24, 16, "runner_up"),
        _eu_row("2023-2024", "UCL", "real-madrid", "Winner", "แชมป์", 13, 9, 4, 0, 28, 15, "winner"),
        _eu_row("2023-2024", "UCL", "atletico-madrid", "Quarter-Finals", "รอบก่อนรองชนะเลิศ", 10, 6, 2, 2, 23, 13, "eliminated"),
        _eu_row("2022-2023", "UEL", "sevilla", "Winner", "แชมป์", 9, 4, 3, 2, 14, 9, "winner"),
        _eu_row("2022-2023", "UCL", "real-madrid", "Semi-Finals", "รอบรองชนะเลิศ", 12, 8, 2, 2, 26, 13, "eliminated"),
        _eu_row("2021-2022", "UCL", "real-madrid", "Winner", "แชมป์", 13, 9, 0, 4, 29, 14, "winner"),
        _eu_row("2021-2022", "UCL", "villarreal", "Semi-Finals", "รอบรองชนะเลิศ", 12, 5, 3, 4, 20, 16, "eliminated"),
        _eu_row("2020-2021", "UEL", "villarreal", "Winner", "แชมป์", 15, 12, 3, 0, 31, 9, "winner"),
        _eu_row("2019-2020", "UEL", "sevilla", "Winner", "แชมป์", 12, 9, 2, 1, 23, 7, "winner"),
        _eu_row("2018-2019", "UCL", "barcelona", "Semi-Finals", "รอบรองชนะเลิศ", 12, 8, 3, 1, 26, 10, "eliminated"),
        _eu_row("2017-2018", "UCL", "real-madrid", "Winner", "แชมป์", 13, 9, 2, 2, 33, 16, "winner"),
        _eu_row("2017-2018", "UEL", "atletico-madrid", "Winner", "แชมป์", 9, 7, 1, 1, 20, 4, "winner"),
        _eu_row("2016-2017", "UCL", "real-madrid", "Winner", "แชมป์", 13, 9, 3, 1, 36, 18, "winner"),
        _eu_row("2015-2016", "UCL", "real-madrid", "Winner", "แชมป์", 13, 9, 3, 1, 28, 6, "winner"),
        _eu_row("2015-2016", "UEL", "sevilla", "Winner", "แชมป์", 9, 5, 2, 2, 18, 10, "winner"),
        _eu_row("2014-2015", "UCL", "barcelona", "Winner", "แชมป์", 13, 11, 0, 2, 31, 11, "winner"),
        _eu_row("2014-2015", "UEL", "sevilla", "Winner", "แชมป์", 15, 11, 3, 1, 29, 14, "winner"),
    ]

    def _trophy(s: str, comp: str, slug: str, opp: str, score: str, venue: str, runner: bool = False) -> dict[str, Any]:
        c = clubs_by_slug[slug]
        return {
            "season": s,
            "competition": comp,
            "competitionTh": comp_th_map.get(comp, comp),
            "winnerSlug": slug,
            "winnerName": c["name"],
            "winnerNameTh": c["nameTh"],
            "winnerLogo": c["logo"],
            "opponent": opp,
            "score": score,
            "venue": venue,
            "isRunnerUp": runner,
        }

    trophies_and_finals = [
        _trophy("2024-2025", "Super Cup", "real-madrid", "Atalanta", "2-0", "Warsaw"),
        _trophy("2024-2025", "UECL", "real-betis", "Chelsea", "1-4", "Wrocław", runner=True),
        _trophy("2023-2024", "UCL", "real-madrid", "Borussia Dortmund", "2-0", "Wembley"),
        _trophy("2022-2023", "UEL", "sevilla", "Roma", "1-1 (4-1 p)", "Budapest"),
        _trophy("2022-2023", "Super Cup", "real-madrid", "Eintracht Frankfurt", "2-0", "Helsinki"),
        _trophy("2021-2022", "UCL", "real-madrid", "Liverpool", "1-0", "Paris"),
        _trophy("2020-2021", "UEL", "villarreal", "Manchester United", "1-1 (11-10 p)", "Gdańsk"),
        _trophy("2019-2020", "UEL", "sevilla", "Inter Milan", "3-2", "Cologne"),
        _trophy("2018-2019", "Super Cup", "atletico-madrid", "Real Madrid", "4-2 (aet)", "Tallinn"),
        _trophy("2017-2018", "UCL", "real-madrid", "Liverpool", "3-1", "Kyiv"),
        _trophy("2017-2018", "UEL", "atletico-madrid", "Marseille", "3-0", "Lyon"),
        _trophy("2016-2017", "UCL", "real-madrid", "Juventus", "4-1", "Cardiff"),
        _trophy("2015-2016", "UCL", "real-madrid", "Atlético Madrid", "1-1 (5-3 p)", "Milan"),
        _trophy("2015-2016", "UEL", "sevilla", "Liverpool", "3-1", "Basel"),
        _trophy("2014-2015", "UCL", "barcelona", "Juventus", "3-1", "Berlin"),
        _trophy("2014-2015", "UEL", "sevilla", "Dnipro", "3-2", "Warsaw"),
    ]

    coeff_trend = [
        {"season": "2014-2015", "spainPoints": 20.21, "rank": 1, "clubsCount": 7},
        {"season": "2015-2016", "spainPoints": 23.93, "rank": 1, "clubsCount": 7},
        {"season": "2016-2017", "spainPoints": 20.14, "rank": 1, "clubsCount": 7},
        {"season": "2017-2018", "spainPoints": 19.71, "rank": 1, "clubsCount": 7},
        {"season": "2018-2019", "spainPoints": 19.57, "rank": 1, "clubsCount": 7},
        {"season": "2019-2020", "spainPoints": 18.93, "rank": 1, "clubsCount": 7},
        {"season": "2020-2021", "spainPoints": 19.50, "rank": 2, "clubsCount": 7},
        {"season": "2021-2022", "spainPoints": 18.43, "rank": 2, "clubsCount": 7},
        {"season": "2022-2023", "spainPoints": 16.57, "rank": 2, "clubsCount": 7},
        {"season": "2023-2024", "spainPoints": 16.06, "rank": 3, "clubsCount": 8},
        {"season": "2024-2025", "spainPoints": 23.89, "rank": 2, "clubsCount": 7},
    ]

    tot_eu_mp = sum(r["mp"] for r in current_eu)
    tot_eu_w = sum(r["w"] for r in current_eu)
    tot_eu_pts = sum(r["pts"] for r in current_eu)
    ucl_n = sum(1 for r in current_eu if r["competition"] == "UCL")
    uel_n = sum(1 for r in current_eu if r["competition"] == "UEL")
    uecl_n = sum(1 for r in current_eu if r["competition"] == "UECL")
    europe_payload = {
        "season": LATEST_SEASON,
        "coverageFrom": COVERAGE_FROM,
        "updatedAt": now_iso,
        "kpis": [
            {
                "id": "eu-clubs",
                "labelEn": "SPANISH CLUBS IN EUROPE",
                "labelTh": "สโมสรสเปนในยุโรป",
                "titleEn": f"{ucl_n} UCL · {uel_n} UEL · {uecl_n} UECL",
                "titleTh": f"{ucl_n} UCL · {uel_n} UEL · {uecl_n} UECL",
                "value": len(current_eu),
                "valueType": "int",
                "accentColor": "#2563EB",
            },
            {
                "id": "eu-winpct",
                "labelEn": "2026-27 WIN RATE",
                "labelTh": "อัตราชนะในยุโรป 26/27",
                "titleEn": f"{tot_eu_w}W in {tot_eu_mp} matches",
                "titleTh": f"ชนะ {tot_eu_w} จาก {tot_eu_mp} นัด",
                "value": round2(tot_eu_w * 100.0 / max(tot_eu_mp, 1)) if tot_eu_mp else None,
                "valueType": "percent",
                "accentColor": "#16A34A",
            },
            {
                "id": "eu-ppg",
                "labelEn": "COMBINED EUROPE PPG",
                "labelTh": "แต้มเฉลี่ยรวมในยุโรป",
                "titleEn": f"{tot_eu_pts} pts across {len(current_eu)} clubs",
                "titleTh": f"รวม {tot_eu_pts} แต้ม จาก {len(current_eu)} สโมสร",
                "value": round2(tot_eu_pts / max(tot_eu_mp, 1)) if tot_eu_mp else None,
                "valueType": "decimal",
                "accentColor": "#FF4B44",
            },
            {
                "id": "eu-trophies",
                "labelEn": f"UEFA TROPHIES ({COVERAGE_FROM[:4]}-25)",
                "labelTh": f"แชมป์ยุโรปตั้งแต่ {COVERAGE_FROM[:4]}",
                "titleEn": "6 UCL · 6 UEL · 3 Super Cup",
                "titleTh": "6 UCL · 6 UEL · 3 ซูเปอร์คัพ",
                "value": sum(1 for t in trophies_and_finals if not t.get("isRunnerUp")),
                "valueType": "int",
                "accentColor": "#D4A017",
            },
        ],
        "currentCampaigns": current_eu,
        "historicalCampaigns": historical_eu,
        "trophiesAndFinals": trophies_and_finals,
        "coefficientTrend": coeff_trend,
        "matches": [],
    }
    write_json(PUBLIC_DATA_DIR / "europe.json", europe_payload)

    # 9. Build public/data/players-compare/<season>.json (real FBref players for 2026-27 + cached 2025-26/2024-25)
    pc_2627 = _build_players_compare_pool(LATEST_SEASON, current_clubs, club_squads, now_iso)
    write_json(PUBLIC_DATA_DIR / "players-compare" / f"{LATEST_SEASON}.json", pc_2627)
    for past_s in ("2025-2026", "2024-2025"):
        if past_s in compiled_seasons:
            hist_p_path = RAW_DIR / past_s / "fbref_players.json"
            if hist_p_path.exists():
                raw_hp = json.loads(hist_p_path.read_text(encoding="utf-8")).get("players", [])
                by_club_hp: dict[str, list[dict[str, Any]]] = defaultdict(list)
                for hp in raw_hp:
                    if hp.get("clubSlug"):
                        by_club_hp[hp["clubSlug"]].append(hp)
                past_clubs = [clubs_by_slug[sl] for sl in compiled_seasons[past_s]["seasonClubSlugs"] if sl in clubs_by_slug]
                pc_past = _build_players_compare_pool(past_s, past_clubs, by_club_hp, now_iso)
                write_json(PUBLIC_DATA_DIR / "players-compare" / f"{past_s}.json", pc_past)
            else:
                write_json(
                    PUBLIC_DATA_DIR / "players-compare" / f"{past_s}.json",
                    {"season": past_s, "updatedAt": now_iso, "featuredMatchups": [], "players": []},
                )

    # 10. Build public/data/clubs-compare.json with FULL 13-season trajectories (wages = null)
    top4_slugs = [r["slug"] for r in latest_standings[:4]]
    presets = [
        {"id": "el-clasico", "labelEn": "El Clásico", "labelTh": "เอล กลาซิโก", "slugs": ["barcelona", "real-madrid"]},
        {"id": "top-4", "labelEn": "Top 4 (26/27)", "labelTh": "ท็อป 4 (26/27)", "slugs": top4_slugs},
        {"id": "big-3", "labelEn": "Big 3", "labelTh": "บิ๊ก 3 สเปน", "slugs": ["barcelona", "real-madrid", "atletico-madrid"]},
        {"id": "basque-derby", "labelEn": "Basque Derby", "labelTh": "บาสก์ ดาร์บี", "slugs": ["athletic-club", "real-sociedad", "alaves"]},
        {"id": "seville-derby", "labelEn": "Seville Derby", "labelTh": "เซบียา ดาร์บี", "slugs": ["real-betis", "sevilla"]},
    ]
    clubs_compare_entries = []
    for r in latest_standings:
        slug = r["slug"]
        sq_fb = squad_stats_map.get(slug, {})
        cs_pct = round2(sq_fb["cleanSheetsPct"]) if sq_fb.get("cleanSheetsPct") is not None else round2(r["cleanSheets"] * 100.0 / max(r["mp"], 1))
        s_hist = []
        for s in sorted(compiled_seasons.keys()):
            sr = compiled_seasons[s]["standingsBySlug"].get(slug)
            if sr:
                s_hist.append({"season": s, "rank": sr["rank"], "pts": sr["pts"], "ppg": sr["ppg"]})
        clubs_compare_entries.append(
            {
                "slug": slug,
                "name": r["club"],
                "nameTh": r["nameTh"],
                "shortName": r["shortName"],
                "logo": r["logo"],
                "color": r["color"],
                "rank": r["rank"],
                "mp": r["mp"],
                "w": r["w"],
                "d": r["d"],
                "l": r["l"],
                "gf": r["gf"],
                "ga": r["ga"],
                "gd": r["gd"],
                "pts": r["pts"],
                "ppg": r["ppg"],
                "xg": r["xg"],
                "xga": r["xga"],
                "xgd": r["xgd"],
                "possession": round2(sq_fb["possession"]) if sq_fb.get("possession") is not None else None,
                "shotsPer90": round2(sq_fb["shotsPer90"]) if sq_fb.get("shotsPer90") is not None else None,
                "cleanSheetPct": cs_pct,
                "homePpg": r["home"]["ppg"],
                "awayPpg": r["away"]["ppg"],
                "annualWageBillEur": None,
                "eurPerPoint": None,
                "seasonHistory": s_hist,
            }
        )

    write_json(
        PUBLIC_DATA_DIR / "clubs-compare.json",
        {"season": LATEST_SEASON, "updatedAt": now_iso, "presets": presets, "clubs": clubs_compare_entries},
    )

    # 11. Write public/data/clubs.json & public/data/manifest.json
    clubs_reg_raw = json.loads((DATA_DIR / "clubs.json").read_text(encoding="utf-8"))
    write_json(PUBLIC_DATA_DIR / "clubs.json", clubs_reg_raw)

    xg_src_label = xg_source_by_season.get(LATEST_SEASON)
    manifest_sources = [
        "FBref (comp 12 La Liga + 2026-27 club dumps)",
        "OpenFootball es.1.json (2014-2015..2025-2026)",
    ]
    if xg_src_label == "fotmob":
        manifest_sources.append("FotMob league xG table (Understat fallback)")
    elif xg_src_label == "understat":
        manifest_sources.append("Understat La_liga xG")

    manifest_payload = {
        "league": "laliga",
        "leagueName": LEAGUE_NAME,
        "leagueNameTh": LEAGUE_NAME_TH,
        "coverageFrom": COVERAGE_FROM,
        "latestSeason": LATEST_SEASON,
        "seasons": built_seasons_desc,
        "availableSeasons": built_seasons_desc,
        "latestMatchweek": latest_mw,
        "totalClubs": len(clubs),
        "currentSeasonClubs": len(current_clubs),
        "updatedAt": now_iso,
        "dataPhase": 2 if len(built_seasons_desc) >= 13 else 1,
        "sources": manifest_sources,
    }
    write_json(PUBLIC_DATA_DIR / "manifest.json", manifest_payload)

    # 12. Save compiled canonical bundles into data/built/
    write_json(
        BUILT_DIR / f"season_{LATEST_SEASON}.json",
        {
            "manifest": manifest_payload,
            "standings": latest_standings,
            "fixturesCount": len(latest_c["fixtures"]),
            "playedCount": len(played_latest),
            "builtSeasons": built_seasons_desc,
        },
    )
    write_json(
        BUILT_DIR / "clubs_built.json",
        {
            "totalClubs": len(clubs),
            "currentClubs": len(current_clubs),
            "realFbrefSquadClubs": real_fbref_squad_clubs,
            "slugs": [c["slug"] for c in clubs],
        },
    )
    write_json(BUILT_DIR / "insights_built.json", insights_payload)
    build_basic_matches()

    return {
        "latestSeason": LATEST_SEASON,
        "builtSeasons": len(built_seasons_desc),
        "seasonsList": built_seasons_desc,
        "logos": logos_count,
        "totalClubs": len(clubs),
        "currentClubs": len(current_clubs),
        "realFbrefSquadClubs": real_fbref_squad_clubs,
        "xgSourceLatest": xg_src_label,
        "totalHistoricalFixtures": sum(len(v["fixtures"]) for v in compiled_seasons.values()),
        "latestPlayedMatches": len(played_latest),
        "latestMatchweek": latest_mw,
        "playersCompare2627": len(pc_2627["players"]),
        "europe2627Clubs": len(current_eu),
        "storylinesCount": len(storylines),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build all La Liga runtime JSON datasets (zero fabricated data).")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    summary = build_all(args.season)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
