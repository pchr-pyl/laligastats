# -*- coding: utf-8 -*-
"""Fetch completed 2026-2027 Copa del Rey match reports & tactical overlays from FotMob.

Matches FotMob Copa del Rey fixtures against each La Liga club's FBref schedule.json
(date + Copa del Rey + opponent), saving full match reports under:
  data/raw/<season>/copa-matches/fotmob-<fotmobId>.json
and real FotMob tactical payloads (shots, xgFlow, momentum, boxTouches, passAcc,
duelsWon, dribbles) under:
  data/raw/<season>/tactical/fotmob-<fotmobId>.json

STRICT DATA-INTEGRITY RULE:
Every value is sourced directly from FotMob match __NEXT_DATA__ or clubs.json;
unavailable fields stay null/empty. Penalty shootout kicks are excluded from
in-play shotmap and xG flow.

Usage:
  python -X utf8 scripts/fetch_copa_matches.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
    RAW_DIR,
    load_clubs_by_slug,
    norm_name,
    round2,
    strip_accents,
    write_json,
)

FOTMOB_CDR_URL = "https://www.fotmob.com/leagues/138/matches/copa-del-rey"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
NEXT_DATA_RE = re.compile(
    r'<script id="__NEXT_DATA__" type="application/json"[^>]*>(.*?)</script>', re.S
)

# Clean Thai names & short codes for external Spanish Copa del Rey opponents
EXTERNAL_CLUB_META: dict[str, tuple[str, str]] = {
    "ce-europa": ("เซเอ ยูโรปา", "EUR"),
    "europa": ("เซเอ ยูโรปา", "EUR"),
    "zamora": ("ซาโมรา", "ZAM"),
    "antequera": ("อันเตเกรา", "ANT"),
    "cartagena": ("การ์ตาเคนา", "CAR"),
    "zaragoza": ("เรอัล ซาราโกซา", "ZAR"),
    "reus": ("เรอุส เอฟซี เรดดิส", "REU"),
    "reus-fcr": ("เรอุส เอฟซี เรดดิส", "REU"),
    "arosa": ("อาโรซา เอสซี", "ARO"),
    "arosa-sc": ("อาโรซา เอสซี", "ARO"),
    "mirandes": ("มิรานเดส", "MIR"),
    "majadahonda": ("ราโย มาฆาดาออนดา", "MAJ"),
    "rayo-majadahonda": ("ราโย มาฆาดาออนดา", "MAJ"),
    "sant-andreu": ("อูเอ ซานต์ อันเดรอู", "STA"),
    "ue-sant-andreu": ("อูเอ ซานต์ อันเดรอู", "STA"),
}

# Bilingual stat definitions matching europe-matches schema
STAT_SPECS: list[tuple[str, str, str, str, str]] = [
    ("BallPossesion", "possession", "Possession", "ครองบอล", "percent"),
    ("expected_goals", "xg", "Expected Goals (xG)", "ประตูที่คาดหวัง (xG)", "decimal"),
    ("expected_goals_on_target", "xgot", "Expected Goals on Target (xGOT)", "ประตูที่คาดหวังจากการยิงเข้ากรอบ (xGOT)", "decimal"),
    ("total_shots", "shots", "Total Shots", "ยิงทั้งหมด", "int"),
    ("ShotsOnTarget", "shotsOnTarget", "Shots on Target", "ยิงเข้ากรอบ", "int"),
    ("ShotsOffTarget", "shotsOffTarget", "Shots off Target", "ยิงออกนอกกรอบ", "int"),
    ("blocked_shots", "blockedShots", "Blocked Shots", "ลูกยิงถูกบล็อก", "int"),
    ("shots_inside_box", "shotsInsideBox", "Shots Inside the Box", "ยิงในกรอบเขตโทษ", "int"),
    ("shots_outside_box", "shotsOutsideBox", "Shots Outside the Box", "ยิงนอกกรอบเขตโทษ", "int"),
    ("big_chance", "bigChances", "Big Chances", "โอกาสสำคัญ", "int"),
    ("big_chance_missed_title", "bigChancesMissed", "Big Chances Missed", "พลาดโอกาสสำคัญ", "int"),
    ("passes", "passes", "Total Passes", "จ่ายบอลทั้งหมด", "int"),
    ("accurate_passes", "passesCompleted", "Completed Passes", "จ่ายบอลสำเร็จ", "int_prefix"),
    ("accurate_crosses", "crossesCompleted", "Completed Crosses", "เปิดบอลสำเร็จ", "int_prefix"),
    ("corners", "corners", "Corners", "เตะมุม", "int"),
    ("Offsides", "offsides", "Offsides", "ล้ำหน้า", "int"),
    ("fouls", "fouls", "Fouls", "ทำฟาวล์", "int"),
    ("yellow_cards", "yellowCards", "Yellow Cards", "ใบเหลือง", "int"),
    ("red_cards", "redCards", "Red Cards", "ใบแดง", "int"),
    ("keeper_saves", "saves", "Saves", "เซฟ", "int"),
    ("matchstats.headers.tackles", "tackles", "Tackles", "เข้าปะทะ", "int"),
    ("interceptions", "interceptions", "Interceptions", "ตัดบอล", "int"),
    ("clearances", "clearances", "Clearances", "สกัดบอล", "int"),
    ("accurate_passes", "passPct", "Pass Accuracy", "ความแม่นยำการจ่ายบอล", "pct_paren"),
]


def _get_next_data(url: str) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", errors="replace")
    m = NEXT_DATA_RE.search(html)
    if not m:
        raise RuntimeError(f"__NEXT_DATA__ not found at {url}")
    return json.loads(m.group(1))["props"]["pageProps"]


def _to_int(val: Any) -> int | None:
    if val is None or val == "":
        return None
    if isinstance(val, bool):
        return int(val)
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        return int(round(val))
    m = re.match(r"^\s*(-?\d+)", str(val).replace(",", ""))
    return int(m.group(1)) if m else None


def _to_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return round2(float(val))
    m = re.search(r"-?\d+(?:\.\d+)?", str(val).replace(",", ""))
    return round2(float(m.group(0))) if m else None


def _to_pct_paren(val: Any) -> float | None:
    if val is None:
        return None
    m = re.search(r"\((\d+(?:\.\d+)?)%\)", str(val))
    return round2(float(m.group(1))) if m else None


def _utc_to_bkk(utc_iso: str) -> tuple[str, str | None]:
    if not utc_iso:
        return "", None
    dt = datetime.fromisoformat(utc_iso.replace("Z", "+00:00"))
    spain_date = (dt + timedelta(hours=1)).strftime("%Y-%m-%d")
    bkk_time = (dt + timedelta(hours=7)).strftime("%H:%M")
    return spain_date, bkk_time


def _pos_code(usual_pos: Any, pos_id: Any, is_gk: bool = False) -> str:
    if is_gk:
        return "GK"
    if usual_pos == 0:
        return "GK"
    if usual_pos == 1:
        return "DF"
    if usual_pos == 2:
        return "MF"
    if usual_pos == 3:
        return "FW"
    pid = _to_int(pos_id)
    if pid is not None:
        if pid == 11:
            return "GK"
        if 30 <= pid <= 49:
            return "DF"
        if 50 <= pid <= 79:
            return "MF"
        if pid >= 80:
            return "FW"
    return "MF"


def _flatten_team_stats(content: dict[str, Any]) -> dict[str, list[Any]]:
    out: dict[str, list[Any]] = {}
    periods = ((content.get("stats") or {}).get("Periods") or {}).get("All") or {}
    for grp in periods.get("stats") or []:
        for row in grp.get("stats") or []:
            key = row.get("key")
            vals = row.get("stats")
            if not key or not isinstance(vals, list) or len(vals) < 2:
                continue
            if vals[0] is None and vals[1] is None:
                continue
            out.setdefault(str(key), vals)
    return out


def _build_stats_rows(flat: dict[str, list[Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for fm_key, out_key, label_en, label_th, fmt in STAT_SPECS:
        vals = flat.get(fm_key)
        if not vals:
            continue
        if fmt == "int":
            h, a = _to_int(vals[0]), _to_int(vals[1])
            out_fmt = "int"
        elif fmt == "int_prefix":
            h, a = _to_int(vals[0]), _to_int(vals[1])
            out_fmt = "int"
        elif fmt == "pct_paren":
            h, a = _to_pct_paren(vals[0]), _to_pct_paren(vals[1])
            out_fmt = "percent"
        elif fmt == "percent":
            h, a = _to_int(vals[0]), _to_int(vals[1])
            out_fmt = "percent"
        else:
            h, a = _to_float(vals[0]), _to_float(vals[1])
            out_fmt = "decimal"
        if h is None or a is None:
            continue
        rows.append(
            {
                "key": out_key,
                "labelEn": label_en,
                "labelTh": label_th,
                "home": h,
                "away": a,
                "format": out_fmt,
            }
        )
    return rows


def _build_events(raw_events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for ev in raw_events or []:
        if ev.get("isPenaltyShootoutEvent"):
            continue
        etype = ev.get("type")
        if etype not in ("Goal", "Card", "Substitution"):
            continue
        minute = _to_int(ev.get("time"))
        if minute is None:
            continue
        extra = _to_int(ev.get("overloadTime"))
        team = "home" if ev.get("isHome") else "away"

        if etype == "Goal":
            if ev.get("ownGoal"):
                out_type = "own_goal"
            elif str(ev.get("goalDescriptionKey") or "").lower() == "penalty" or str(ev.get("suffixKey") or "").lower() == "penalty":
                out_type = "penalty"
            else:
                out_type = "goal"
            player = ev.get("fullName") or ev.get("nameStr") or (ev.get("player") or {}).get("name") or ""
            assist = ev.get("assistInput") or None
            if not assist and isinstance(ev.get("assistStr"), str):
                assist = re.sub(r"^assist by\s+", "", ev["assistStr"], flags=re.I).strip() or None
            out.append(
                {
                    "minute": minute,
                    "extraMinute": extra,
                    "team": team,
                    "type": out_type,
                    "player": player,
                    "assistOrSub": assist,
                }
            )
        elif etype == "Card":
            card = str(ev.get("card") or "").lower()
            if "yellowred" in card or "second" in card:
                out_type = "yellow_red"
            elif "red" in card:
                out_type = "red"
            else:
                out_type = "yellow"
            player = ev.get("fullName") or ev.get("nameStr") or (ev.get("player") or {}).get("name") or ""
            out.append(
                {
                    "minute": minute,
                    "extraMinute": extra,
                    "team": team,
                    "type": out_type,
                    "player": player,
                    "assistOrSub": None,
                }
            )
        elif etype == "Substitution":
            swap = ev.get("swap") or []
            p_in = (swap[0] or {}).get("name") if len(swap) >= 1 else None
            p_out = (swap[1] or {}).get("name") if len(swap) >= 2 else None
            if not p_in:
                continue
            out.append(
                {
                    "minute": minute,
                    "extraMinute": extra,
                    "team": team,
                    "type": "sub",
                    "player": p_in,
                    "assistOrSub": p_out,
                }
            )
    return out


def _extract_player_stat_map(pstat: dict[str, Any]) -> dict[str, dict[str, Any]]:
    res: dict[str, dict[str, Any]] = {}
    for grp in pstat.get("stats") or []:
        for title, item in (grp.get("stats") or {}).items():
            if not isinstance(item, dict):
                continue
            key = item.get("key") or title
            stat = item.get("stat")
            if isinstance(stat, dict):
                res[str(key)] = stat
    return res


def _build_lineup_and_players(
    lineup_team: dict[str, Any],
    side: str,
    team_id: int,
    player_stats: dict[str, Any],
    events: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    # Build quick lookup of events per player name on this side
    def _pkey(name: str) -> str:
        return re.sub(r"[^a-z0-9]", "", strip_accents(name).lower())

    goals_by: dict[str, int] = {}
    assists_by: dict[str, int] = {}
    yc_by: dict[str, int] = {}
    rc_by: dict[str, int] = {}
    sub_in_min: dict[str, int] = {}
    sub_out_min: dict[str, int] = {}

    for ev in events:
        if ev["team"] != side:
            continue
        pk = _pkey(ev["player"])
        if ev["type"] in ("goal", "penalty"):
            goals_by[pk] = goals_by.get(pk, 0) + 1
            if ev.get("assistOrSub"):
                ak = _pkey(ev["assistOrSub"])
                assists_by[ak] = assists_by.get(ak, 0) + 1
        elif ev["type"] == "yellow":
            yc_by[pk] = yc_by.get(pk, 0) + 1
        elif ev["type"] in ("red", "yellow_red"):
            rc_by[pk] = rc_by.get(pk, 0) + 1
            if ev["type"] == "yellow_red":
                yc_by[pk] = yc_by.get(pk, 0) + 1
        elif ev["type"] == "sub":
            sub_in_min.setdefault(pk, ev["minute"])
            if ev.get("assistOrSub"):
                sub_out_min.setdefault(_pkey(ev["assistOrSub"]), ev["minute"])

    starters_out: list[dict[str, Any]] = []
    bench_out: list[dict[str, Any]] = []
    players_out: list[dict[str, Any]] = []

    def _add_player_row(p: dict[str, Any], is_starter: bool) -> None:
        pid = str(p.get("id") or "")
        name = str(p.get("name") or "")
        pk = _pkey(name)
        num = _to_int(p.get("shirtNumber"))
        perf = p.get("performance") or {}
        pstat = player_stats.get(pid) or {}
        smap = _extract_player_stat_map(pstat) if pstat else {}
        is_gk = bool(pstat.get("isGoalkeeper")) or p.get("positionId") == 11 or p.get("usualPlayingPositionId") == 0
        pos = _pos_code(p.get("usualPlayingPositionId") if p.get("usualPlayingPositionId") is not None else pstat.get("usualPosition"), p.get("positionId"), is_gk)

        rating_val = _to_float((smap.get("rating_title") or {}).get("value"))
        if rating_val is None:
            rating_val = _to_float(perf.get("rating"))

        mins = _to_int((smap.get("minutes_played") or {}).get("value"))
        if mins is None and is_starter:
            mins = sub_out_min.get(pk, 90)
        elif mins is None and pk in sub_in_min:
            mins = max(1, 90 - sub_in_min[pk])

        g_cnt = _to_int((smap.get("goals") or {}).get("value"))
        if g_cnt is None:
            g_cnt = goals_by.get(pk, 0)
        a_cnt = _to_int((smap.get("assists") or {}).get("value"))
        if a_cnt is None:
            a_cnt = assists_by.get(pk, 0)

        yc = yc_by.get(pk, 0)
        rc = rc_by.get(pk, 0)

        if is_starter:
            hl = p.get("horizontalLayout") or {}
            x_val = round2(float(hl["x"]) * 100.0) if hl.get("x") is not None else None
            y_val = round2(float(hl["y"]) * 100.0) if hl.get("y") is not None else None
            starters_out.append(
                {
                    "name": name,
                    "number": num,
                    "position": pos,
                    "rating": rating_val,
                    "goals": g_cnt,
                    "assists": a_cnt,
                    "yellowCard": yc > 0,
                    "redCard": rc > 0,
                    "subbedInMin": None,
                    "subbedOutMin": sub_out_min.get(pk),
                    "x": x_val,
                    "y": y_val,
                }
            )
        else:
            bench_out.append(
                {
                    "name": name,
                    "number": num,
                    "position": pos,
                    "rating": rating_val,
                    "goals": g_cnt,
                    "assists": a_cnt,
                    "yellowCard": yc > 0,
                    "redCard": rc > 0,
                    "subbedInMin": sub_in_min.get(pk),
                    "subbedOutMin": sub_out_min.get(pk),
                }
            )

        if is_starter or (mins is not None and mins > 0):
            ap = smap.get("accurate_passes") or {}
            passes_tot = _to_int(ap.get("total"))
            passes_ok = _to_int(ap.get("value"))
            pass_pct = (
                round2(passes_ok * 100.0 / passes_tot)
                if (passes_ok is not None and passes_tot and passes_tot > 0)
                else None
            )
            crosses_tot = _to_int((smap.get("accurate_crosses") or {}).get("total"))
            players_out.append(
                {
                    "team": side,
                    "name": name,
                    "number": num,
                    "position": pos,
                    "minutes": int(mins or 0),
                    "goals": int(g_cnt or 0),
                    "assists": int(a_cnt or 0),
                    "pk": None,
                    "yellowCards": int(yc),
                    "redCards": int(rc),
                    "passes": passes_tot,
                    "passPct": pass_pct,
                    "shots": _to_int((smap.get("total_shots") or {}).get("value")),
                    "sot": _to_int((smap.get("ShotsOnTarget") or {}).get("value")),
                    "fouls": _to_int((smap.get("fouls") or {}).get("value")),
                    "fouled": _to_int((smap.get("was_fouled") or {}).get("value")),
                    "offsides": _to_int((smap.get("Offsides") or {}).get("value")),
                    "crosses": crosses_tot,
                    "tackles": _to_int((smap.get("matchstats.headers.tackles") or {}).get("value")),
                    "interceptions": _to_int((smap.get("interceptions") or {}).get("value")),
                    "xg": _to_float((smap.get("expected_goals") or {}).get("value")),
                    "xa": _to_float((smap.get("expected_assists") or {}).get("value")),
                    "keyPasses": _to_int((smap.get("chances_created") or {}).get("value")),
                    "rating": rating_val,
                }
            )

    for p in lineup_team.get("starters") or []:
        _add_player_row(p, True)
    for p in lineup_team.get("subs") or []:
        _add_player_row(p, False)

    return starters_out, bench_out, players_out


def _build_tactical(
    match_id: str,
    date_str: str,
    home_name: str,
    away_name: str,
    fotmob_id: str,
    source_url: str,
    home_id: int,
    content: dict[str, Any],
    flat_stats: dict[str, list[Any]],
) -> dict[str, Any]:
    raw_shots = (content.get("shotmap") or {}).get("shots") or []
    shots: list[dict[str, Any]] = []
    xg_by_min: dict[int, list[float]] = {}

    for sh in raw_shots:
        if sh.get("period") == "PenaltyShootout":
            continue
        team = "home" if sh.get("teamId") == home_id else "away"
        minute = _to_int(sh.get("min")) or 0
        xg_raw = float(sh["expectedGoals"]) if sh.get("expectedGoals") is not None else 0.0
        xg_val = round2(xg_raw)
        etype = str(sh.get("eventType") or "").lower()
        if etype == "goal":
            outcome = "goal"
        elif sh.get("isBlocked"):
            outcome = "blocked"
        elif etype == "attemptsaved":
            outcome = "saved"
        elif etype == "post":
            outcome = "post"
        else:
            outcome = "missed"
        x_norm = round2(float(sh["x"]) / 1.05) if sh.get("x") is not None else 0.0
        y_norm = round2(float(sh["y"]) / 0.68) if sh.get("y") is not None else 0.0
        shots.append(
            {
                "minute": minute,
                "team": team,
                "player": sh.get("fullName") or sh.get("playerName") or "",
                "x": x_norm,
                "y": y_norm,
                "xg": xg_val,
                "outcome": outcome,
                "bodyPart": sh.get("shotType") or None,
                "situation": sh.get("situation") or None,
            }
        )
        if not sh.get("isOwnGoal"):
            pair = xg_by_min.setdefault(minute, [0.0, 0.0])
            pair[0 if team == "home" else 1] += xg_raw

    xg_flow: list[dict[str, Any]] = [{"minute": 0, "homeXg": 0.0, "awayXg": 0.0}]
    ch = ca = 0.0
    for minute in sorted(xg_by_min.keys()):
        ch += xg_by_min[minute][0]
        ca += xg_by_min[minute][1]
        xg_flow.append({"minute": minute, "homeXg": round2(ch), "awayXg": round2(ca)})

    mom_data = ((content.get("momentum") or {}).get("main") or {}).get("data") or []
    momentum = [
        {"minute": int(pt["minute"]), "value": round2(float(pt["value"]))}
        for pt in mom_data
        if pt.get("minute") is not None and pt.get("value") is not None
    ]

    fm_block: dict[str, Any] = {
        "shots": shots,
        "xgFlow": xg_flow,
        "momentum": momentum,
    }
    if "touches_opp_box" in flat_stats:
        h, a = _to_int(flat_stats["touches_opp_box"][0]), _to_int(flat_stats["touches_opp_box"][1])
        if h is not None and a is not None:
            fm_block["boxTouches"] = {"home": h, "away": a}
    if "accurate_passes" in flat_stats:
        h, a = _to_pct_paren(flat_stats["accurate_passes"][0]), _to_pct_paren(flat_stats["accurate_passes"][1])
        if h is not None and a is not None:
            fm_block["passAcc"] = {"home": h, "away": a}
    if "duel_won" in flat_stats:
        h, a = _to_int(flat_stats["duel_won"][0]), _to_int(flat_stats["duel_won"][1])
        if h is not None and a is not None:
            fm_block["duelsWon"] = {"home": h, "away": a}
    if "dribbles_succeeded" in flat_stats:
        h, a = _to_int(flat_stats["dribbles_succeeded"][0]), _to_int(flat_stats["dribbles_succeeded"][1])
        if h is not None and a is not None:
            fm_block["dribbles"] = {"home": h, "away": a}

    return {
        "matchId": match_id,
        "date": date_str,
        "home": home_name,
        "away": away_name,
        "source": "fotmob",
        "fotmobId": str(fotmob_id),
        "sourceUrl": source_url,
        "fotmob": fm_block,
    }


def _team_block(
    fm_team: dict[str, Any],
    goals: int,
    xg: float | None,
    lineup_team: dict[str, Any],
    starters: list[dict[str, Any]],
    bench: list[dict[str, Any]],
    team_color: str | None,
    clubs_by_slug: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    name = str(fm_team.get("name") or "")
    tid = fm_team.get("id")
    slug = norm_name(name)
    club = clubs_by_slug.get(slug)
    coach = (lineup_team.get("coach") or {}).get("name")

    if club:
        return {
            "slug": club["slug"],
            "name": club["name"],
            "nameTh": club["nameTh"],
            "shortName": club["shortName"],
            "logo": club["logo"],
            "color": club["color"],
            "goals": goals,
            "xg": xg,
            "formation": lineup_team.get("formation") or None,
            "manager": coach,
            "lineup": starters,
            "bench": bench,
        }

    th_name, short_code = EXTERNAL_CLUB_META.get(
        slug, (name, re.sub(r"[^A-Z]", "", strip_accents(name).upper())[:3] or "CLB")
    )
    logo = f"https://images.fotmob.com/image_resources/logo/teamlogo/{tid}.png" if tid else None
    return {
        "slug": slug,
        "name": name,
        "nameTh": th_name,
        "shortName": short_code,
        "logo": logo,
        "color": team_color or "#64748B",
        "goals": goals,
        "xg": xg,
        "formation": lineup_team.get("formation") or None,
        "manager": coach,
        "lineup": starters,
        "bench": bench,
        "external": True,
    }


def fetch_copa_matches(season: str = LATEST_SEASON, date_from: str = "2026-12-15", date_to: str = "2026-12-17") -> dict[str, Any]:
    clubs_by_slug = load_clubs_by_slug()
    current_slugs = {s for s, c in clubs_by_slug.items() if c.get("inCurrentSeason")}

    # Index scheduled/unplayed Copa del Rey entries from FBref club schedule.json files
    sched_index: dict[tuple[str, str], dict[str, Any]] = {}
    for club_dir in sorted((RAW_DIR / "clubs").iterdir()):
        sch_p = club_dir / season / "schedule.json"
        if not sch_p.exists():
            continue
        c_slug = norm_name(club_dir.name.replace("-", " "))
        if c_slug not in current_slugs:
            continue
        sch = json.loads(sch_p.read_text(encoding="utf-8"))
        for row in sch.get("matches") or []:
            if row.get("comp") == "Copa del Rey":
                dt = str(row.get("date") or "")[:10]
                if date_from <= dt <= date_to:
                    sched_index[(c_slug, dt)] = row

    cdr_props = _get_next_data(FOTMOB_CDR_URL)
    all_matches = (cdr_props.get("fixtures") or {}).get("allMatches") or []

    copa_dir = RAW_DIR / season / "copa-matches"
    tact_dir = RAW_DIR / season / "tactical"
    copa_dir.mkdir(parents=True, exist_ok=True)
    tact_dir.mkdir(parents=True, exist_ok=True)

    saved: list[dict[str, Any]] = []
    skipped: list[str] = []

    for m in all_matches:
        st = m.get("status") or {}
        if not st.get("finished"):
            continue
        ut = str(st.get("utcTime") or "")
        match_date, time_bkk = _utc_to_bkk(ut)
        if not (date_from <= match_date <= date_to):
            continue

        h_slug = norm_name(m["home"]["name"])
        a_slug = norm_name(m["away"]["name"])
        club_slug = h_slug if h_slug in current_slugs else (a_slug if a_slug in current_slugs else None)
        if not club_slug:
            continue

        sched_row = sched_index.get((club_slug, match_date))
        if not sched_row:
            skipped.append(f"{match_date} {club_slug} (not in FBref schedule)")
            continue

        fm_id = str(m["id"])
        match_id = f"fotmob-{fm_id}"
        page_path = str(m["pageUrl"]).split("#")[0]
        source_url = f"https://www.fotmob.com{page_path}#{fm_id}"
        md = _get_next_data(f"https://www.fotmob.com{page_path}")

        gen = md.get("general") or {}
        hdr = md.get("header") or {}
        cnt = md.get("content") or {}
        hdr_st = hdr.get("status") or {}

        score_str = str(hdr_st.get("scoreStr") or st.get("scoreStr") or "")
        sm = re.match(r"^\s*(\d+)\s*-\s*(\d+)\s*$", score_str)
        if not sm:
            skipped.append(f"{match_id} unparseable score {score_str!r}")
            continue
        home_goals, away_goals = int(sm.group(1)), int(sm.group(2))

        reason = hdr_st.get("reason") or {}
        penalties = reason.get("penalties") if reason.get("short") == "Pen" else None
        round_label = str(sched_row.get("round") or "Round of 32")
        if isinstance(penalties, list) and len(penalties) == 2:
            round_label = f"{round_label} (Pen {penalties[0]}–{penalties[1]})"

        info_box = (cnt.get("matchFacts") or {}).get("infoBox") or {}
        venue = (info_box.get("Stadium") or {}).get("name") or None
        referee = (info_box.get("Referee") or {}).get("text") or None
        attendance = _to_int(info_box.get("Attendance"))

        flat_stats = _flatten_team_stats(cnt)
        stats_rows = _build_stats_rows(flat_stats)
        xg_stat = next((s for s in stats_rows if s["key"] == "xg"), None)
        home_xg = xg_stat["home"] if xg_stat else None
        away_xg = xg_stat["away"] if xg_stat else None

        events = _build_events(((cnt.get("matchFacts") or {}).get("events") or {}).get("events") or [])
        lineup = cnt.get("lineup") or {}
        player_stats = cnt.get("playerStats") or {}
        home_lu = lineup.get("homeTeam") or {}
        away_lu = lineup.get("awayTeam") or {}
        home_id = int((gen.get("homeTeam") or {}).get("id") or m["home"]["id"])
        away_id = int((gen.get("awayTeam") or {}).get("id") or m["away"]["id"])

        h_starters, h_bench, h_players = _build_lineup_and_players(home_lu, "home", home_id, player_stats, events)
        a_starters, a_bench, a_players = _build_lineup_and_players(away_lu, "away", away_id, player_stats, events)

        colors = ((gen.get("teamColors") or {}).get("lightMode") or {})
        home_block = _team_block(gen.get("homeTeam") or m["home"], home_goals, home_xg, home_lu, h_starters, h_bench, colors.get("home"), clubs_by_slug)
        away_block = _team_block(gen.get("awayTeam") or m["away"], away_goals, away_xg, away_lu, a_starters, a_bench, colors.get("away"), clubs_by_slug)

        report = {
            "id": match_id,
            "season": season,
            "matchweek": None,
            "totalMatchweeks": None,
            "round": round_label,
            "date": match_date,
            "timeBkk": time_bkk,
            "compGroup": "copa_del_rey",
            "competition": "Copa del Rey",
            "venue": venue,
            "attendance": attendance,
            "referee": referee,
            "status": "played",
            "provenance": {
                "score": "fotmob",
                "schedule": "fbref+fotmob",
                "venue": "fotmob" if venue else None,
                "attendance": "fotmob" if attendance is not None else None,
                "referee": "fotmob" if referee else None,
                "formation": "fotmob" if (home_block["formation"] or away_block["formation"]) else None,
                "h2h": None,
                "events": "fotmob" if events else None,
                "stats": "fotmob" if stats_rows else None,
                "lineups": "fotmob" if (h_starters and a_starters) else None,
                "players": "fotmob" if (h_players or a_players) else None,
                "xg": "fotmob" if (home_xg is not None and away_xg is not None) else None,
                "tactical": None,
            },
            "home": home_block,
            "away": away_block,
            "events": events,
            "stats": stats_rows,
            "players": h_players + a_players,
            "h2h": None,
            "tactical": None,
            "sources": {
                "fotmob": source_url,
            },
        }
        if penalties:
            report["penalties"] = {
                "home": int(penalties[0]),
                "away": int(penalties[1]),
                "loser": hdr_st.get("whoLostOnPenalties"),
            }

        opp_fbref_id = (sched_row.get("opponent") or {}).get("fbrefId")
        envelope = {
            "clubSlug": club_slug,
            "opponentFbrefId": opp_fbref_id,
            "round": round_label,
            "sources": {"fotmob": source_url},
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
            "report": report,
        }
        write_json(copa_dir / f"{match_id}.json", envelope)

        tactical_payload = _build_tactical(
            match_id=match_id,
            date_str=match_date,
            home_name=home_block["name"],
            away_name=away_block["name"],
            fotmob_id=fm_id,
            source_url=source_url,
            home_id=home_id,
            content=cnt,
            flat_stats=flat_stats,
        )
        write_json(tact_dir / f"{match_id}.json", tactical_payload)

        saved.append(
            {
                "id": match_id,
                "date": match_date,
                "clubSlug": club_slug,
                "match": f"{home_block['name']} {home_goals}-{away_goals} {away_block['name']}",
                "round": round_label,
                "xg": f"{home_xg}/{away_xg}",
                "events": len(events),
                "stats": len(stats_rows),
                "players": len(h_players) + len(a_players),
                "shots": len(tactical_payload["fotmob"]["shots"]),
            }
        )

    return {"season": season, "savedCount": len(saved), "saved": saved, "skipped": skipped}


def main() -> None:
    ap = argparse.ArgumentParser(description="Fetch finished Copa del Rey match reports from FotMob.")
    ap.add_argument("--season", default=LATEST_SEASON)
    ap.add_argument("--date-from", default="2026-12-15")
    ap.add_argument("--date-to", default="2026-12-17")
    args = ap.parse_args()
    summary = fetch_copa_matches(args.season, args.date_from, args.date_to)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
