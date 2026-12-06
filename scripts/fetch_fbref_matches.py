# -*- coding: utf-8 -*-
"""Resumable, rate-limited Firecrawl fetcher for played FBref La Liga match reports.

Always uses Firecrawl `formats: ["rawHtml"]` and `maxAge: 0` with `FIRECRAWL_API_KEY`
auto-loaded from `.env.local`. Skips valid cached HTML files in `data/raw_html/matches/`.
Prioritizes matches that already have Sofascore tactical overlays, then latest matchweeks,
then marquee clubs. Stops gracefully on persistent HTTP 429 rate-limits.

Usage:
  python -X utf8 scripts/fetch_fbref_matches.py --season 2026-2027 --limit 25 --delay 2.0
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
    PUBLIC_DATA_DIR,
    RAW_DIR,
    RAW_HTML_DIR,
    env_flag,
    load_dotenv_local,
    norm_name,
)

FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v1/scrape"
UA = "LaLigaStatsPipeline/1.0 (+https://laligastats.pages.dev)"
MARQUEE_SLUGS = {"barcelona", "real-madrid", "atletico-madrid", "athletic-club", "real-betis", "sevilla", "villarreal", "real-sociedad"}


def _is_valid_match_html(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 20000:
        return False
    try:
        head = path.read_text(encoding="utf-8", errors="ignore")
        return ("id=\"events_wrap\"" in head or "class=\"lineup\"" in head or "class=\"scorebox\"" in head)
    except Exception:
        return False


def _firecrawl_scrape_with_backoff(url: str, api_key: str, max_retries: int = 3) -> tuple[str | None, int | None]:
    payload = json.dumps(
        {
            "url": url,
            "formats": ["rawHtml"],
            "maxAge": 0,
        }
    ).encode("utf-8")

    backoff = 4.0
    for attempt in range(1, max_retries + 1):
        req = urllib.request.Request(
            FIRECRAWL_ENDPOINT,
            data=payload,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "User-Agent": UA,
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=75) as resp:
                body = json.loads(resp.read().decode("utf-8", errors="replace"))
            data = body.get("data") if isinstance(body, dict) else None
            raw_html = (
                data.get("rawHtml") if isinstance(data, dict) and data.get("rawHtml")
                else (body.get("rawHtml") if isinstance(body, dict) else None)
            )
            if raw_html and len(str(raw_html)) > 15000:
                return str(raw_html), 200
            return None, 200
        except urllib.error.HTTPError as exc:
            code = exc.code
            if code == 429 and attempt < max_retries:
                print(f"[fetch_fbref_matches] HTTP 429 rate-limited (attempt {attempt}/{max_retries}); backing off {backoff:.1f}s...")
                time.sleep(backoff)
                backoff *= 2.0
                continue
            print(f"[fetch_fbref_matches] HTTP {code} for {url}")
            return None, code
        except Exception as exc:
            print(f"[fetch_fbref_matches] Error ({exc.__class__.__name__}) for {url}")
            if attempt < max_retries:
                time.sleep(backoff)
                backoff *= 2.0
                continue
            return None, None
    return None, None


def _collect_played_candidates(season: str) -> list[dict[str, Any]]:
    fx_candidates = [
        RAW_DIR / season / "fbref_fixtures.json",
        RAW_DIR / "league" / season / "fixtures.json",
    ]
    fx_path = next((p for p in fx_candidates if p.exists()), None)
    if not fx_path:
        raise FileNotFoundError(f"No FBref fixtures found for {season}")

    raw = json.loads(fx_path.read_text(encoding="utf-8"))
    matches = raw.get("matches", [])

    # Check which matches already have real Sofascore tactical overlays in public/data/match/
    tactical_mids: set[str] = set()
    match_dir = PUBLIC_DATA_DIR / "match"
    if match_dir.exists():
        for mp in match_dir.glob("*.json"):
            try:
                mj = json.loads(mp.read_text(encoding="utf-8"))
                tact = mj.get("tactical")
                if isinstance(tact, dict) and tact.get("source"):
                    tactical_mids.add(mp.stem)
            except Exception:
                pass

    candidates: list[dict[str, Any]] = []
    seen: set[str] = set()
    for m in matches:
        if not m.get("played"):
            continue
        mid = str(m.get("matchId") or "").strip()
        report_url = m.get("reportUrl")
        if not mid or not report_url or mid in seen:
            continue
        seen.add(mid)
        try:
            mw = int(str(m.get("matchweek") or "0"))
        except ValueError:
            mw = 0
        h_slug = norm_name((m.get("home") or {}).get("name", ""))
        a_slug = norm_name((m.get("away") or {}).get("name", ""))
        has_tact = mid in tactical_mids
        marquee_score = int(h_slug in MARQUEE_SLUGS) + int(a_slug in MARQUEE_SLUGS)
        candidates.append(
            {
                "matchId": mid,
                "reportUrl": str(report_url),
                "matchweek": mw,
                "date": str(m.get("date", "")),
                "hasTactical": has_tact,
                "marqueeScore": marquee_score,
            }
        )

    # Priority order:
    # 1. Matches that already have Sofascore tactical overlays (makes those 24 matches 100% full-featured!)
    # 2. Latest matchweeks (MW15/MW14/MW13...)
    # 3. Marquee clubs
    candidates.sort(
        key=lambda x: (
            0 if x["hasTactical"] else 1,
            -x["matchweek"] if x["matchweek"] <= 16 else -1,
            -x["marqueeScore"],
            x["date"],
        )
    )
    return candidates


def fetch_fbref_matches(season: str = LATEST_SEASON, limit: int = 25, delay: float = 2.0) -> dict[str, Any]:
    load_dotenv_local()
    api_key = env_flag("FIRECRAWL_API_KEY")
    if not api_key:
        raise RuntimeError("FIRECRAWL_API_KEY is not set in environment or .env.local")

    out_dir = RAW_HTML_DIR / "matches"
    out_dir.mkdir(parents=True, exist_ok=True)

    candidates = _collect_played_candidates(season)
    cached = 0
    fetched = 0
    failed = 0
    rate_limited = False

    for c in candidates:
        mid = c["matchId"]
        target = out_dir / f"{mid}.html"
        if _is_valid_match_html(target):
            cached += 1
            continue
        if fetched >= limit:
            continue

        print(
            f"[fetch_fbref_matches] [{fetched + 1}/{limit}] Fetching {mid} "
            f"(MW{c['matchweek']} tactical={c['hasTactical']})..."
        )
        html, status = _firecrawl_scrape_with_backoff(c["reportUrl"], api_key)
        if html and ("events_wrap" in html or "class=\"lineup\"" in html or "class=\"scorebox\"" in html):
            tmp = target.with_suffix(".html.tmp")
            tmp.write_text(html, encoding="utf-8")
            tmp.replace(target)
            fetched += 1
        else:
            failed += 1
            if status == 429:
                rate_limited = True
                print("[fetch_fbref_matches] Persistent HTTP 429 — stopping gracefully to preserve quota.")
                break

        if fetched < limit and delay > 0:
            time.sleep(delay)

    total_cached = sum(1 for c in candidates if _is_valid_match_html(out_dir / f"{c['matchId']}.html"))
    return {
        "season": season,
        "totalPlayedWithReportUrl": len(candidates),
        "alreadyCachedBeforeRun": cached,
        "fetchedThisRun": fetched,
        "failedThisRun": failed,
        "rateLimited": rate_limited,
        "totalCachedNow": total_cached,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch played FBref La Liga match reports via Firecrawl.")
    parser.add_argument("--season", default=LATEST_SEASON)
    parser.add_argument("--limit", type=int, default=25, help="Max new matches to fetch in this run")
    parser.add_argument("--delay", type=float, default=2.0, help="Delay in seconds between requests")
    args = parser.parse_args()
    summary = fetch_fbref_matches(season=args.season, limit=args.limit, delay=args.delay)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
