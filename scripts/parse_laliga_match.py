# -*- coding: utf-8 -*-
"""Parse a LALIGA EA SPORTS match page (`__NEXT_DATA__` Opta payload) into the
same structured dict shape produced by `parse_fbref_match.py`.

Extracts ONLY real data present in the page payload: events, lineups, benches,
managers, formations, team stats, venue/attendance. Never fabricates metrics.

Usage:
  python -X utf8 scripts/parse_laliga_match.py data/raw/laliga_matches/2026-2027/10a8e8bc.json
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import round2

# Same bilingual labels/keys as the FBref team-stats block (parse_fbref_match.py).
STAT_LABELS: dict[str, tuple[str, str, str]] = {
    "possession": ("Possession", "ครองบอล", "percent"),
    "passPct": ("Pass Accuracy", "ความแม่นยำการจ่ายบอล", "percent"),
    "passesCompleted": ("Passes Completed", "จ่ายบอลสำเร็จ", "int"),
    "shots": ("Total Shots", "โอกาสยิงรวม", "int"),
    "sot": ("Shots on Target", "ยิงเข้ากรอบ", "int"),
    "saves": ("Goalkeeper Saves", "เซฟผู้รักษาประตู", "int"),
    "yellowCards": ("Yellow Cards", "ใบเหลือง", "int"),
    "redCards": ("Red Cards", "ใบแดง", "int"),
    "corners": ("Corners", "ลูกเตะมุม", "int"),
    "crosses": ("Crosses", "เปิดบอล", "int"),
    "interceptions": ("Interceptions", "ตัดบอล", "int"),
    "offsides": ("Offsides", "ล้ำหน้า", "int"),
    "tackles": ("Tackles", "เข้าสกัด", "int"),
    "touches": ("Touches", "สัมผัสบอล", "int"),
    "aerialsWon": ("Aerials Won", "ดวลลูกกลางอากาศชนะ", "int"),
    "clearances": ("Clearances", "เคลียร์บอล", "int"),
    "longBalls": ("Long Balls", "วางบอลยาว", "int"),
    "goalKicks": ("Goal Kicks", "เตะจากประตู", "int"),
}

# Opta stats key -> project stat key (values summed across both sides where needed)
OPTASTAT_MAP: dict[str, str] = {
    "possession_percentage": "possession",
    "accurate_pass": "passesCompleted",
    "total_pass": "_totalPass",
    "total_scoring_att": "shots",
    "ontarget_scoring_att": "sot",
    "saves": "saves",
    "total_yel_card": "yellowCards",
    "corner_taken": "corners",
    "total_cross": "crosses",
    "interception": "interceptions",
    "total_offside": "offsides",
    "total_tackle": "tackles",
    "touches": "touches",
    "aerial_won": "aerialsWon",
    "total_clearance": "clearances",
    "accurate_long_balls": "longBalls",
    "goal_kicks": "goalKicks",
}

EVENT_KIND_MAP = {
    "goal": "goal",
    "own": "own_goal",
    "own goal": "own_goal",
    "yellow": "yellow",
    "red": "red",
    "second yellow": "red",
    "secondyellow": "red",
}


def _clean(text: Any) -> str:
    return re.sub(r"\s+", " ", str(text or "").replace("\xa0", " ")).strip()


def _formation(raw: Any) -> str | None:
    s = _clean(raw)
    if not s:
        return None
    digits = re.sub(r"\D", "", s)
    if not digits:
        return None
    return "-".join(digits)


def _event_type(ev: dict[str, Any]) -> str | None:
    kind = ((ev.get("match_event_kind") or {}).get("name") or "").strip().lower()
    collection = ((ev.get("match_event_kind") or {}).get("collection") or "").strip().lower()
    if "substitution" in collection or "tactical" in kind:
        return "sub"
    if "penalty" in kind or "penalty" in collection:
        return "penalty"
    return EVENT_KIND_MAP.get(kind)


def parse_laliga_match(match: dict[str, Any], page_props: dict[str, Any]) -> dict[str, Any]:
    """Parse pageProps.match + pageProps.data into the parse_fbref_match_html shape."""
    home_id = ((match.get("home_team") or {}).get("id"))
    away_id = ((match.get("away_team") or {}).get("id"))
    data = page_props.get("data") or {}
    events_raw = page_props.get("events") or []
    lineups = data.get("lineups") or {}
    stats_raw = data.get("stats") or {}

    def _side(team_id: Any) -> str | None:
        if team_id == home_id:
            return "home"
        if team_id == away_id:
            return "away"
        return None

    # ---- events ----
    events: list[dict[str, Any]] = []
    sub_in: dict[tuple[str, str], int] = {}
    sub_out: dict[tuple[str, str], int] = {}
    goal_map: dict[tuple[str, str], dict[str, int]] = {}
    card_map: dict[tuple[str, str], dict[str, int]] = {}

    for ev in events_raw:
        if not isinstance(ev, dict):
            continue
        etype = _event_type(ev)
        if not etype:
            continue
        lu = ev.get("lineup") or {}
        side = _side((lu.get("team") or {}).get("id"))
        if not side:
            continue
        player = _clean(((lu.get("person") or {}).get("name")))
        if not player:
            continue
        minute = int(ev.get("time") or ev.get("minute") or 0)
        event_side = ("away" if side == "home" else "home") if etype == "own_goal" else side
        assist = None
        off_player = None
        if etype in ("goal", "penalty", "own_goal"):
            a = ev.get("assist") or {}
            assist = _clean(((a.get("person") or {}).get("name"))) or None
        elif etype == "sub":
            off = ev.get("lineup_off") or {}
            off_player = _clean(((off.get("person") or {}).get("name"))) or None
            key = (side, player.lower())
            sub_in[key] = minute
            if off_player:
                sub_out[(side, off_player.lower())] = minute

        events.append(
            {
                "minute": minute,
                "extraMinute": None,
                "team": event_side,
                "type": etype,
                "player": player,
                "assistOrSub": assist if etype != "sub" else off_player,
            }
        )

        pkey = (side, player.lower())
        if etype == "goal":
            gm = goal_map.setdefault(pkey, {"goals": 0, "assists": 0})
            gm["goals"] += 1
            if assist:
                akey = (side, assist.lower())
                goal_map.setdefault(akey, {"goals": 0, "assists": 0})["assists"] += 1
        elif etype in ("yellow", "red"):
            cm = card_map.setdefault(pkey, {"yellow": 0, "red": 0})
            cm["yellow" if etype == "yellow" else "red"] += 1

    events.sort(key=lambda e: e["minute"])

    # ---- lineups / bench ----
    def parse_side(side: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], str | None]:
        block = lineups.get(side) or {}
        manager = None
        mgrs = block.get("manager") or []
        if mgrs and isinstance(mgrs[0], dict):
            manager = _clean(((mgrs[0].get("person") or {}).get("name"))) or None
        starters: list[dict[str, Any]] = []
        bench: list[dict[str, Any]] = []
        for group, target in (("starts", starters), ("subs", bench)):
            for p in block.get(group) or []:
                if not isinstance(p, dict):
                    continue
                name = _clean(((p.get("person") or {}).get("name")))
                if not name:
                    continue
                key = (side, name.lower())
                gm = goal_map.get(key) or {}
                cm = card_map.get(key) or {}
                target.append(
                    {
                        "name": name,
                        "number": p.get("shirt_number"),
                        "position": None,  # filled by merge step from club squad data
                        "rating": None,
                        "goals": int(gm.get("goals") or 0),
                        "assists": int(gm.get("assists") or 0),
                        "yellowCard": int(cm.get("yellow") or 0) > 0,
                        "redCard": int(cm.get("red") or 0) > 0,
                        "subbedInMin": sub_in.get(key),
                        "subbedOutMin": sub_out.get(key),
                    }
                )
        return starters, bench, manager

    home_lineup, home_bench, home_manager = parse_side("home")
    away_lineup, away_bench, away_manager = parse_side("away")

    # ---- team stats ----
    def side_stats(side: str) -> dict[str, Any]:
        return stats_raw.get(side) or {}

    hs, as_ = side_stats("home"), side_stats("away")

    def stat_val(key: str, side_stats_obj: dict[str, Any]) -> int | float | None:
        raw = side_stats_obj.get(key)
        if raw is None:
            return None
        try:
            return int(raw)
        except (TypeError, ValueError):
            try:
                return round2(float(raw))
            except (TypeError, ValueError):
                return None

    stats: list[dict[str, Any]] = []
    seen: set[str] = set()

    def add(key: str, h_val: Any, a_val: Any, fmt: str) -> None:
        if key in seen or (h_val is None and a_val is None):
            return
        seen.add(key)
        if fmt == "int":
            hv = int(round(float(h_val))) if h_val is not None else None
            av = int(round(float(a_val))) if a_val is not None else None
        elif fmt == "percent":
            hv = round2(float(h_val)) if h_val is not None else None
            av = round2(float(a_val)) if a_val is not None else None
        else:
            hv = h_val
            av = a_val
        label_en, label_th, _ = STAT_LABELS[key]
        stats.append({"key": key, "labelEn": label_en, "labelTh": label_th, "home": hv, "away": av, "format": fmt})

    for opta_key, proj_key in OPTASTAT_MAP.items():
        if proj_key == "_totalPass":
            continue
        if proj_key == "passPct":
            continue
        h_v = stat_val(opta_key, hs)
        a_v = stat_val(opta_key, as_)
        if proj_key == "possession":
            add("possession", h_v, a_v, "percent")
        elif proj_key in ("passesCompleted", "shots", "sot", "saves", "yellowCards", "corners", "crosses", "interceptions", "offsides", "tackles", "touches", "aerialsWon", "clearances", "longBalls", "goalKicks"):
            add(proj_key, h_v, a_v, "int")

    # pass accuracy derived from real counts
    h_acc, h_tot = stat_val("accurate_pass", hs), stat_val("total_pass", hs)
    a_acc, a_tot = stat_val("accurate_pass", as_), stat_val("total_pass", as_)
    h_pct = round2(h_acc / h_tot * 100.0) if (h_acc is not None and h_tot) else None
    a_pct = round2(a_acc / a_tot * 100.0) if (a_acc is not None and a_tot) else None
    add("passPct", h_pct, a_pct, "percent")

    # red cards from events (Opta team stats expose no red-card counter)
    h_red = sum(1 for e in events if e["team"] == "home" and e["type"] == "red")
    a_red = sum(1 for e in events if e["team"] == "away" and e["type"] == "red")
    if h_red or a_red:
        add("redCards", h_red, a_red, "int")

    venue = _clean(((match.get("venue") or {}).get("name"))) or None
    attendance = match.get("attempt")
    try:
        attendance = int(attendance) if attendance is not None else None
    except (TypeError, ValueError):
        attendance = None

    return {
        "venue": venue,
        "attendance": attendance,
        "referee": None,
        "home": {
            "fbrefId": (match.get("home_team") or {}).get("id"),
            "formation": _formation(match.get("home_formation")),
            "manager": home_manager,
            "xg": None,
            "lineup": home_lineup,
            "bench": home_bench,
        },
        "away": {
            "fbrefId": (match.get("away_team") or {}).get("id"),
            "formation": _formation(match.get("away_formation")),
            "manager": away_manager,
            "xg": None,
            "lineup": away_lineup,
            "bench": away_bench,
        },
        "events": events,
        "stats": stats,
        "players": [],
        "_lineupPeople": {
            "home": home_lineup + home_bench,
            "away": away_lineup + away_bench,
        },
    }


def load_nextdata(path: str | Path) -> tuple[dict[str, Any], dict[str, Any]]:
    """Load a saved laliga.com scrape ({'rawHtml': ...}) or raw __NEXT_DATA__ JSON."""
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    html = raw.get("rawHtml") if isinstance(raw, dict) and "rawHtml" in raw else None
    if html:
        m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html, re.DOTALL)
        if not m:
            raise ValueError("no __NEXT_DATA__ in rawHtml")
        nd = json.loads(m.group(1))
    elif isinstance(raw, dict) and isinstance(raw.get("nextData"), dict):
        nd = raw["nextData"]
    elif isinstance(raw, dict) and "props" in raw:
        nd = raw
    else:
        raise ValueError("unrecognized input")
    pp = nd.get("props", {}).get("pageProps", {})
    match = pp.get("match")
    if not isinstance(match, dict):
        raise ValueError("no match payload")
    return match, pp


def main() -> None:
    parser = argparse.ArgumentParser(description="Parse a saved LALIGA match page into match-detail JSON.")
    parser.add_argument("input", help="Path to saved scrape JSON or __NEXT_DATA__ JSON")
    parser.add_argument("--json", action="store_true", help="Print full parsed JSON")
    args = parser.parse_args()
    match, pp = load_nextdata(args.input)
    parsed = parse_laliga_match(match, pp)
    people = parsed.pop("_lineupPeople")
    if args.json:
        print(json.dumps({**parsed, "lineupPeople": {k: [p["name"] for p in v] for k, v in people.items()}}, ensure_ascii=False, indent=2))
    else:
        print(
            json.dumps(
                {
                    "venue": parsed["venue"],
                    "attendance": parsed["attendance"],
                    "homeFormation": parsed["home"]["formation"],
                    "homeManager": parsed["home"]["manager"],
                    "homeLineup": len(parsed["home"]["lineup"]),
                    "homeBench": len(parsed["home"]["bench"]),
                    "awayFormation": parsed["away"]["formation"],
                    "awayManager": parsed["away"]["manager"],
                    "awayLineup": len(parsed["away"]["lineup"]),
                    "awayBench": len(parsed["away"]["bench"]),
                    "events": len(parsed["events"]),
                    "stats": len(parsed["stats"]),
                },
                ensure_ascii=False,
                indent=2,
            )
        )


if __name__ == "__main__":
    main()
