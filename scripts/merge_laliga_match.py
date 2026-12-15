# -*- coding: utf-8 -*-
"""Merge parsed LALIGA.com (Opta) match payloads into public/data/match/<id>.json.

Used for played matches whose FBref report is not yet populated upstream.
PRESERVES real FBref data when present: a match is skipped when its detail JSON
already carries non-empty FBref `events` (provenance.events == "fbref").
Preserves existing `tactical` payloads (e.g. Sofascore) untouched.

Raw inputs live in `data/raw/laliga_matches/{season}/{matchId}.json` (saved
laliga.com `__NEXT_DATA__` scrape or `{"rawHtml": ...}` Firecrawl dump).

Usage:
  python -X utf8 scripts/merge_laliga_match.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
    PUBLIC_DATA_DIR,
    RAW_DIR,
    load_clubs,
    sanitize_numbers,
    write_json,
)
from parse_laliga_match import load_nextdata, parse_laliga_match

SOURCE_TAG = "laliga"


def _squad_positions(club_slug: str, season: str) -> dict[str, str]:
    """name(lower) -> FBref position from club squad stats (real data)."""
    path = RAW_DIR / "clubs" / club_slug / season / "players.json"
    if not path.exists():
        # clubs raw dir uses fbrefSlug casing; try slug variants handled by caller
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {}
    out: dict[str, str] = {}
    for block in data.values():
        for row in block.get("rows") or []:
            cells = row if isinstance(row, list) else []
            texts = [c.get("text", "") if isinstance(c, dict) else str(c) for c in cells]
            if len(texts) < 3:
                continue
            name = texts[0].strip()
            pos = texts[2].strip()
            if not name or not pos:
                continue
            pos = pos.split(",")[0].strip()
            out.setdefault(name.lower(), pos)
    # expose unique-surname fallback for FBref display names like "Iglesias"
    surname_counts: dict[str, int] = {}
    surname_pos: dict[str, str] = {}
    for name, pos in out.items():
        surname = name.split()[-1]
        surname_counts[surname] = surname_counts.get(surname, 0) + 1
        surname_pos[surname] = pos
    out["__surnames__"] = {s: p for s, p in surname_pos.items() if surname_counts.get(s) == 1}
    return out


def merge_laliga_matches(season: str = LATEST_SEASON) -> dict[str, Any]:
    src_dir = RAW_DIR / "laliga_matches" / season
    match_dir = PUBLIC_DATA_DIR / "match"
    if not src_dir.exists() or not match_dir.exists():
        return {"season": season, "merged": 0, "skippedFbref": 0, "skippedMissing": 0}

    clubs = load_clubs()
    merged = skipped_fbref = skipped_missing = 0

    for src in sorted(src_dir.glob("*.json")):
        mid = src.stem
        target = match_dir / f"{mid}.json"
        if not target.exists():
            skipped_missing += 1
            continue

        match_data = json.loads(target.read_text(encoding="utf-8"))
        prov = match_data.get("provenance") if isinstance(match_data.get("provenance"), dict) else {}
        # Prefer FBref when upstream has populated the report.
        if prov.get("events") == "fbref" and match_data.get("events"):
            skipped_fbref += 1
            continue

        try:
            match_obj, pp = load_nextdata(src)
            parsed = parse_laliga_match(match_obj, pp)
        except Exception as exc:
            print(f"[merge_laliga_match] parse error {mid}: {exc}")
            skipped_missing += 1
            continue

        # Resolve squad positions for lineup/player positions.
        # laliga.com team ids differ from FBref squad ids -> map via match_data slugs.
        pos_maps: dict[str, dict[str, str]] = {}
        for side in ("home", "away"):
            slug = (match_data.get(side) or {}).get("slug")
            if slug:
                # club raw dirs are keyed by fbrefSlug; find matching clubs.json entry
                club = next((c for c in clubs if c.get("slug") == slug), None)
                raw_slug = (club or {}).get("fbrefSlug") or slug
                pos_maps[side] = _squad_positions(raw_slug, season)

        def apply_positions(people: list[dict[str, Any]], side: str) -> None:
            pmap = pos_maps.get(side) or {}
            surnames = pmap.get("__surnames__") or {}
            for p in people:
                name = str(p.get("name") or "")
                pos = pmap.get(name.lower()) or surnames.get(name.split()[-1].lower() if name.split() else "")
                if pos:
                    p["position"] = pos

        for side in ("home", "away"):
            apply_positions(parsed[side]["lineup"], side)
            apply_positions(parsed[side]["bench"], side)

        result_url = pp.get("officialResultSource")
        confirmed_result = (
            result_url
            and match_obj.get("status") == "FullTime"
            and str(match_obj.get("date", ""))[:10] == match_data.get("date")
            and all(match_obj.get(f"{side}_score") == match_data[side]["goals"] for side in ("home", "away"))
        )
        supplement = (pp.get("fotmobSupplement") or {}) if confirmed_result else {}
        opta_crosses = (pp.get("optaCrosses") or {}) if confirmed_result else {}
        used_opta = False
        fotmob_players = supplement.get("players") or {}
        fbref_supplement = (pp.get("fbrefPlayerSupplement") or {}) if confirmed_result else {}
        fbref_url = fbref_supplement.get("url")
        fbref_players = (fbref_supplement.get("players") or {}) if fbref_url else {}
        used_fbref = False
        for side in ("home", "away"):
            roster = fotmob_players.get(side, {})
            for person in parsed[side]["lineup"] + parsed[side]["bench"]:
                position = roster.get(str(person.get("number")), {}).get("position")
                if position:
                    person["position"] = position

        # Build players[] rows for players who actually appeared
        players: list[dict[str, Any]] = []
        for side in ("home", "away"):
            for p in parsed[side]["lineup"] + parsed[side]["bench"]:
                in_min = p.get("subbedInMin")
                out_min = p.get("subbedOutMin")
                if in_min is None and out_min is None and not p.get("goals") and not p.get("assists"):
                    # starters who played full match have neither sub marker
                    if p in parsed[side]["lineup"]:
                        minutes = 90
                    else:
                        minutes = 0
                elif in_min is not None:
                    minutes = max(0, 90 - int(in_min) + 1)
                else:
                    minutes = max(0, int(out_min) - 1) if out_min is not None else 90
                if minutes <= 0 and in_min is None:
                    continue
                gm = {"goals": p.get("goals") or 0, "assists": p.get("assists") or 0}
                players.append(
                    {
                        "team": side,
                        "name": p["name"],
                        "number": p.get("number"),
                        "position": p.get("position") or "MF",
                        "minutes": minutes,
                        "goals": gm["goals"],
                        "assists": gm["assists"],
                        "pk": None,
                        "pkAtt": None,
                        "shots": None,
                        "sot": None,
                        "yellowCards": 1 if p.get("yellowCard") else 0,
                        "redCards": 1 if p.get("redCard") else 0,
                        "fouls": None,
                        "fouled": None,
                        "offsides": None,
                        "crosses": None,
                        "tacklesWon": None,
                        "tackles": None,
                        "interceptions": None,
                        "ownGoals": None,
                        "pkWon": None,
                        "pkCon": None,
                        "xg": None,
                        "xa": None,
                        "keyPasses": None,
                        "passes": None,
                        "passPct": None,
                        "rating": None,
                    }
                )
                player_stats = fotmob_players.get(side, {}).get(str(p.get("number")), {}).get("stats")
                if player_stats:
                    players[-1].update(player_stats)
                crosses = opta_crosses.get(side, {}).get(str(p.get("number")))
                if (opta_crosses.get("url") and players[-1]["crosses"] is None
                        and type(crosses) is int and crosses >= 0):
                    players[-1]["crosses"] = crosses
                    used_opta = True
                backfill = fbref_players.get(side, {}).get(str(p.get("number")), {})
                for key in ("pk", "pkAtt", "shots", "sot", "fouled", "offsides", "crosses",
                            "tacklesWon", "ownGoals", "pkWon", "pkCon"):
                    value = backfill.get(key)
                    if players[-1][key] is None and type(value) is int and value >= 0:
                        players[-1][key] = value
                        used_fbref = True

        for side in ("home", "away"):
            m_side = match_data.get(side) or {}
            p_side = parsed[side]
            if p_side.get("formation"):
                m_side["formation"] = p_side["formation"]
            if p_side.get("manager"):
                m_side["manager"] = p_side["manager"]
            if p_side.get("lineup"):
                m_side["lineup"] = p_side["lineup"]
            if p_side.get("bench"):
                m_side["bench"] = p_side["bench"]
            expected_goals = (supplement.get("expectedGoals") or {}).get(side)
            if expected_goals is not None:
                m_side["xg"] = expected_goals
            match_data[side] = m_side

        if parsed.get("venue"):
            match_data["venue"] = parsed["venue"]
        if parsed.get("attendance") is not None:
            match_data["attendance"] = parsed["attendance"]

        if parsed.get("events"):
            match_data["events"] = parsed["events"]
        if parsed.get("stats"):
            match_data["stats"] = parsed["stats"]
        if players:
            match_data["players"] = players

        prov = match_data.get("provenance") if isinstance(match_data.get("provenance"), dict) else {}
        if parsed.get("events"):
            prov["events"] = SOURCE_TAG
        if parsed.get("stats"):
            prov["stats"] = SOURCE_TAG
        if parsed["home"].get("lineup") or parsed["away"].get("lineup"):
            prov["lineups"] = SOURCE_TAG
        if players:
            prov["players"] = "laliga+fotmob" if fotmob_players else SOURCE_TAG
            if used_opta:
                prov["players"] += "+opta"
                match_data.setdefault("sources", {})["opta"] = opta_crosses["url"]
            if used_fbref:
                prov["players"] += "+fbref"
                match_data.setdefault("sources", {})["fbref"] = fbref_url
        if parsed["home"].get("formation") or parsed["away"].get("formation"):
            prov["formation"] = SOURCE_TAG
        if confirmed_result:
            prov["score"] = SOURCE_TAG
            match_data.setdefault("sources", {})["laliga"] = result_url
        if supplement.get("url"):
            match_data.setdefault("sources", {})["fotmob"] = supplement["url"]
        if supplement.get("expectedGoals"):
            prov["xg"] = "fotmob"
        match_data["provenance"] = prov

        # Preserve existing real tactical payload
        write_json(target, sanitize_numbers(match_data))
        merged += 1

    return {
        "season": season,
        "merged": merged,
        "skippedFbref": skipped_fbref,
        "skippedMissing": skipped_missing,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge LALIGA.com Opta match payloads into match JSONs.")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    print(json.dumps(merge_laliga_matches(args.season), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
