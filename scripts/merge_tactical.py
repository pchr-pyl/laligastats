# -*- coding: utf-8 -*-
"""Merge ONLY real fetched tactical payloads (Sofascore / FotMob / WhoScored) into public/data/match/<id>.json.

Data-integrity rules:
- NEVER fabricate or fall back to model/estimated/RNG tactical data.
- Rejects any raw file whose source is `model`, `phase1_featured_model`, `estimated`,
  or `sofascore+model_passmap`.
- Skips empty envelopes (no real non-empty tactical fields) and leaves `tactical: null`.
- If a real tactical payload lacks a pitch network, uses the official UEFA passing distribution
  when cached. Otherwise `passNetwork` remains null.
- Idempotently enriches `match.stats` with bilingual EN/TH tactical comparison bars when
  real values are present, preserving strict 2-decimal precision (`round2`) and exact integers.

Usage:
  python scripts/merge_tactical.py --season 2026-2027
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
    round2,
    sanitize_numbers,
    strip_accents,
    write_json,
)

TACTICAL_FIELDS = (
    "passNetwork",
    "shots",
    "xg",
    "xgFlow",
    "momentum",
    "defensiveActions",
    "territory",
    "fieldTilt",
    "passAcc",
    "boxTouches",
    "duelsWon",
    "dribbles",
)

ALLOWED_REAL_SOURCES = {
    "sofascore",
    "fotmob",
    "whoscored",
    "whoscored+fotmob",
    "sofascore+fotmob",
    "sofascore+whoscored",
}

FORBIDDEN_SOURCE_TOKENS = (
    "model",
    "estimated",
    "capology",
    "sample",
    "synthetic",
)

STAT_DEFINITIONS: dict[str, tuple[str, str, str]] = {
    "fieldTilt": ("Field Tilt", "ความกดดันแดนบน (Field Tilt)", "percent"),
    "boxTouches": ("Touches in Box", "สัมผัสบอลในกรอบเขตโทษ", "int"),
    "duelsWon": ("Duels Won", "ชนะการดวล", "int"),
    "dribbles": ("Successful Dribbles", "เลี้ยงผ่านสำเร็จ", "int"),
    "ppda": ("PPDA (Pressing Intensity)", "ความเข้มข้นการเพรสซิ่ง (PPDA)", "decimal"),
    "passPct": ("Pass Accuracy", "ความแม่นยำการจ่ายบอล", "percent"),
}


def _is_real_source(source: str | None) -> bool:
    if not source:
        return False
    low = source.strip().lower()
    if any(tok in low for tok in FORBIDDEN_SOURCE_TOKENS):
        return False
    return low in ALLOWED_REAL_SOURCES


def _is_non_empty(val: Any) -> bool:
    if val is None:
        return False
    if isinstance(val, (list, dict, str)):
        return len(val) > 0
    return True


def _person_key(name: Any) -> str:
    return "".join(ch for ch in strip_accents(str(name or "")).lower() if ch.isalnum())


def _mark_own_goal_shots(shots: Any, events: Any) -> Any:
    if not isinstance(shots, list) or not shots:
        return shots
    og_events = [
        e for e in (events or [])
        if isinstance(e, dict) and e.get("type") == "own_goal"
    ]
    if not og_events:
        return shots
    exact = {
        (str(e.get("team") or ""), _person_key(e.get("player")), int(e.get("minute") or 0))
        for e in og_events
    }
    marked = []
    for shot in shots:
        if not isinstance(shot, dict):
            marked.append(shot)
            continue
        minute = int(shot.get("minute") or 0)
        key = (str(shot.get("team") or ""), _person_key(shot.get("player")), minute)
        is_og = key in exact or (
            shot.get("outcome") == "goal"
            and any(
                str(e.get("team") or "") == key[0]
                and _person_key(e.get("player")) == key[1]
                and abs(int(e.get("minute") or 0) - minute) <= 1
                for e in og_events
            )
        )
        marked.append({**shot, "ownGoal": True} if is_og else shot)
    return marked


def _upsert_stat(
    stats: list[dict[str, Any]],
    key: str,
    home_val: int | float | None,
    away_val: int | float | None,
) -> None:
    if home_val is None or away_val is None:
        return
    label_en, label_th, fmt = STAT_DEFINITIONS[key]
    if fmt == "int":
        hv: int | float = int(round(home_val))
        av: int | float = int(round(away_val))
    else:
        hv = round2(float(home_val))
        av = round2(float(away_val))

    for row in stats:
        if str(row.get("key") or "") == key:
            row["home"] = hv
            row["away"] = av
            row["format"] = fmt
            return

    stats.append(
        {
            "key": key,
            "labelEn": label_en,
            "labelTh": label_th,
            "home": hv,
            "away": av,
            "format": fmt,
        }
    )


def _extract_tactical_payload(raw_tact: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None]:
    """Extract ONLY real fetched tactical fields (Sofascore / WhoScored / FotMob)."""
    ws = raw_tact.get("whoscored") if isinstance(raw_tact.get("whoscored"), dict) else None
    fm = raw_tact.get("fotmob") if isinstance(raw_tact.get("fotmob"), dict) else None
    unified = raw_tact.get("tactical") if isinstance(raw_tact.get("tactical"), dict) else None

    if not unified and not ws and not fm:
        return None, None

    if ws and fm:
        source = "whoscored+fotmob"
    elif ws:
        source = "whoscored"
    elif fm:
        source = "fotmob"
    else:
        raw_src = (unified or {}).get("source") or raw_tact.get("source")
        source = str(raw_src).strip().lower() if raw_src else None

    if not _is_real_source(source):
        return None, None

    merged: dict[str, Any] = {}
    if unified:
        for k in TACTICAL_FIELDS:
            if _is_non_empty(unified.get(k)):
                merged[k] = unified[k]

    if ws:
        for k in TACTICAL_FIELDS + ("ppda", "zones", "heatmap"):
            if _is_non_empty(ws.get(k)):
                merged[k] = ws[k]

    if fm:
        for k in TACTICAL_FIELDS + ("shotMap",):
            if _is_non_empty(fm.get(k)):
                merged[k] = fm[k]

    uefa_network = raw_tact.get("uefaPassNetwork")
    if not merged.get("passNetwork") and isinstance(uefa_network, dict):
        merged["passNetwork"] = uefa_network

    if not merged:
        return None, None

    return merged, source


def sync_fotmob_xg(row, pair):
    """Display-only team totals. Never feed these into season aggregates."""
    if pair is None:
        return row.pop("fotmobXg", None) is not None
    if row.get("fotmobXg") == pair:
        return False
    row["fotmobXg"] = pair
    return True


def merge_tactical(season: str = LATEST_SEASON) -> dict[str, Any]:
    tactical_dir = RAW_DIR / season / "tactical"
    match_dir = PUBLIC_DATA_DIR / "match"
    merged_count = 0
    skipped_count = 0
    cleared_count = 0
    source_counts: dict[str, int] = {}
    europe_tactical_by_club: dict[str, set[str]] = {}

    if not tactical_dir.exists() or not match_dir.exists():
        return {
            "season": season,
            "merged": 0,
            "skipped": 0,
            "cleared": 0,
            "sources": source_counts,
        }

    for tf in sorted(tactical_dir.glob("*.json")):
        if tf.name == "tactical_index.json":
            continue
        mid = tf.stem
        target = match_dir / f"{mid}.json"
        if not target.exists():
            skipped_count += 1
            continue

        raw_tact = json.loads(tf.read_text(encoding="utf-8"))
        match_data = json.loads(target.read_text(encoding="utf-8"))

        extracted, source = _extract_tactical_payload(raw_tact)
        if not extracted or not source:
            # Clear any stale/fabricated tactical block if present
            existing_tact = match_data.get("tactical")
            if isinstance(existing_tact, dict) and not _is_real_source(existing_tact.get("source")):
                match_data["tactical"] = None
                if isinstance(match_data.get("provenance"), dict):
                    match_data["provenance"]["tactical"] = None
                write_json(target, match_data)
                cleared_count += 1
            skipped_count += 1
            continue

        events = match_data.get("events") if isinstance(match_data.get("events"), list) else []
        if isinstance(extracted.get("shots"), list):
            extracted["shots"] = _mark_own_goal_shots(extracted["shots"], events)

        # Build clean tactical payload strictly from real fetched fields (never retain stale model passmaps)
        tactical: dict[str, Any] = {
            "available": True,
            "source": source,
            "passNetwork": extracted.get("passNetwork", None),
            "shots": extracted.get("shots", None),
            "xgFlow": extracted.get("xgFlow", None),
            "momentum": extracted.get("momentum", None),
        }
        for k, v in extracted.items():
            if k not in tactical:
                tactical[k] = v

        match_data["tactical"] = sanitize_numbers(tactical)

        if isinstance(match_data.get("provenance"), dict):
            match_data["provenance"]["tactical"] = source
            if source == "fotmob" and isinstance(tactical.get("xg"), dict):
                match_data["provenance"]["xg"] = "fotmob"
                source_url = raw_tact.get("sourceUrl")
                if source_url:
                    match_data.setdefault("sources", {})["fotmob"] = source_url

        # Enrich match.stats with real bilingual tactical split bars when present
        stats = match_data.get("stats") if isinstance(match_data.get("stats"), list) else []
        if isinstance(tactical.get("fieldTilt"), dict):
            _upsert_stat(stats, "fieldTilt", tactical["fieldTilt"].get("home"), tactical["fieldTilt"].get("away"))
        if isinstance(tactical.get("passAcc"), dict):
            if not any(str(s.get("key") or "") == "passPct" for s in stats):
                _upsert_stat(stats, "passPct", tactical["passAcc"].get("home"), tactical["passAcc"].get("away"))
        if isinstance(tactical.get("boxTouches"), dict):
            _upsert_stat(stats, "boxTouches", tactical["boxTouches"].get("home"), tactical["boxTouches"].get("away"))
        if isinstance(tactical.get("duelsWon"), dict):
            _upsert_stat(stats, "duelsWon", tactical["duelsWon"].get("home"), tactical["duelsWon"].get("away"))
        if isinstance(tactical.get("dribbles"), dict):
            _upsert_stat(stats, "dribbles", tactical["dribbles"].get("home"), tactical["dribbles"].get("away"))
        if isinstance(tactical.get("defensiveActions"), dict):
            h_def = tactical["defensiveActions"].get("home") or {}
            a_def = tactical["defensiveActions"].get("away") or {}
            if h_def.get("ppda") is not None and a_def.get("ppda") is not None:
                _upsert_stat(stats, "ppda", h_def.get("ppda"), a_def.get("ppda"))
        match_data["stats"] = sanitize_numbers(stats)

        # Use the provider's aggregate xG for headlines; rounded shot xG can sum
        # to a different hundredth than FotMob's own full-precision aggregate.
        xg_total = tactical.get("xg")
        if isinstance(xg_total, dict):
            for side in ("home", "away"):
                if xg_total.get(side) is not None:
                    match_data[side]["xg"] = round2(float(xg_total[side]))

        # Fall back to the last real xG-flow point when no provider aggregate exists.
        xg_flow = tactical.get("xgFlow")
        if isinstance(xg_flow, list) and xg_flow:
            last_pt = xg_flow[-1]
            if (match_data.get("home") or {}).get("xg") is None and last_pt.get("homeXg") is not None:
                match_data["home"]["xg"] = round2(float(last_pt["homeXg"]))
            if (match_data.get("away") or {}).get("xg") is None and last_pt.get("awayXg") is not None:
                match_data["away"]["xg"] = round2(float(last_pt["awayXg"]))

        write_json(target, match_data)
        merged_count += 1
        source_counts[source] = source_counts.get(source, 0) + 1
        if match_data.get("compGroup") in ("europe", "copa_del_rey"):
            for side in ("home", "away"):
                slug = match_data[side]["slug"]
                europe_tactical_by_club.setdefault(slug, set()).add(mid)

    for slug, match_ids in europe_tactical_by_club.items():
        dossier_path = PUBLIC_DATA_DIR / "club" / f"{slug}.json"
        if not dossier_path.exists():
            continue
        dossier = json.loads(dossier_path.read_text(encoding="utf-8"))
        changed = False
        for match in dossier["matches"]:
            if match["id"] in match_ids and not match.get("hasTactical"):
                match["hasTactical"] = True
                changed = True
        if changed:
            write_json(dossier_path, dossier)

    # Keep both fixture views in sync with the reports opened by the match cards.
    league_path = PUBLIC_DATA_DIR / "league-mw" / f"{season}.json"
    if league_path.exists():
        league = json.loads(league_path.read_text(encoding="utf-8"))
        tactical_ids = set()
        totals = {}
        clubs = set()
        for f in league.get("fixtures", []):
            mid = f["id"]
            report = match_dir / f"{mid}.json"
            clubs.update((f["homeSlug"], f["awaySlug"]))
            if not f.get("hasDetail") or not report.exists():
                continue
            data = json.loads(report.read_text(encoding="utf-8"))
            if _is_real_source((data.get("tactical") or {}).get("source")):
                tactical_ids.add(mid)
            if (f.get("status") == "played"
                    and (data.get("provenance") or {}).get("xg") == "fotmob"
                    and (data.get("sources") or {}).get("fotmob")):
                pair = {side: data[side].get("xg") for side in ("home", "away")}
                if all(type(v) in (float, int) and v >= 0 for v in pair.values()):
                    totals[mid] = pair

        for slug in clubs:
            path = PUBLIC_DATA_DIR / "club" / f"{slug}.json"
            if not path.exists():
                continue
            dossier = json.loads(path.read_text(encoding="utf-8"))
            changed = False
            for row in dossier["matches"]:
                if row.get("season") == season and row.get("compGroup") == "laliga":
                    changed |= sync_fotmob_xg(row, totals.get(row["id"]))
            if changed:
                write_json(path, dossier)

        fixture_views = [league.get("fixtures", [])]
        fixture_views.extend(week.get("matches", []) for week in league.get("matchweeks", {}).values())
        changed = False
        for fixtures in fixture_views:
            for fixture in fixtures:
                changed |= sync_fotmob_xg(fixture, totals.get(fixture["id"]))
                available = fixture.get("id") in tactical_ids
                if fixture.get("hasTactical") != available:
                    fixture["hasTactical"] = available
                    changed = True
        if changed:
            write_json(league_path, league)

    return {
        "season": season,
        "merged": merged_count,
        "skipped": skipped_count,
        "cleared": cleared_count,
        "sources": source_counts,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge real tactical data into public/data/match JSONs.")
    parser.add_argument("--season", default=LATEST_SEASON, help="Target season (default: 2026-2027)")
    args = parser.parse_args()
    res = merge_tactical(args.season)
    print(
        f"[merge_tactical] season={res['season']} merged={res['merged']} "
        f"skipped={res['skipped']} cleared={res['cleared']} sources={json.dumps(res['sources'])}"
    )


if __name__ == "__main__":
    main()
