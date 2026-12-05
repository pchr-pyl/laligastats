# -*- coding: utf-8 -*-
"""Fetch Understat La_liga xG / xGA / xPTS data with graceful null fallback when blocked.

Usage:
  python scripts/fetch_understat.py --season 2026-2027
"""
from __future__ import annotations

import argparse
import codecs
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import LATEST_SEASON, RAW_DIR, norm_name, round2, write_json

UNDERSTAT_URL_TMPL = "https://understat.com/league/La_liga/{start_year}"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


def _extract_json_var(html: str, var_name: str) -> Any | None:
    m = re.search(rf"var\s+{re.escape(var_name)}\s*=\s*JSON\.parse\('([^']+)'\)", html)
    if not m:
        return None
    try:
        decoded = codecs.decode(m.group(1), "unicode_escape")
        return json.loads(decoded)
    except Exception:
        return None


def fetch_understat(season: str) -> dict[str, Any]:
    start_year = season.split("-")[0]
    url = UNDERSTAT_URL_TMPL.format(start_year=start_year)
    out_dir = RAW_DIR / season
    out_dir.mkdir(parents=True, exist_ok=True)

    result: dict[str, Any] = {
        "season": season,
        "league": "La_liga",
        "url": url,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "available": False,
        "source": None,
        "teams": {},
        "matches": [],
    }

    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as resp:
            html = resp.read().decode("utf-8", errors="replace")
        teams_raw = _extract_json_var(html, "teamsData")
        dates_raw = _extract_json_var(html, "datesData")
        if isinstance(teams_raw, dict) and teams_raw:
            teams_out: dict[str, Any] = {}
            for _tid, tdata in teams_raw.items():
                title = tdata.get("title", "")
                slug = norm_name(title)
                hist = tdata.get("history") or []
                xg = sum(float(h.get("xG", 0) or 0) for h in hist)
                xga = sum(float(h.get("xGA", 0) or 0) for h in hist)
                xpts = sum(float(h.get("xpts", 0) or 0) for h in hist)
                teams_out[slug] = {
                    "slug": slug,
                    "understatName": title,
                    "matches": len(hist),
                    "xG": round2(xg),
                    "xGA": round2(xga),
                    "xGD": round2(xg - xga),
                    "xPTS": round2(xpts),
                }
            result["available"] = True
            result["source"] = "understat"
            result["teams"] = teams_out
        if isinstance(dates_raw, list) and dates_raw:
            matches_out = []
            for m in dates_raw:
                h_slug = norm_name((m.get("h") or {}).get("title", ""))
                a_slug = norm_name((m.get("a") or {}).get("title", ""))
                xg_h = (m.get("xG") or {}).get("h")
                xg_a = (m.get("xG") or {}).get("a")
                matches_out.append(
                    {
                        "id": m.get("id"),
                        "date": str(m.get("datetime", ""))[:10],
                        "homeSlug": h_slug,
                        "awaySlug": a_slug,
                        "homeXg": round2(float(xg_h)) if xg_h not in (None, "") else None,
                        "awayXg": round2(float(xg_a)) if xg_a not in (None, "") else None,
                    }
                )
            result["matches"] = matches_out
    except Exception as exc:
        # Graceful null fallback when Understat blocks requests or is unavailable
        result["available"] = False
        result["source"] = None
        result["note"] = f"Understat unavailable ({exc.__class__.__name__}); xG falls back to null."

    write_json(out_dir / "understat.json", result)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch Understat La_liga xG data.")
    parser.add_argument("--season", default=LATEST_SEASON)
    args = parser.parse_args()
    res = fetch_understat(args.season)
    print(
        f"[fetch_understat] season={res['season']} available={res['available']} "
        f"teams={len(res['teams'])} matches={len(res['matches'])}"
    )


if __name__ == "__main__":
    main()
