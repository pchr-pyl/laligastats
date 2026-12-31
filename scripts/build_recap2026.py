# -*- coding: utf-8 -*-
"""Generate and verify src/data/recap2026.ts from local 2026 La Liga match logs,
detailed 2026/27 match reports (xG + minute-by-minute events), and verified
2026 calendar-year player leaderboards.

Usage:
  python -X utf8 scripts/build_recap2026.py
"""
from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
LEAGUE_2526 = ROOT / "public" / "data" / "league-mw" / "2025-2026.json"
LEAGUE_2627 = ROOT / "public" / "data" / "league-mw" / "2026-2027.json"
CLUBS_JSON = ROOT / "public" / "data" / "clubs.json"
MATCH_DIR = ROOT / "public" / "data" / "match"
OUT_TS = ROOT / "src" / "data" / "recap2026.ts"

# Canonical player display names across FBref / Sofascore / LALIGA Opta payloads
PLAYER_ALIASES: dict[str, str] = {
    "Raphael Dias Belloli": "Raphinha",
    "Alejandro Grimaldo": "Álex Grimaldo",
    "David Cordón Mancha": "Davinchi",
    "Jon Martin": "Jon Martín",
    "Fermin López": "Fermín López",
    "José Luis García Vayá": "Pepelu",
}

MONTH_LABELS: dict[str, tuple[str, str]] = {
    "2026-01": ("Jan", "ม.ค."),
    "2026-02": ("Feb", "ก.พ."),
    "2026-03": ("Mar", "มี.ค."),
    "2026-04": ("Apr", "เม.ย."),
    "2026-05": ("May", "พ.ค."),
    "2026-08": ("Aug", "ส.ค."),
    "2026-09": ("Sep", "ก.ย."),
    "2026-10": ("Oct", "ต.ค."),
    "2026-11": ("Nov", "พ.ย."),
    "2026-12": ("Dec", "ธ.ค."),
}


def norm_player(name: str) -> str:
    cleaned = (name or "").strip()
    return PLAYER_ALIASES.get(cleaned, cleaned)


def round2(value: float) -> float:
    return round(float(value) + 1e-12, 2)


def format_minute(minute: int, extra: int | None) -> str:
    if extra and extra > 0:
        return f"{minute}+{extra}'"
    return f"{minute}'"


def max_streak(entries: list[dict[str, Any]], pred) -> dict[str, Any]:
    best: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []
    for e in entries:
        if pred(e):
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


def load_2026_matches() -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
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
    return combined, m2526, m2627


def get_reconciled_goals(m: dict[str, Any], detail: dict[str, Any]) -> list[dict[str, Any]]:
    """Return goal events strictly reconciled against FT homeGoals/awayGoals.
    Handles the single known non-scoring penalty event (mw16-lev-ala-154 min 95)
    by cross-referencing tactical.shots outcome == 'goal'.
    """
    evs = [e for e in (detail.get("events") or []) if e.get("type") in ("goal", "own_goal", "penalty")]
    shots_goals = [
        s for s in ((detail.get("tactical") or {}).get("shots") or []) if s.get("outcome") == "goal"
    ]
    out: list[dict[str, Any]] = []
    for side, expected in [("home", int(m["homeGoals"])), ("away", int(m["awayGoals"]))]:
        s_evs = [e for e in evs if e.get("team") == side]
        if len(s_evs) == expected:
            out.extend(s_evs)
        else:
            goal_mins = Counter(int(s["minute"]) for s in shots_goals if s.get("team") == side)
            kept = []
            for e in s_evs:
                minute = int(e["minute"])
                eff_min = minute + int(e.get("extraMinute") or 0)
                if goal_mins[minute] > 0:
                    goal_mins[minute] -= 1
                    kept.append(e)
                elif goal_mins[eff_min] > 0:
                    goal_mins[eff_min] -= 1
                    kept.append(e)
            assert len(kept) == expected, f"Goal reconciliation failed for {m['id']} ({side}): {len(kept)} != {expected}"
            out.extend(kept)
    out.sort(key=lambda e: (int(e["minute"]), int(e.get("extraMinute") or 0)))
    return out


def build() -> None:
    clubs_raw = json.loads(CLUBS_JSON.read_text(encoding="utf-8"))
    clubs_meta = {c["slug"]: c for c in clubs_raw["clubs"]}

    matches, m2526, m2627 = load_2026_matches()
    count_2526, count_2627 = len(m2526), len(m2627)
    total_matches = len(matches)
    total_goals = sum(int(m["homeGoals"]) + int(m["awayGoals"]) for m in matches)

    assert total_matches == 381, f"Expected 381 matches in 2026, got {total_matches}"
    assert total_goals == 1111, f"Expected 1111 goals in 2026, got {total_goals}"

    home_wins = sum(1 for m in matches if m["homeGoals"] > m["awayGoals"])
    draws = sum(1 for m in matches if m["homeGoals"] == m["awayGoals"])
    away_wins = sum(1 for m in matches if m["homeGoals"] < m["awayGoals"])

    clubs: dict[str, dict[str, Any]] = {}
    monthly_raw: dict[str, dict[str, int]] = defaultdict(lambda: {"matches": 0, "goals": 0})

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
        ym = m["date"][:7]
        hg = int(m["homeGoals"])
        ag = int(m["awayGoals"])
        monthly_raw[ym]["matches"] += 1
        monthly_raw[ym]["goals"] += hg + ag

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
            h_res, a_res, h_pts, a_pts = "W", "L", 3, 0
        elif hg < ag:
            ac["w"] += 1
            ac["pts"] += 3
            ac["away"]["w"] += 1
            ac["away"]["pts"] += 3
            hc["l"] += 1
            hc["home"]["l"] += 1
            h_res, a_res, h_pts, a_pts = "L", "W", 0, 3
        else:
            hc["d"] += 1
            hc["pts"] += 1
            hc["home"]["d"] += 1
            hc["home"]["pts"] += 1
            ac["d"] += 1
            ac["pts"] += 1
            ac["away"]["d"] += 1
            ac["away"]["pts"] += 1
            h_res, a_res, h_pts, a_pts = "D", "D", 1, 1

        hc["log"].append({"date": m["date"], "season": m["season"], "result": h_res, "gf": hg, "ga": ag, "pts": h_pts})
        ac["log"].append({"date": m["date"], "season": m["season"], "result": a_res, "gf": ag, "ga": hg, "pts": a_pts})

    sorted_clubs = sorted(
        clubs.values(),
        key=lambda c: (-c["pts"], -(c["gf"] - c["ga"]), -c["gf"], c["name"]),
    )
    assert len(sorted_clubs) == 23, f"Expected 23 clubs, got {len(sorted_clubs)}"
    assert sorted_clubs[0]["slug"] == "barcelona" and sorted_clubs[0]["pts"] == 99
    assert sorted_clubs[1]["slug"] == "real-madrid" and sorted_clubs[1]["pts"] == 87

    def club_stub(slug: str) -> dict[str, str]:
        c = clubs[slug]
        return {
            "slug": slug,
            "name": c["name"],
            "nameTh": c["nameTh"],
            "shortName": c["shortName"],
            "color": c["color"],
        }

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
                "home": {**c["home"], "ppg": round2(c["home"]["pts"] / c["home"]["mp"])},
                "away": {**c["away"], "ppg": round2(c["away"]["pts"] / c["away"]["mp"])},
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
    barca_win_streak = max_streak(clubs["barcelona"]["log"], lambda x: x["result"] == "W")
    valencia = clubs["valencia"]

    # =========================================================
    # DETAILED 2026 MATCH ANALYSIS (xG + MINUTE-BY-MINUTE EVENTS)
    # =========================================================
    xg_team: dict[str, dict[str, Any]] = defaultdict(lambda: {"mp": 0, "gf": 0, "ga": 0, "xg": 0.0, "xga": 0.0})
    xg_sources: Counter[str] = Counter()
    xg_upsets: list[dict[str, Any]] = []

    cb_team: dict[str, dict[str, int]] = defaultdict(
        lambda: {
            "wonFromBehind": 0,
            "droppedFromAhead": 0,
            "late85For": 0,
            "late85Against": 0,
            "late90For": 0,
            "late90Against": 0,
        }
    )
    earliest_candidates: list[dict[str, Any]] = []
    latest_winner_candidates: list[dict[str, Any]] = []
    hat_tricks: list[dict[str, Any]] = []

    pen_club_for: Counter[str] = Counter()
    pen_club_against: Counter[str] = Counter()
    pen_players: Counter[tuple[str, str]] = Counter()
    cards_club: dict[str, dict[str, int]] = defaultdict(lambda: {"mp": 0, "yellows": 0, "reds": 0})
    cards_player: dict[tuple[str, str], dict[str, int]] = defaultdict(lambda: {"yellows": 0, "reds": 0})

    detailed_count = 0
    xg_count = 0
    events_count = 0
    total_penalties_scored = 0
    total_yellows_events = 0
    total_reds_events = 0

    for m in matches:
        fp = MATCH_DIR / f"{m['id']}.json"
        if not fp.exists():
            continue
        detail = json.loads(fp.read_text(encoding="utf-8"))
        detailed_count += 1
        hs, as_ = m["homeSlug"], m["awaySlug"]
        hg_ft, ag_ft = int(m["homeGoals"]), int(m["awayGoals"])

        # xG aggregation & upsets
        hxg = detail.get("home", {}).get("xg")
        axg = detail.get("away", {}).get("xg")
        if hxg is not None and axg is not None:
            xg_count += 1
            hxg_f, axg_f = float(hxg), float(axg)
            src = (detail.get("tactical") or {}).get("source") or "match"
            xg_sources[src] += 1

            xg_team[hs]["mp"] += 1
            xg_team[hs]["gf"] += hg_ft
            xg_team[hs]["ga"] += ag_ft
            xg_team[hs]["xg"] += hxg_f
            xg_team[hs]["xga"] += axg_f

            xg_team[as_]["mp"] += 1
            xg_team[as_]["gf"] += ag_ft
            xg_team[as_]["ga"] += hg_ft
            xg_team[as_]["xg"] += axg_f
            xg_team[as_]["xga"] += hxg_f

            if hg_ft != ag_ft:
                win_side = "home" if hg_ft > ag_ft else "away"
                w_xg = hxg_f if win_side == "home" else axg_f
                l_xg = axg_f if win_side == "home" else hxg_f
                diff = round2(w_xg - l_xg)
                if diff < 0:
                    xg_upsets.append(
                        {
                            "id": m["id"],
                            "date": m["date"],
                            "season": m["season"],
                            "matchweek": int(m["matchweek"]),
                            "homeSlug": hs,
                            "homeName": clubs[hs]["name"],
                            "homeNameTh": clubs[hs]["nameTh"],
                            "awaySlug": as_,
                            "awayName": clubs[as_]["name"],
                            "awayNameTh": clubs[as_]["nameTh"],
                            "homeGoals": hg_ft,
                            "awayGoals": ag_ft,
                            "homeXg": round2(hxg_f),
                            "awayXg": round2(axg_f),
                            "winnerSlug": hs if win_side == "home" else as_,
                            "winnerXgDiff": diff,
                        }
                    )

        # Minute-by-minute events
        evs = detail.get("events") or []
        if evs:
            events_count += 1
            goals = get_reconciled_goals(m, detail)

            ch, ca = 0, 0
            h_trailed = a_trailed = False
            h_led = a_led = False
            player_goals_match: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)

            for g in goals:
                minute = int(g["minute"])
                extra = int(g["extraMinute"]) if g.get("extraMinute") else None
                side = g["team"]
                g_slug = hs if side == "home" else as_
                player = norm_player(g.get("player") or "")

                if side == "home":
                    ch += 1
                    if g["type"] == "penalty":
                        pen_club_for[hs] += 1
                        pen_club_against[as_] += 1
                        pen_players[(player, hs)] += 1
                        total_penalties_scored += 1
                else:
                    ca += 1
                    if g["type"] == "penalty":
                        pen_club_for[as_] += 1
                        pen_club_against[hs] += 1
                        pen_players[(player, as_)] += 1
                        total_penalties_scored += 1

                if g["type"] != "own_goal":
                    player_goals_match[(player, g_slug)].append(
                        {"minute": minute, "extra": extra, "label": format_minute(minute, extra), "type": g["type"]}
                    )

                if ch > ca:
                    h_led = True
                    a_trailed = True
                elif ca > ch:
                    a_led = True
                    h_trailed = True

                if minute >= 85:
                    if side == "home":
                        cb_team[hs]["late85For"] += 1
                        cb_team[as_]["late85Against"] += 1
                    else:
                        cb_team[as_]["late85For"] += 1
                        cb_team[hs]["late85Against"] += 1
                if minute >= 90:
                    if side == "home":
                        cb_team[hs]["late90For"] += 1
                        cb_team[as_]["late90Against"] += 1
                    else:
                        cb_team[as_]["late90For"] += 1
                        cb_team[hs]["late90Against"] += 1

                earliest_candidates.append(
                    {
                        "sortKey": (minute, extra or 0, m["date"]),
                        "minute": minute,
                        "extraMinute": extra,
                        "minuteLabel": format_minute(minute, extra),
                        "player": player,
                        "clubSlug": g_slug,
                        "clubName": clubs[g_slug]["name"],
                        "clubNameTh": clubs[g_slug]["nameTh"],
                        "color": clubs[g_slug]["color"],
                        "matchId": m["id"],
                        "date": m["date"],
                        "matchweek": int(m["matchweek"]),
                        "homeSlug": hs,
                        "homeName": clubs[hs]["name"],
                        "homeNameTh": clubs[hs]["nameTh"],
                        "awaySlug": as_,
                        "awayName": clubs[as_]["name"],
                        "awayNameTh": clubs[as_]["nameTh"],
                        "homeGoals": hg_ft,
                        "awayGoals": ag_ft,
                        "eventType": g["type"],
                    }
                )

            # Decisive match-winning goal (last go-ahead goal by eventual winner that is never equalized)
            winner_side = "home" if hg_ft > ag_ft else ("away" if ag_ft > hg_ft else None)
            if winner_side:
                sh, sa = 0, 0
                decisive = None
                for g in goals:
                    prev_diff = (sh - sa) if winner_side == "home" else (sa - sh)
                    if g["team"] == "home":
                        sh += 1
                    else:
                        sa += 1
                    new_diff = (sh - sa) if winner_side == "home" else (sa - sh)
                    if prev_diff <= 0 and new_diff > 0:
                        decisive = g
                    elif new_diff <= 0:
                        decisive = None
                if decisive:
                    minute = int(decisive["minute"])
                    extra = int(decisive["extraMinute"]) if decisive.get("extraMinute") else None
                    norm_min = (minute + extra) if (minute == 90 and extra) else minute
                    w_slug = hs if decisive["team"] == "home" else as_
                    latest_winner_candidates.append(
                        {
                            "sortKey": (-norm_min, m["date"]),
                            "minute": minute,
                            "extraMinute": extra,
                            "minuteLabel": format_minute(minute, extra),
                            "player": norm_player(decisive.get("player") or ""),
                            "clubSlug": w_slug,
                            "clubName": clubs[w_slug]["name"],
                            "clubNameTh": clubs[w_slug]["nameTh"],
                            "color": clubs[w_slug]["color"],
                            "matchId": m["id"],
                            "date": m["date"],
                            "matchweek": int(m["matchweek"]),
                            "homeSlug": hs,
                            "homeName": clubs[hs]["name"],
                            "homeNameTh": clubs[hs]["nameTh"],
                            "awaySlug": as_,
                            "awayName": clubs[as_]["name"],
                            "awayNameTh": clubs[as_]["nameTh"],
                            "homeGoals": hg_ft,
                            "awayGoals": ag_ft,
                            "eventType": decisive["type"],
                        }
                    )

            h_pts = 3 if hg_ft > ag_ft else (1 if hg_ft == ag_ft else 0)
            a_pts = 3 if ag_ft > hg_ft else (1 if ag_ft == hg_ft else 0)
            if h_trailed and h_pts > 0:
                cb_team[hs]["wonFromBehind"] += h_pts
            if a_trailed and a_pts > 0:
                cb_team[as_]["wonFromBehind"] += a_pts
            if h_led and h_pts < 3:
                cb_team[hs]["droppedFromAhead"] += 3 - h_pts
            if a_led and a_pts < 3:
                cb_team[as_]["droppedFromAhead"] += 3 - a_pts

            for (pl, slug), glist in player_goals_match.items():
                if len(glist) >= 3:
                    hat_tricks.append(
                        {
                            "date": m["date"],
                            "matchId": m["id"],
                            "matchweek": int(m["matchweek"]),
                            "player": pl,
                            "clubSlug": slug,
                            "clubName": clubs[slug]["name"],
                            "clubNameTh": clubs[slug]["nameTh"],
                            "color": clubs[slug]["color"],
                            "goals": len(glist),
                            "minutes": [g["label"] + (" (P)" if g["type"] == "penalty" else "") for g in glist],
                            "homeSlug": hs,
                            "homeName": clubs[hs]["name"],
                            "homeNameTh": clubs[hs]["nameTh"],
                            "awaySlug": as_,
                            "awayName": clubs[as_]["name"],
                            "awayNameTh": clubs[as_]["nameTh"],
                            "homeGoals": hg_ft,
                            "awayGoals": ag_ft,
                        }
                    )

            cards_club[hs]["mp"] += 1
            cards_club[as_]["mp"] += 1
            for e in evs:
                et = e.get("type")
                c_slug = hs if e.get("team") == "home" else as_
                pl = norm_player(e.get("player") or "")
                if et == "yellow":
                    cards_club[c_slug]["yellows"] += 1
                    cards_player[(pl, c_slug)]["yellows"] += 1
                    total_yellows_events += 1
                elif et == "red":
                    cards_club[c_slug]["reds"] += 1
                    cards_player[(pl, c_slug)]["reds"] += 1
                    total_reds_events += 1

    assert detailed_count == 172 and xg_count == 172 and events_count == 172

    # --- Section (1) xG Over/Underperformers ---
    xg_rows = []
    for slug, v in xg_team.items():
        xg_r = round2(v["xg"])
        xga_r = round2(v["xga"])
        xg_rows.append(
            {
                **club_stub(slug),
                "mp": v["mp"],
                "gf": v["gf"],
                "xg": xg_r,
                "gfMinusXg": round2(v["gf"] - v["xg"]),
                "ga": v["ga"],
                "xga": xga_r,
                "xgaMinusGa": round2(v["xga"] - v["ga"]),
            }
        )
    xg_by_attack = sorted(xg_rows, key=lambda r: (-r["gfMinusXg"], -r["gf"], r["name"]))
    xg_by_defense = sorted(xg_rows, key=lambda r: (-r["xgaMinusGa"], r["ga"], r["name"]))

    # --- Section (2) Comeback Kings & Late Drama ---
    comeback_rows = [
        {**club_stub(slug), **v}
        for slug, v in cb_team.items()
    ]
    earliest_candidates.sort(key=lambda x: x["sortKey"])
    latest_winner_candidates.sort(key=lambda x: x["sortKey"])

    def strip_sort(item: dict[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in item.items() if k != "sortKey"}

    # --- Section (3) Streaks & Two-Half Story (full year 381 matches) ---
    def top_streak(pred) -> list[dict[str, Any]]:
        res = []
        for slug, c in clubs.items():
            st = max_streak(c["log"], pred)
            res.append({**club_stub(slug), **st})
        res.sort(key=lambda r: (-r["length"], r["fromDate"], r["name"]))
        return res

    win_streaks = top_streak(lambda x: x["result"] == "W")
    unbeaten_streaks = top_streak(lambda x: x["result"] in ("W", "D"))
    cs_streaks = top_streak(lambda x: x["ga"] == 0)
    winless_streaks = top_streak(lambda x: x["result"] in ("D", "L"))

    two_halves = []
    for c in full_year_clubs:
        h1 = [x for x in c["log"] if x["season"] == "2025-2026"]
        h2 = [x for x in c["log"] if x["season"] == "2026-2027"]
        h1_pts = sum(x["pts"] for x in h1)
        h2_pts = sum(x["pts"] for x in h2)
        h1_ppg = h1_pts / len(h1)
        h2_ppg = h2_pts / len(h2)
        two_halves.append(
            {
                **club_stub(c["slug"]),
                "h1Mp": len(h1),
                "h1Pts": h1_pts,
                "h1Ppg": round2(h1_ppg),
                "h2Mp": len(h2),
                "h2Pts": h2_pts,
                "h2Ppg": round2(h2_ppg),
                "ppgDelta": round2(h2_ppg - h1_ppg),
            }
        )
    two_halves.sort(key=lambda r: (-r["ppgDelta"], -r["h2Ppg"], r["name"]))

    monthly_summary = []
    for ym, v in sorted(monthly_raw.items()):
        lbl_en, lbl_th = MONTH_LABELS[ym]
        monthly_summary.append(
            {
                "month": ym,
                "labelEn": lbl_en,
                "labelTh": lbl_th,
                "half": "H1" if ym <= "2026-06" else "H2",
                "matches": v["matches"],
                "goals": v["goals"],
                "goalsPerMatch": round2(v["goals"] / v["matches"]),
            }
        )

    # --- Section (4) Home Fortress vs Away Kings, Top-5 Mini-League & Giant Killers ---
    home_away_splits = []
    for c in full_year_clubs:
        h_ppg = c["home"]["pts"] / c["home"]["mp"]
        a_ppg = c["away"]["pts"] / c["away"]["mp"]
        home_away_splits.append(
            {
                **club_stub(c["slug"]),
                "homeMp": c["home"]["mp"],
                "homePts": c["home"]["pts"],
                "homeRecord": f"{c['home']['w']}-{c['home']['d']}-{c['home']['l']}",
                "homePpg": round2(h_ppg),
                "awayMp": c["away"]["mp"],
                "awayPts": c["away"]["pts"],
                "awayRecord": f"{c['away']['w']}-{c['away']['d']}-{c['away']['l']}",
                "awayPpg": round2(a_ppg),
                "ppgSplit": round2(h_ppg - a_ppg),
            }
        )

    top5_slugs = [r["slug"] for r in table_rows[:5]]
    top5_set = set(top5_slugs)
    mini_raw = {s: {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0} for s in top5_slugs}
    gk_raw: dict[str, dict[str, int]] = defaultdict(lambda: {"mp": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "pts": 0})
    top5_h2h_matches = 0

    for m in matches:
        hs, as_ = m["homeSlug"], m["awaySlug"]
        hg, ag = int(m["homeGoals"]), int(m["awayGoals"])
        if hs in top5_set and as_ in top5_set:
            top5_h2h_matches += 1
            for s, gf, ga in [(hs, hg, ag), (as_, ag, hg)]:
                mini_raw[s]["mp"] += 1
                mini_raw[s]["gf"] += gf
                mini_raw[s]["ga"] += ga
                if gf > ga:
                    mini_raw[s]["w"] += 1
                    mini_raw[s]["pts"] += 3
                elif gf == ga:
                    mini_raw[s]["d"] += 1
                    mini_raw[s]["pts"] += 1
                else:
                    mini_raw[s]["l"] += 1
        elif (hs in top5_set) != (as_ in top5_set):
            non = as_ if hs in top5_set else hs
            gf, ga = (ag, hg) if hs in top5_set else (hg, ag)
            gk_raw[non]["mp"] += 1
            gk_raw[non]["gf"] += gf
            gk_raw[non]["ga"] += ga
            if gf > ga:
                gk_raw[non]["w"] += 1
                gk_raw[non]["pts"] += 3
            elif gf == ga:
                gk_raw[non]["d"] += 1
                gk_raw[non]["pts"] += 1
            else:
                gk_raw[non]["l"] += 1

    top5_mini = sorted(
        [
            {
                **club_stub(s),
                **v,
                "gd": v["gf"] - v["ga"],
                "ppg": round2(v["pts"] / v["mp"]),
            }
            for s, v in mini_raw.items()
        ],
        key=lambda r: (-r["pts"], -r["gd"], -r["gf"], r["name"]),
    )
    giant_killers = sorted(
        [
            {
                **club_stub(s),
                **v,
                "gd": v["gf"] - v["ga"],
                "ppg": round2(v["pts"] / v["mp"]),
                "span": "full" if len(clubs[s]["seasons"]) == 2 else sorted(clubs[s]["seasons"])[0],
            }
            for s, v in gk_raw.items()
        ],
        key=lambda r: (-r["pts"], -r["ppg"], -r["gd"], r["name"]),
    )

    # --- Section (5) xG Upsets, Hat-Tricks, Penalties & Discipline ---
    xg_upsets.sort(key=lambda u: (u["winnerXgDiff"], u["date"]))
    hat_tricks.sort(key=lambda h: (h["date"], h["player"]))

    pen_clubs_scored = [
        {**club_stub(slug), "count": cnt}
        for slug, cnt in sorted(pen_club_for.items(), key=lambda kv: (-kv[1], clubs[kv[0]]["name"]))[:6]
    ]
    pen_clubs_conceded = [
        {**club_stub(slug), "count": cnt}
        for slug, cnt in sorted(pen_club_against.items(), key=lambda kv: (-kv[1], clubs[kv[0]]["name"]))[:6]
    ]
    pen_top_players = [
        {"player": pl, **club_stub(slug), "count": cnt}
        for (pl, slug), cnt in sorted(pen_players.items(), key=lambda kv: (-kv[1], kv[0][0]))[:6]
    ]

    club_discipline = [
        {
            **club_stub(slug),
            "mp": v["mp"],
            "yellows": v["yellows"],
            "reds": v["reds"],
            "total": v["yellows"] + v["reds"],
            "cardsPerMatch": round2((v["yellows"] + v["reds"]) / v["mp"]),
        }
        for slug, v in cards_club.items()
    ]
    player_yellows = [
        {"player": pl, **club_stub(slug), "yellows": v["yellows"], "reds": v["reds"]}
        for (pl, slug), v in sorted(cards_player.items(), key=lambda kv: (-kv[1]["yellows"], -kv[1]["reds"], kv[0][0]))[:7]
    ]
    player_reds = [
        {"player": pl, **club_stub(slug), "yellows": v["yellows"], "reds": v["reds"]}
        for (pl, slug), v in sorted(cards_player.items(), key=lambda kv: (-kv[1]["reds"], -kv[1]["yellows"], kv[0][0]))
        if v["reds"] >= 2
    ]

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
        return {**row, "clubName": c["name"], "clubNameTh": c["nameTh"], "color": c["color"]}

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
            "detailedMatches": detailed_count,
            "xgMatches": xg_count,
            "eventMatches": events_count,
            "xgSofascore": xg_sources.get("sofascore", 0),
            "xgFotmob": xg_sources.get("fotmob", 0),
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
        "xgPerformance": {
            "coverageMatches": xg_count,
            "total2026Matches": total_matches,
            "sofascoreCount": xg_sources.get("sofascore", 0),
            "fotmobCount": xg_sources.get("fotmob", 0),
            "byAttack": xg_by_attack,
            "byDefense": xg_by_defense,
        },
        "comebacksDrama": {
            "coverageMatches": events_count,
            "total2026Matches": total_matches,
            "wonFromBehind": sorted(comeback_rows, key=lambda r: (-r["wonFromBehind"], r["name"]))[:6],
            "droppedFromAhead": sorted(comeback_rows, key=lambda r: (-r["droppedFromAhead"], r["name"]))[:6],
            "lateScored": sorted(comeback_rows, key=lambda r: (-r["late85For"], -r["late90For"], r["name"]))[:6],
            "lateConceded": sorted(comeback_rows, key=lambda r: (-r["late85Against"], -r["late90Against"], r["name"]))[:6],
            "earliestGoal": strip_sort(earliest_candidates[0]),
            "latestWinners": [strip_sort(x) for x in latest_winner_candidates[:6]],
        },
        "streaksAndHalves": {
            "longestWin": win_streaks[:3],
            "longestUnbeaten": unbeaten_streaks[:4],
            "longestCleanSheet": cs_streaks[:4],
            "longestWinless": winless_streaks[:3],
            "twoHalves": two_halves,
            "monthly": monthly_summary,
        },
        "fortressAndKillers": {
            "bestHomePpg": sorted(home_away_splits, key=lambda r: (-r["homePpg"], -r["homePts"], r["name"]))[:5],
            "bestAwayPpg": sorted(home_away_splits, key=lambda r: (-r["awayPpg"], -r["awayPts"], r["name"]))[:5],
            "biggestHomeHeavy": sorted(home_away_splits, key=lambda r: (-r["ppgSplit"], -r["homePpg"], r["name"]))[:5],
            "betterAway": sorted(home_away_splits, key=lambda r: (r["ppgSplit"], -r["awayPpg"], r["name"]))[:3],
            "top5MiniLeague": top5_mini,
            "top5H2hMatches": top5_h2h_matches,
            "giantKillers": giant_killers[:8],
        },
        "upsetsAndDiscipline": {
            "coverageMatches": detailed_count,
            "total2026Matches": total_matches,
            "biggestXgUpsets": xg_upsets[:6],
            "hatTricks": hat_tricks,
            "totalPenaltiesScored": total_penalties_scored,
            "penaltiesByClub": pen_clubs_scored,
            "penaltiesConcededByClub": pen_clubs_conceded,
            "penaltiesByPlayer": pen_top_players,
            "totalYellows": total_yellows_events,
            "totalReds": total_reds_events,
            "mostYellowsClubs": sorted(club_discipline, key=lambda r: (-r["yellows"], -r["reds"], r["name"]))[:5],
            "mostRedsClubs": sorted(club_discipline, key=lambda r: (-r["reds"], -r["yellows"], r["name"]))[:5],
            "cleanestClubs": sorted(club_discipline, key=lambda r: (r["total"], r["reds"], r["name"]))[:5],
            "mostYellowsPlayers": player_yellows,
            "mostRedsPlayers": player_reds,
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
        "export interface RecapXgRow {\n"
        "  slug: string;\n"
        "  name: string;\n"
        "  nameTh: string;\n"
        "  shortName: string;\n"
        "  color: string;\n"
        "  mp: number;\n"
        "  gf: number;\n"
        "  xg: number;\n"
        "  gfMinusXg: number;\n"
        "  ga: number;\n"
        "  xga: number;\n"
        "  xgaMinusGa: number;\n"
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
    print(
        f"Wrote {OUT_TS} ({total_matches} matches, {detailed_count} detailed xG/events, "
        f"{len(hat_tricks)} hat-tricks, {total_penalties_scored} penalties, "
        f"{total_yellows_events} yellows, {total_reds_events} reds)"
    )


if __name__ == "__main__":
    build()
