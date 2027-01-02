# -*- coding: utf-8 -*-
"""La Liga Stats pipeline orchestrator & strict multi-season validation gate.

Usage:
  python scripts/refresh.py --season 2026-2027
  python scripts/refresh.py --phase2
  python scripts/refresh.py --validate-only
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_all import build_all
from build_basic_matches import collect_basic_matches
from fetch_fbref import fetch_historical_openfootball, fetch_season
from fetch_fbref_matches import fetch_fbref_matches
from fetch_fotmob_table import fetch_fotmob_table
from fetch_tactical import fetch_tactical
from fetch_understat import fetch_understat
from la_liga_config import (
    ALL_SEASONS,
    COVERAGE_FROM,
    DATA_DIR,
    LATEST_SEASON,
    PUBLIC_DATA_DIR,
    PUBLIC_DIR,
    PUBLIC_LOGOS_DIR,
    load_clubs,
    load_dotenv_local,
    env_flag,
)
from merge_fbref_matches import merge_fbref_matches
from merge_laliga_match import merge_laliga_matches
from merge_tactical import merge_tactical

FORBIDDEN_PATTERNS = [
    re.compile(r"\bPremier League\b", re.IGNORECASE),
    re.compile(r"\bMan Utd\b", re.IGNORECASE),
    re.compile(r"\bFA Cup\b", re.IGNORECASE),
    re.compile(r"\bEFL Cup\b", re.IGNORECASE),
    re.compile(r"\bCarabao Cup\b", re.IGNORECASE),
    re.compile(r"\beplstats\b", re.IGNORECASE),
]

FABRICATED_SOURCE_VALUES = {
    "model",
    "phase1_featured_model",
    "sofascore+model_passmap",
    "capology estimate",
    "estimated",
}

FABRICATED_TEXT_PATTERNS = [
    re.compile(r'"phase1_featured_model"', re.IGNORECASE),
    re.compile(r'"sofascore\+model_passmap"', re.IGNORECASE),
    re.compile(r'"Capology estimate"', re.IGNORECASE),
    re.compile(r'"source"\s*:\s*"model"', re.IGNORECASE),
    re.compile(r'"source"\s*:\s*"estimated"', re.IGNORECASE),
    re.compile(r'"wageSource"\s*:\s*"[^"]*estimate[^"]*"', re.IGNORECASE),
]


def _check_fabricated_sources(obj: Any, path: str, errors: list[str], limit: int = 25) -> None:
    if len(errors) >= limit:
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("source", "wageSource") and isinstance(v, str):
                if v.strip().lower() in FABRICATED_SOURCE_VALUES or "estimate" in v.strip().lower():
                    errors.append(f"Fabricated source marker at {path}.{k}: {v!r}")
            else:
                _check_fabricated_sources(v, f"{path}.{k}", errors, limit)
    elif isinstance(obj, list):
        for idx, v in enumerate(obj):
            _check_fabricated_sources(v, f"{path}[{idx}]", errors, limit)


def _check_float_precision(obj: Any, path: str, errors: list[str], limit: int = 25) -> None:
    if len(errors) >= limit:
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _check_float_precision(v, f"{path}.{k}", errors, limit)
    elif isinstance(obj, list):
        for idx, v in enumerate(obj):
            _check_float_precision(v, f"{path}[{idx}]", errors, limit)
    elif isinstance(obj, float):
        if round(obj, 2) != obj:
            errors.append(f"Float precision violation at {path}: {obj!r}")


def validate_all(season: str = LATEST_SEASON) -> tuple[bool, list[str], dict[str, Any]]:
    errors: list[str] = []
    stats: dict[str, Any] = {
        "jsonFilesChecked": 0,
        "seasonsChecked": 0,
        "clubDossiersChecked": 0,
        "matchDetailsChecked": 0,
        "logosChecked": 0,
    }

    # 1. Parse all JSON files under data/clubs.json, data/managers.json, public/data/**
    json_files: list[Path] = []
    for p in [DATA_DIR / "clubs.json", DATA_DIR / "managers.json"]:
        if p.exists():
            json_files.append(p)
        else:
            errors.append(f"Missing required registry file: {p}")

    if not PUBLIC_DATA_DIR.exists():
        errors.append(f"Missing public data directory: {PUBLIC_DATA_DIR}")
        return False, errors, stats

    public_jsons = sorted(PUBLIC_DATA_DIR.rglob("*.json"))
    json_files.extend(public_jsons)

    parsed_cache: dict[Path, Any] = {}
    for jf in json_files:
        try:
            raw_text = jf.read_text(encoding="utf-8")
            obj = json.loads(raw_text)
            parsed_cache[jf] = obj
            stats["jsonFilesChecked"] += 1
        except Exception as exc:
            errors.append(f"JSON parse error in {jf}: {exc}")
            continue

        if PUBLIC_DATA_DIR in jf.parents:
            for pat in FORBIDDEN_PATTERNS:
                m = pat.search(raw_text)
                if m:
                    errors.append(f"Forbidden string {m.group(0)!r} found in {jf}")

            rel = str(jf.relative_to(PUBLIC_DATA_DIR))
            for pat in FABRICATED_TEXT_PATTERNS:
                if m := pat.search(raw_text):
                    errors.append(f"Fabricated data marker {m.group(0)!r} found in {rel}")
            _check_fabricated_sources(obj, rel, errors)
            _check_float_precision(obj, rel, errors)

    # 2. Check manifest.json
    manifest_path = PUBLIC_DATA_DIR / "manifest.json"
    manifest = parsed_cache.get(manifest_path)
    manifest_seasons: list[str] = []
    if not isinstance(manifest, dict):
        errors.append("Missing or invalid public/data/manifest.json")
    else:
        if manifest.get("coverageFrom") != COVERAGE_FROM:
            errors.append(
                f"manifest.json coverageFrom={manifest.get('coverageFrom')!r}, expected {COVERAGE_FROM!r}"
            )
        if manifest.get("latestSeason") != season:
            errors.append(
                f"manifest.json latestSeason={manifest.get('latestSeason')!r}, expected {season!r}"
            )
        if manifest.get("currentSeasonClubs") != 20:
            errors.append(f"manifest.json currentSeasonClubs={manifest.get('currentSeasonClubs')}, expected 20")
        manifest_seasons = list(manifest.get("seasons") or [])
        if manifest.get("dataPhase") == 2 and len(manifest_seasons) < len(ALL_SEASONS):
            errors.append(f"Phase 2 manifest expected {len(ALL_SEASONS)} seasons, found {len(manifest_seasons)}")

    # 3. Check clubs registry + club dossiers + logos
    clubs = load_clubs()
    current_clubs = [c for c in clubs if c.get("inCurrentSeason")]
    if len(current_clubs) != 20:
        errors.append(f"Expected 20 current clubs in data/clubs.json, found {len(current_clubs)}")

    if not (PUBLIC_LOGOS_DIR / "laliga.svg").exists():
        errors.append("Missing public/logos/laliga.svg")
    else:
        stats["logosChecked"] += 1

    for c in clubs:
        slug = c["slug"]
        dossier_path = PUBLIC_DATA_DIR / "club" / f"{slug}.json"
        if dossier_path not in parsed_cache:
            errors.append(f"Missing club dossier: public/data/club/{slug}.json")
        else:
            stats["clubDossiersChecked"] += 1
            for m in parsed_cache[dossier_path].get("matches", []):
                opp_logo = m.get("opponentLogo") or ""
                if opp_logo.startswith("/") and not (PUBLIC_DIR / opp_logo.lstrip("/")).exists():
                    errors.append(f"Missing opponent logo in {slug} match {m.get('id')}: {opp_logo}")

        logo_rel = str(c.get("logo", "")).lstrip("/")
        logo_path = PUBLIC_DIR / logo_rel
        if not logo_rel or not logo_path.exists():
            errors.append(f"Missing club logo for {slug}: {logo_rel}")
        else:
            stats["logosChecked"] += 1

    # 4. Validate EVERY season listed in manifest (all 13 seasons in Phase 2!)
    seasons_to_check = manifest_seasons or [season]
    for s in seasons_to_check:
        league_path = PUBLIC_DATA_DIR / "league-mw" / f"{s}.json"
        league = parsed_cache.get(league_path)
        if not isinstance(league, dict):
            errors.append(f"Missing public/data/league-mw/{s}.json")
            continue
        stats["seasonsChecked"] += 1
        standings = league.get("standings", [])
        if len(standings) != 20:
            errors.append(f"Season {s}: expected 20 clubs in standings, found {len(standings)}")
        if len(league.get("fixtures", [])) < 380:
            errors.append(f"Season {s}: expected 380 La Liga fixtures, found {len(league.get('fixtures', []))}")
        if len(league.get("kpis", [])) < 8:
            errors.append(f"Season {s}: expected >=8 league KPIs, found {len(league.get('kpis', []))}")

        if s == season:
            standing_slugs = {r.get("slug") for r in standings}
            missing_curr = [c["slug"] for c in current_clubs if c["slug"] not in standing_slugs]
            if missing_curr:
                errors.append(f"Current clubs missing from {s} standings: {missing_curr}")
            played_ids = [f["id"] for f in league.get("fixtures", []) if f.get("status") == "played"]
            for pid in played_ids:
                mp = PUBLIC_DATA_DIR / "match" / f"{pid}.json"
                if mp not in parsed_cache:
                    errors.append(f"Missing match detail JSON for played match {pid}")
                else:
                    stats["matchDetailsChecked"] += 1

    # 5. Check required top-level datasets
    if parsed_cache.get(PUBLIC_DATA_DIR / "basic-matches.json") != collect_basic_matches():
        errors.append("basic-matches.json is out of date: run python scripts/build_basic_matches.py")
    for rel in [
        "clubs.json",
        "insights.json",
        "europe.json",
        f"players-compare/{season}.json",
        "clubs-compare.json",
    ]:
        p = PUBLIC_DATA_DIR / rel
        if p not in parsed_cache:
            errors.append(f"Missing required dataset: public/data/{rel}")

    insights = parsed_cache.get(PUBLIC_DATA_DIR / "insights.json")
    if isinstance(insights, dict):
        if insights.get("coverageFrom") != COVERAGE_FROM:
            errors.append(f"insights.json coverageFrom != {COVERAGE_FROM}")
        if not insights.get("storylines"):
            errors.append("insights.json has empty storylines")

    return len(errors) == 0, errors, stats


def main() -> None:
    load_dotenv_local()
    parser = argparse.ArgumentParser(description="La Liga Stats data pipeline refresh & validation gate.")
    parser.add_argument("--season", default=LATEST_SEASON, help="Target season (default: 2026-2027)")
    parser.add_argument("--phase2", action="store_true", help="Run Phase 2 historical backfill + multi-season build + validation (safe with tactical-data)")
    parser.add_argument("--validate-only", action="store_true", help="Run validation checks only")
    args = parser.parse_args()

    if args.phase2:
        print("=== [Phase 2 1/2] Backfilling 12 historical seasons (2014-2015..2025-2026) via OpenFootball ===")
        hist_summary = fetch_historical_openfootball(force=False)
        print(json.dumps(hist_summary, ensure_ascii=False, indent=2))

        print("=== [Phase 2 2/2] Building all 13 seasons + real 2026-27 FBref club integration ===")
        build_summary = build_all(args.season)
        print(json.dumps(build_summary, ensure_ascii=False, indent=2))
        fbm_summary = merge_fbref_matches(args.season)
        print("merge_fbref_matches:", json.dumps(fbm_summary, ensure_ascii=False))
        ll_summary = merge_laliga_matches(args.season)
        print("merge_laliga_match:", json.dumps(ll_summary, ensure_ascii=False))
        mg_summary = merge_tactical(args.season)
        print("merge_tactical:", json.dumps(mg_summary, ensure_ascii=False))
    elif not args.validate_only:
        print(f"=== [1/5] Fetching FBref / fallback raw data ({args.season}) ===")
        fb_summary = fetch_season(args.season)
        print(json.dumps(fb_summary, ensure_ascii=False))

        print(f"=== [2/5] Fetching Understat La_liga ({args.season}) ===")
        us_summary = fetch_understat(args.season)
        print(f"available={us_summary['available']} teams={len(us_summary['teams'])}")
        if not us_summary["available"]:
            fm_summary = fetch_fotmob_table(args.season)
            print(f"fotmob_table available={fm_summary['available']} teams={len(fm_summary['teams'])}")

        print(f"=== [3/7] Building all runtime JSON datasets & reconciling confirmed scores ({args.season}) ===")
        build_summary = build_all(args.season)
        print(json.dumps(build_summary, ensure_ascii=False))

        if env_flag("FIRECRAWL_API_KEY"):
            print(f"=== [4/7] Retrying missing FBref match reports ({args.season}) ===")
            fb_fetch_summary = fetch_fbref_matches(args.season, limit=25, delay=2.0)
            print(json.dumps(fb_fetch_summary, ensure_ascii=False))
        else:
            print(f"=== [4/7] Skipping FBref report fetch (FIRECRAWL_API_KEY unavailable) ===")

        print(f"=== [5/7] Retrying tactical/xG match details ({args.season}) ===")
        tc_summary = fetch_tactical(args.season)
        print(f"played={tc_summary['playedMatches']} mapped={tc_summary['mappedMatches']}")

        print(f"=== [6/7] Merging cached FBref match reports ({args.season}) ===")
        fbm_summary = merge_fbref_matches(args.season)
        print(json.dumps(fbm_summary, ensure_ascii=False))

        print(f"=== [6b/7] Merging LALIGA.com Opta match payloads ({args.season}) ===")
        ll_summary = merge_laliga_matches(args.season)
        print(json.dumps(ll_summary, ensure_ascii=False))

        print(f"=== [7/7] Merging external tactical overlays ({args.season}) ===")
        mg_summary = merge_tactical(args.season)
        print(json.dumps(mg_summary, ensure_ascii=False))

    print(f"=== VALIDATION GATE ({args.season}) ===")
    ok, errors, stats = validate_all(args.season)
    print(json.dumps({"ok": ok, "stats": stats, "errorCount": len(errors)}, ensure_ascii=False, indent=2))
    if not ok:
        for e in errors:
            print("ERROR:", e)
        sys.exit(1)
    print("ALL VALIDATION CHECKS PASSED 100%.")


if __name__ == "__main__":
    main()
