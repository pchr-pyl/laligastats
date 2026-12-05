# -*- coding: utf-8 -*-
"""Merge WhoScored + FotMob + structured model tactical payloads into public/data/match/<id>.json.

Supports:
- Combined `whoscored+fotmob`, WhoScored-only, FotMob-only, and transparent `model` fallback envelopes.
- Merging `passNetwork`, `shots`, `xgFlow`, `momentum`, `defensiveActions`, `territory`,
  `fieldTilt`, `passAcc`, `boxTouches`, `duelsWon`, `dribbles` into `match.tactical`.
- Idempotently enriching `match.stats` with bilingual EN/TH tactical comparison bars
  (`fieldTilt`, `boxTouches`, `duelsWon`, `dribbles`, `ppda`).
- Strict 2-decimal precision (`round2` / `sanitize_numbers`) with integers preserved as integers.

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
    write_json,
)

TACTICAL_FIELDS = (
    "passNetwork",
    "shots",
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

STAT_DEFINITIONS: dict[str, tuple[str, str, str]] = {
    "fieldTilt": ("Field Tilt", "ความกดดันแดนบน (Field Tilt)", "percent"),
    "boxTouches": ("Touches in Box", "สัมผัสบอลในกรอบเขตโทษ", "int"),
    "duelsWon": ("Duels Won", "ชนะการดวล", "int"),
    "dribbles": ("Successful Dribbles", "เลี้ยงผ่านสำเร็จ", "int"),
    "ppda": ("PPDA (Pressing Intensity)", "ความเข้มข้นการเพรสซิ่ง (PPDA)", "decimal"),
    "passPct": ("Pass Accuracy", "ความแม่นยำการจ่ายบอล", "percent"),
}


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
    """Extract normalized tactical fields supporting unified, WhoScored-only, and FotMob-only files."""
    ws = raw_tact.get("whoscored") if isinstance(raw_tact.get("whoscored"), dict) else None
    fm = raw_tact.get("fotmob") if isinstance(raw_tact.get("fotmob"), dict) else None
    unified = raw_tact.get("tactical") if isinstance(raw_tact.get("tactical"), dict) else None

    if not unified and not ws and not fm:
        return None, None

    merged: dict[str, Any] = {}
    if unified:
        for k in TACTICAL_FIELDS:
            if k in unified and unified[k] is not None:
                merged[k] = unified[k]

    if ws:
        for k in TACTICAL_FIELDS + ("ppda", "zones", "heatmap"):
            if k in ws and ws[k] is not None:
                merged[k] = ws[k]

    if fm:
        for k in TACTICAL_FIELDS + ("shotMap",):
            if k in fm and fm[k] is not None:
                merged[k] = fm[k]

    if not merged:
        return None, None

    if ws and fm:
        source = "whoscored+fotmob"
    elif ws:
        source = "whoscored"
    elif fm:
        source = "fotmob"
    else:
        source = str(
            (unified or {}).get("source")
            or raw_tact.get("source")
            or "model"
        )

    return merged, source


def merge_tactical(season: str = LATEST_SEASON) -> dict[str, Any]:
    tactical_dir = RAW_DIR / season / "tactical"
    match_dir = PUBLIC_DATA_DIR / "match"
    merged_count = 0
    skipped_count = 0
    source_counts: dict[str, int] = {}

    if not tactical_dir.exists() or not match_dir.exists():
        return {
            "season": season,
            "merged": 0,
            "skipped": 0,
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
            skipped_count += 1
            continue

        tactical = match_data.get("tactical") if isinstance(match_data.get("tactical"), dict) else {}
        has_model_passmap = (
            isinstance(tactical.get("passNetwork"), dict)
            and "passNetwork" not in extracted
        )
        tactical["available"] = True
        tactical["source"] = f"{source}+model_passmap" if has_model_passmap else source
        for k, v in extracted.items():
            tactical[k] = v

        match_data["tactical"] = sanitize_numbers(tactical)

        # Enrich match.stats with bilingual tactical split bars (idempotent upsert)
        stats = match_data.get("stats") if isinstance(match_data.get("stats"), list) else []
        if isinstance(tactical.get("fieldTilt"), dict):
            _upsert_stat(stats, "fieldTilt", tactical["fieldTilt"].get("home"), tactical["fieldTilt"].get("away"))
        if isinstance(tactical.get("passAcc"), dict):
            # Only fill passPct if missing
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

        # Only set top-level headline xG from live external feeds (never silently fabricate from model)
        if source in ("fotmob", "whoscored", "whoscored+fotmob"):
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

    return {
        "season": season,
        "merged": merged_count,
        "skipped": skipped_count,
        "sources": source_counts,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge tactical data into public/data/match JSONs.")
    parser.add_argument("--season", default=LATEST_SEASON, help="Target season (default: 2026-2027)")
    args = parser.parse_args()
    res = merge_tactical(args.season)
    print(
        f"[merge_tactical] season={res['season']} merged={res['merged']} "
        f"skipped={res['skipped']} sources={json.dumps(res['sources'])}"
    )


if __name__ == "__main__":
    main()
