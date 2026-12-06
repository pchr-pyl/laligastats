# -*- coding: utf-8 -*-
"""Parse an FBref match report HTML file into structured MatchDetailData blocks.

Extracts ONLY real data present in the FBref HTML (lineups, benches, formations,
managers, events, team stats, per-player match stats, venue/attendance/referee).
Never fabricates missing metrics.

Usage:
  python -X utf8 scripts/parse_fbref_match.py data/raw_html/matches/6fa3d51e.html
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup as BS

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import round2

EXTRA_STAT_MAP: dict[str, tuple[str, str, str, str]] = {
    "fouls": ("fouls", "Fouls", "ฟาวล์", "int"),
    "corners": ("corners", "Corners", "ลูกเตะมุม", "int"),
    "crosses": ("crosses", "Crosses", "เปิดบอล", "int"),
    "interceptions": ("interceptions", "Interceptions", "ตัดบอล", "int"),
    "offsides": ("offsides", "Offsides", "ล้ำหน้า", "int"),
    "tackles": ("tackles", "Tackles", "เข้าสกัด", "int"),
    "touches": ("touches", "Touches", "สัมผัสบอล", "int"),
    "aerials won": ("aerialsWon", "Aerials Won", "ดวลลูกกลางอากาศชนะ", "int"),
    "clearances": ("clearances", "Clearances", "เคลียร์บอล", "int"),
    "throw ins": ("throwIns", "Throw-ins", "ทุ่มบอล", "int"),
    "long balls": ("longBalls", "Long Balls", "วางบอลยาว", "int"),
    "goal kicks": ("goalKicks", "Goal Kicks", "เตะจากประตู", "int"),
}


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").replace("\xa0", " ")).strip()


def _to_int(val: str | None) -> int | None:
    if val is None:
        return None
    s = re.sub(r"[^\d\-]", "", val.strip())
    if not s or s == "-":
        return None
    try:
        return int(s)
    except ValueError:
        return None


def _to_float(val: str | None) -> float | None:
    if val is None:
        return None
    s = val.strip().replace(",", "").replace("%", "")
    if not s:
        return None
    try:
        return round2(float(s))
    except ValueError:
        return None


def _parse_minute(raw: str) -> tuple[int, int | None]:
    m = re.search(r"(\d+)(?:\+(\d+))?", raw or "")
    if not m:
        return 0, None
    minute = int(m.group(1))
    extra = int(m.group(2)) if m.group(2) else None
    return minute, extra


def _parse_of_stat(cell_text: str) -> tuple[int | None, int | None, float | None]:
    """Parse FBref cells like '8 of 18 — 44%' or '33% — 2 of 6' -> (made, att, pct)."""
    txt = _clean(cell_text)
    m_of = re.search(r"(\d+)\s+of\s+(\d+)", txt)
    m_pct = re.search(r"(\d+(?:\.\d+)?)\s*%", txt)
    made = int(m_of.group(1)) if m_of else None
    att = int(m_of.group(2)) if m_of else None
    pct = round2(float(m_pct.group(1))) if m_pct else None
    return made, att, pct


def parse_fbref_match_html(html: str) -> dict[str, Any]:
    soup = BS(html, "html.parser")

    # 1. Scorebox metadata (home/away FBref squad IDs, managers, goals, xG if present, venue, attendance, referee)
    scorebox = soup.find("div", class_="scorebox")
    home_fid: str | None = None
    away_fid: str | None = None
    home_manager: str | None = None
    away_manager: str | None = None
    home_xg: float | None = None
    away_xg: float | None = None

    if scorebox:
        team_divs = [
            d for d in scorebox.find_all("div", recursive=False)
            if "scorebox_meta" not in (d.get("class") or [])
        ]
        for idx, td in enumerate(team_divs[:2]):
            a_sq = td.select_one('a[href*="/en/squads/"]')
            fid = None
            if a_sq and a_sq.get("href"):
                m_sq = re.search(r"/en/squads/([0-9a-f]+)/", a_sq["href"])
                if m_sq:
                    fid = m_sq.group(1)
            mgr = None
            for dp in td.select(".datapoint"):
                txt = _clean(dp.get_text(" ", strip=True))
                if txt.lower().startswith("manager"):
                    parts = txt.split(":", 1)
                    if len(parts) == 2 and parts[1].strip():
                        mgr = parts[1].strip()
            xg_div = td.find("div", class_="score_xg")
            xg_val = _to_float(_clean(xg_div.get_text(" ", strip=True))) if xg_div else None

            if idx == 0:
                home_fid, home_manager, home_xg = fid, mgr, xg_val
            else:
                away_fid, away_manager, away_xg = fid, mgr, xg_val

    venue: str | None = None
    attendance: int | None = None
    referee: str | None = None
    meta_div = soup.find("div", class_="scorebox_meta")
    if meta_div:
        for d in meta_div.find_all("div"):
            txt = _clean(d.get_text(" ", strip=True))
            if txt.lower().startswith("attendance"):
                parts = txt.split(":", 1)
                if len(parts) == 2:
                    attendance = _to_int(parts[1])
            elif txt.lower().startswith("venue"):
                parts = txt.split(":", 1)
                if len(parts) == 2 and parts[1].strip():
                    venue = parts[1].strip()
            elif txt.lower().startswith("officials"):
                m_ref = re.search(r"Officials\s*:\s*([^·(]+?)\s*\(Referee\)", txt, re.IGNORECASE)
                if m_ref:
                    referee = _clean(m_ref.group(1))

    # 2. Events (#events_wrap .event)
    events: list[dict[str, Any]] = []
    sub_in_map: dict[tuple[str, str], int] = {}
    sub_out_map: dict[tuple[str, str], int] = {}

    for ev in soup.select("#events_wrap .event"):
        classes = ev.get("class") or []
        team = "home" if "a" in classes else ("away" if "b" in classes else None)
        if not team:
            continue
        direct_divs = ev.find_all("div", recursive=False)
        if len(direct_divs) < 2:
            continue
        minute, extra_min = _parse_minute(_clean(direct_divs[0].get_text(" ", strip=True)))
        body_div = direct_divs[1]
        icon = body_div.select_one(".event_icon")
        icon_cls = set(icon.get("class") or []) if icon else set()
        links = [_clean(a.get_text(" ", strip=True)) for a in body_div.select("a") if _clean(a.get_text(" ", strip=True))]
        body_txt = _clean(body_div.get_text(" ", strip=True))

        ev_type: str | None = None
        if "own_goal" in icon_cls:
            ev_type = "own_goal"
        elif "penalty_goal" in icon_cls:
            ev_type = "penalty"
        elif "goal" in icon_cls:
            ev_type = "goal"
        elif "yellow_red_card" in icon_cls or "red_card" in icon_cls:
            ev_type = "red"
        elif "yellow_card" in icon_cls:
            ev_type = "yellow"
        elif "substitute_in" in icon_cls:
            ev_type = "sub"

        if not ev_type or not links:
            continue

        player = links[0]
        assist_or_sub: str | None = None
        if ev_type in ("goal", "penalty") and len(links) >= 2 and "assist" in body_txt.lower():
            assist_or_sub = links[1]
        elif ev_type == "sub" and len(links) >= 2:
            assist_or_sub = links[1]
            sub_in_map[(team, player.lower())] = minute
            sub_out_map[(team, assist_or_sub.lower())] = minute

        events.append(
            {
                "minute": minute,
                "extraMinute": extra_min,
                "team": team,
                "type": ev_type,
                "player": player,
                "assistOrSub": assist_or_sub,
            }
        )

    events.sort(key=lambda e: (e["minute"], e["extraMinute"] or 0))

    # 3. Players tables (stats_<fid>_summary)
    players: list[dict[str, Any]] = []
    player_lookup: dict[tuple[str, str], dict[str, Any]] = {}
    summary_tables = soup.find_all("table", id=re.compile(r"^stats_[0-9a-f]+_summary$"))

    for idx, tbl in enumerate(summary_tables[:2]):
        tid = tbl.get("id", "")
        m_tid = re.match(r"^stats_([0-9a-f]+)_summary$", tid)
        tfid = m_tid.group(1) if m_tid else None
        if tfid and home_fid and tfid == home_fid:
            side = "home"
        elif tfid and away_fid and tfid == away_fid:
            side = "away"
        else:
            side = "home" if idx == 0 else "away"

        tbody = tbl.find("tbody") or tbl
        for tr in tbody.find_all("tr", recursive=False):
            if "thead" in (tr.get("class") or []):
                continue
            cells = {c.get("data-stat"): _clean(c.get_text(" ", strip=True)) for c in tr.find_all(["th", "td"], recursive=False) if c.get("data-stat")}
            pname = cells.get("player", "")
            if not pname or pname.lower().endswith("players"):
                continue
            pos = (cells.get("position") or "").split(",")[0].strip() or "MF"
            row_obj: dict[str, Any] = {
                "team": side,
                "name": pname,
                "number": _to_int(cells.get("shirtnumber")),
                "position": pos,
                "minutes": _to_int(cells.get("minutes")) or 0,
                "goals": _to_int(cells.get("goals")) or 0,
                "assists": _to_int(cells.get("assists")) or 0,
                "pk": _to_int(cells.get("pens_made")),
                "pkAtt": _to_int(cells.get("pens_att")),
                "shots": _to_int(cells.get("shots")),
                "sot": _to_int(cells.get("shots_on_target")),
                "yellowCards": _to_int(cells.get("cards_yellow")),
                "redCards": _to_int(cells.get("cards_red")),
                "fouls": _to_int(cells.get("fouls")),
                "fouled": _to_int(cells.get("fouled")),
                "offsides": _to_int(cells.get("offsides")),
                "crosses": _to_int(cells.get("crosses")),
                "tacklesWon": _to_int(cells.get("tackles_won")),
                "tackles": _to_int(cells.get("tackles_won")),
                "interceptions": _to_int(cells.get("interceptions")),
                "ownGoals": _to_int(cells.get("own_goals")),
                "pkWon": _to_int(cells.get("pens_won")),
                "pkCon": _to_int(cells.get("pens_conceded")),
                "xg": _to_float(cells.get("xg")),
                "xa": _to_float(cells.get("xg_assist")),
                "keyPasses": _to_int(cells.get("assisted_shots")),
                "passes": _to_int(cells.get("passes_completed")),
                "passPct": _to_float(cells.get("passes_pct")),
                "rating": None,
            }
            players.append(row_obj)
            player_lookup[(side, pname.lower())] = row_obj

    # 4. Lineups & Benches (div#a.lineup = Home, div#b.lineup = Away)
    def parse_lineup_div(div_id: str, side: str) -> tuple[str | None, list[dict[str, Any]], list[dict[str, Any]]]:
        ldiv = soup.find("div", id=div_id, class_="lineup")
        if not ldiv:
            return None, [], []
        formation: str | None = None
        starters: list[dict[str, Any]] = []
        bench: list[dict[str, Any]] = []
        in_bench = False

        for tr in ldiv.find_all("tr"):
            ths = tr.find_all("th")
            tds = tr.find_all("td")
            if ths and not tds:
                hdr = _clean(ths[0].get_text(" ", strip=True))
                if hdr.lower() == "bench":
                    in_bench = True
                else:
                    m_f = re.search(r"\(([\d\-]+)\)", hdr)
                    if m_f:
                        formation = m_f.group(1)
                continue
            if len(tds) >= 2:
                num = _to_int(tds[0].get_text(" ", strip=True))
                a_el = tds[1].find("a")
                pname = _clean(a_el.get_text(" ", strip=True) if a_el else tds[1].get_text(" ", strip=True))
                if not pname:
                    continue
                prow = player_lookup.get((side, pname.lower()))
                p_obj = {
                    "name": pname,
                    "number": num if num is not None else (prow["number"] if prow else None),
                    "position": prow["position"] if prow else ("GK" if (not in_bench and len(starters) == 0) else "MF"),
                    "rating": None,
                    "goals": prow["goals"] if prow else 0,
                    "assists": prow["assists"] if prow else 0,
                    "yellowCard": bool(prow and (prow.get("yellowCards") or 0) > 0),
                    "redCard": bool(prow and (prow.get("redCards") or 0) > 0),
                    "subbedInMin": sub_in_map.get((side, pname.lower())),
                    "subbedOutMin": sub_out_map.get((side, pname.lower())),
                }
                if in_bench:
                    bench.append(p_obj)
                else:
                    starters.append(p_obj)
        return formation, starters, bench

    home_form, home_lineup, home_bench = parse_lineup_div("a", "home")
    away_form, away_lineup, away_bench = parse_lineup_div("b", "away")

    # 5. Team Stats (#team_stats + #team_stats_extra + card totals)
    stats: list[dict[str, Any]] = []
    seen_stat_keys: set[str] = set()

    def add_stat(key: str, label_en: str, label_th: str, h_val: int | float | None, a_val: int | float | None, fmt: str) -> None:
        if key in seen_stat_keys or (h_val is None and a_val is None):
            return
        seen_stat_keys.add(key)
        stats.append(
            {
                "key": key,
                "labelEn": label_en,
                "labelTh": label_th,
                "home": h_val,
                "away": a_val,
                "format": fmt,
            }
        )

    ts_div = soup.find("div", id="team_stats")
    if ts_div:
        trs = ts_div.find_all("tr")
        i = 0
        while i < len(trs):
            ths = trs[i].find_all("th")
            if len(ths) == 1 and i + 1 < len(trs):
                label = _clean(ths[0].get_text(" ", strip=True)).lower()
                val_tds = trs[i + 1].find_all("td")
                if len(val_tds) >= 2:
                    h_txt = _clean(val_tds[0].get_text(" ", strip=True))
                    a_txt = _clean(val_tds[1].get_text(" ", strip=True))
                    if "possession" in label:
                        add_stat("possession", "Possession", "ครองบอล", _to_float(h_txt), _to_float(a_txt), "percent")
                    elif "passing accuracy" in label:
                        hm, ha, hp = _parse_of_stat(h_txt)
                        am, aa, ap = _parse_of_stat(a_txt)
                        add_stat("passPct", "Pass Accuracy", "ความแม่นยำการจ่ายบอล", hp, ap, "percent")
                        if hm is not None and am is not None:
                            add_stat("passesCompleted", "Passes Completed", "จ่ายบอลสำเร็จ", hm, am, "int")
                    elif "shots on target" in label:
                        hm, ha, _ = _parse_of_stat(h_txt)
                        am, aa, _ = _parse_of_stat(a_txt)
                        add_stat("shots", "Total Shots", "โอกาสยิงรวม", ha, aa, "int")
                        add_stat("sot", "Shots on Target", "ยิงเข้ากรอบ", hm, am, "int")
                    elif "saves" in label:
                        hm, _, _ = _parse_of_stat(h_txt)
                        am, _, _ = _parse_of_stat(a_txt)
                        add_stat("saves", "Goalkeeper Saves", "เซฟผู้รักษาประตู", hm, am, "int")
                    elif "cards" in label:
                        h_yc = len(val_tds[0].select(".yellow_card")) + len(val_tds[0].select(".yellow_red_card"))
                        a_yc = len(val_tds[1].select(".yellow_card")) + len(val_tds[1].select(".yellow_red_card"))
                        h_rc = len(val_tds[0].select(".red_card")) + len(val_tds[0].select(".yellow_red_card"))
                        a_rc = len(val_tds[1].select(".red_card")) + len(val_tds[1].select(".yellow_red_card"))
                        add_stat("yellowCards", "Yellow Cards", "ใบเหลือง", h_yc, a_yc, "int")
                        add_stat("redCards", "Red Cards", "ใบแดง", h_rc, a_rc, "int")
                i += 2
                continue
            i += 1

    extra_div = soup.find("div", id="team_stats_extra")
    if extra_div:
        for group in extra_div.find_all("div", recursive=False):
            cells = [_clean(c.get_text(" ", strip=True)) for c in group.find_all("div", recursive=False)]
            # Skip first 3 header cells [Home, '', Away], then read triples [home_val, label, away_val]
            idx = 3
            while idx + 2 < len(cells):
                hv = _to_int(cells[idx])
                lbl = cells[idx + 1].lower()
                av = _to_int(cells[idx + 2])
                if lbl in EXTRA_STAT_MAP:
                    k, len_en, len_th, fmt = EXTRA_STAT_MAP[lbl]
                    add_stat(k, len_en, len_th, hv, av, fmt)
                idx += 3

    # Fallback card totals from player tables if #team_stats cards block was empty
    if players and "yellowCards" not in seen_stat_keys:
        hy = sum(p.get("yellowCards") or 0 for p in players if p["team"] == "home")
        ay = sum(p.get("yellowCards") or 0 for p in players if p["team"] == "away")
        hr = sum(p.get("redCards") or 0 for p in players if p["team"] == "home")
        ar = sum(p.get("redCards") or 0 for p in players if p["team"] == "away")
        add_stat("yellowCards", "Yellow Cards", "ใบเหลือง", hy, ay, "int")
        add_stat("redCards", "Red Cards", "ใบแดง", hr, ar, "int")

    return {
        "venue": venue,
        "attendance": attendance,
        "referee": referee,
        "home": {
            "fbrefId": home_fid,
            "formation": home_form,
            "manager": home_manager,
            "xg": home_xg,
            "lineup": home_lineup,
            "bench": home_bench,
        },
        "away": {
            "fbrefId": away_fid,
            "formation": away_form,
            "manager": away_manager,
            "xg": away_xg,
            "lineup": away_lineup,
            "bench": away_bench,
        },
        "events": events,
        "stats": stats,
        "players": players,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Parse an FBref match HTML report and print summary/JSON.")
    parser.add_argument("html_path", help="Path to FBref match HTML file")
    parser.add_argument("--json", action="store_true", help="Print full parsed JSON")
    args = parser.parse_args()
    html = Path(args.html_path).read_text(encoding="utf-8", errors="replace")
    parsed = parse_fbref_match_html(html)
    if args.json:
        print(json.dumps(parsed, ensure_ascii=False, indent=2))
    else:
        print(
            json.dumps(
                {
                    "venue": parsed["venue"],
                    "attendance": parsed["attendance"],
                    "referee": parsed["referee"],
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
                    "players": len(parsed["players"]),
                },
                ensure_ascii=False,
                indent=2,
            )
        )


if __name__ == "__main__":
    main()
