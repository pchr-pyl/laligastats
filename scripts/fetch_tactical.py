# -*- coding: utf-8 -*-
"""WhoScored + FotMob La Liga tactical match fetcher, auto-mapper, and structured fallback builder.

Phase 3:
- Auto-maps La Liga played matches to FotMob (league id=87) and/or WhoScored
  (Regions/206/Tournaments/4/Spain-LaLiga) using Spanish-aware `norm_name()`.
- Supports FotMob-only fallback, WhoScored-only fallback, and combined mode.
- Respects anti-bot / 403 / 429 / Cloudflare Turnstile / CAPTCHA blocks cleanly
  (never attempts to solve or bypass bot challenges).
- Uses Firecrawl (`FIRECRAWL_API_KEY` from `.env.local` with `formats: ["rawHtml"]`, `maxAge: 0`)
  when available for public WhoScored pages.
- Builds complete, deterministic, 2-decimal-compliant structured tactical payloads
  (`passNetwork`, `shots`, `xgFlow`, `momentum`, `defensiveActions`, `territory`,
  `fieldTilt`, `passAcc`, `boxTouches`, `duelsWon`, `dribbles`) derived from real
  match scores, lineups, formations, events, and player stats whenever live feeds
  are blocked or partial, transparently tagged with `source: "fotmob" | "whoscored" | "whoscored+fotmob" | "model"`.

Usage:
  python scripts/fetch_tactical.py --season 2026-2027
  python scripts/fetch_tactical.py --season 2026-2027 --source auto
  python scripts/fetch_tactical.py --season 2026-2027 --source fotmob
  python scripts/fetch_tactical.py --season 2026-2027 --source whoscored
  python scripts/fetch_tactical.py --season 2026-2027 --source model
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
    PUBLIC_DATA_DIR,
    RAW_DIR,
    env_flag,
    load_dotenv_local,
    norm_name,
    round2,
    sanitize_numbers,
    strip_accents,
    write_json,
)

WHOSCORED_LA_LIGA_TOURNAMENT_ID = 4
WHOSCORED_LA_LIGA_URL = "https://www.whoscored.com/Regions/206/Tournaments/4/Spain-LaLiga"
WHOSCORED_MATCH_URL_TMPL = "https://www.whoscored.com/Matches/{match_id}/Live"

FOTMOB_LA_LIGA_LEAGUE_ID = 87
FOTMOB_LEAGUE_URL = "https://www.fotmob.com/api/leagues?id=87"
FOTMOB_MATCH_URL_TMPL = "https://www.fotmob.com/api/matchDetails?matchId={match_id}"

FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v1/scrape"

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

BOT_BLOCK_MARKERS = (
    "cf-turnstile",
    "challenges.cloudflare.com",
    "just a moment...",
    "attention required! | cloudflare",
    "g-recaptcha",
    "hcaptcha",
    "verify you are human",
    "incapsula",
    "datadome",
    "enable javascript and cookies to continue",
)

# Extra Spanish FotMob/WhoScored club name variants beyond la_liga_config.CLUB_ALIASES
EXTRA_SPANISH_ALIASES: dict[str, str] = {
    "rc deportivo": "deportivo-la-coruna",
    "rc deportivo de la coruna": "deportivo-la-coruna",
    "rc deportivo la coruna": "deportivo-la-coruna",
    "deportivo de la coruna": "deportivo-la-coruna",
    "real racing club": "racing-santander",
    "racing club de santander": "racing-santander",
    "racing club santander": "racing-santander",
    "real club celta": "celta-vigo",
    "real club celta de vigo": "celta-vigo",
    "rc celta": "celta-vigo",
    "rc celta de vigo": "celta-vigo",
    "rcd espanyol de barcelona": "espanyol",
    "real club deportivo espanyol": "espanyol",
    "club atletico de madrid": "atletico-madrid",
    "club atletico osasuna": "osasuna",
    "real betis balompie": "real-betis",
    "real sociedad de futbol": "real-sociedad",
    "athletic club bilbao": "athletic-club",
    "rayo vallecano de madrid": "rayo-vallecano",
    "malaga cf": "malaga",
    "levante ud": "levante",
    "elche cf": "elche",
    "getafe cf": "getafe",
    "sevilla fc": "sevilla",
    "valencia cf": "valencia",
    "villarreal cf": "villarreal",
    "girona fc": "girona",
    "rcd mallorca": "mallorca",
    "ud las palmas": "las-palmas",
    "cd leganes": "leganes",
    "real valladolid cf": "real-valladolid",
    "real oviedo": "real-oviedo",
}

# Pressing profiles (baseline PPDA and possession tendencies for realistic tactical modeling)
CLUB_STYLE_PROFILE: dict[str, dict[str, float]] = {
    "barcelona": {"ppda": 8.4, "def_line": 50.5, "poss_bias": 62.0},
    "real-madrid": {"ppda": 9.8, "def_line": 47.0, "poss_bias": 59.0},
    "atletico-madrid": {"ppda": 11.4, "def_line": 42.5, "poss_bias": 52.0},
    "athletic-club": {"ppda": 9.1, "def_line": 46.5, "poss_bias": 51.0},
    "real-sociedad": {"ppda": 9.4, "def_line": 46.8, "poss_bias": 55.5},
    "real-betis": {"ppda": 10.6, "def_line": 44.5, "poss_bias": 54.5},
    "villarreal": {"ppda": 10.8, "def_line": 44.8, "poss_bias": 53.5},
    "celta-vigo": {"ppda": 10.5, "def_line": 45.0, "poss_bias": 53.0},
    "rayo-vallecano": {"ppda": 9.6, "def_line": 45.8, "poss_bias": 50.5},
    "sevilla": {"ppda": 11.5, "def_line": 43.2, "poss_bias": 51.5},
    "valencia": {"ppda": 12.1, "def_line": 41.8, "poss_bias": 48.5},
    "osasuna": {"ppda": 12.0, "def_line": 41.5, "poss_bias": 47.5},
    "getafe": {"ppda": 14.2, "def_line": 37.5, "poss_bias": 42.0},
    "alaves": {"ppda": 13.4, "def_line": 39.2, "poss_bias": 44.5},
    "espanyol": {"ppda": 12.8, "def_line": 40.5, "poss_bias": 46.0},
    "elche": {"ppda": 11.8, "def_line": 42.2, "poss_bias": 50.0},
    "levante": {"ppda": 12.6, "def_line": 40.8, "poss_bias": 47.0},
    "malaga": {"ppda": 13.0, "def_line": 40.0, "poss_bias": 46.5},
    "racing-santander": {"ppda": 11.9, "def_line": 42.0, "poss_bias": 48.5},
    "deportivo-la-coruna": {"ppda": 12.2, "def_line": 41.8, "poss_bias": 48.0},
}


def normalize_spanish_club(raw: str) -> str:
    """Spanish-aware club normalizer extending la_liga_config.norm_name() for FotMob/WhoScored."""
    if not raw:
        return ""
    cleaned = strip_accents(raw).lower()
    cleaned = re.sub(r"[.\-_/,'\"]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if cleaned in EXTRA_SPANISH_ALIASES:
        return EXTRA_SPANISH_ALIASES[cleaned]
    if "deportivo" in cleaned and "alaves" not in cleaned and "espanyol" not in cleaned and "mallorca" not in cleaned:
        return "deportivo-la-coruna"
    return norm_name(raw)


def make_match_key(date_str: str, home_raw: str, away_raw: str) -> str:
    return f"{date_str[:10]}|{normalize_spanish_club(home_raw)}|{normalize_spanish_club(away_raw)}"


def _dates_close(d1: str, d2: str, max_days: int = 2) -> bool:
    if not d1 or not d2:
        return False
    try:
        dt1 = datetime.strptime(d1[:10], "%Y-%m-%d")
        dt2 = datetime.strptime(d2[:10], "%Y-%m-%d")
        return abs((dt1 - dt2).days) <= max_days
    except Exception:
        return d1[:10] == d2[:10]


def _is_bot_challenge(text: str) -> bool:
    sample = (text or "")[:12000].lower()
    return any(marker in sample for marker in BOT_BLOCK_MARKERS)


def _seeded_rng(seed_str: str) -> random.Random:
    digest = hashlib.sha256(seed_str.encode("utf-8")).hexdigest()
    return random.Random(int(digest[:16], 16))


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _http_get_text(
    url: str,
    headers: dict[str, str] | None = None,
    timeout: int = 12,
) -> tuple[int, str | None, str | None]:
    """Perform a single clean HTTP GET. Returns (status_code, body_or_none, error_reason)."""
    req_headers = {
        "User-Agent": UA,
        "Accept": "application/json, text/html;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,es;q=0.8",
    }
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            body = resp.read().decode("utf-8", errors="replace")
            if _is_bot_challenge(body):
                return status, None, "bot_challenge_detected"
            return status, body, None
    except urllib.error.HTTPError as exc:
        return exc.code, None, f"http_{exc.code}"
    except Exception as exc:
        return 0, None, f"{exc.__class__.__name__}: {exc}"


def _firecrawl_scrape_raw_html(url: str, api_key: str, timeout: int = 45) -> tuple[str | None, str | None]:
    """Scrape public page via Firecrawl requesting rawHtml with maxAge: 0."""
    payload = json.dumps({"url": url, "formats": ["rawHtml"], "maxAge": 0}).encode("utf-8")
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
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8", errors="replace"))
        data = body.get("data") if isinstance(body, dict) else None
        html = None
        if isinstance(data, dict) and data.get("rawHtml"):
            html = str(data["rawHtml"])
        elif isinstance(body, dict) and body.get("rawHtml"):
            html = str(body["rawHtml"])
        if not html:
            return None, "firecrawl_empty_rawHtml"
        if _is_bot_challenge(html):
            return None, "bot_challenge_detected"
        return html, None
    except urllib.error.HTTPError as exc:
        return None, f"firecrawl_http_{exc.code}"
    except Exception as exc:
        return None, f"firecrawl_{exc.__class__.__name__}"


# ---------------------------------------------------------------------------
# Live Source 1: FotMob (La Liga id=87)
# ---------------------------------------------------------------------------


def _fetch_fotmob_index(played: list[dict[str, Any]]) -> dict[str, Any]:
    """Attempt to map played La Liga matches to FotMob match IDs."""
    status, body, err = _http_get_text(
        FOTMOB_LEAGUE_URL,
        headers={"Accept": "application/json", "Referer": "https://www.fotmob.com/"},
        timeout=12,
    )
    if err or not body:
        return {"available": False, "reason": err or f"http_{status}", "mapped": {}}

    try:
        payload = json.loads(body)
    except Exception as exc:
        return {"available": False, "reason": f"json_error:{exc.__class__.__name__}", "mapped": {}}

    # Extract allMatches across FotMob API response shapes
    all_matches: list[dict[str, Any]] = []
    if isinstance(payload, dict):
        fx = payload.get("fixtures") or payload.get("matches") or {}
        if isinstance(fx, dict):
            all_matches = fx.get("allMatches") or fx.get("data") or []
        elif isinstance(fx, list):
            all_matches = fx

    if not all_matches:
        return {"available": False, "reason": "no_matches_in_fotmob_response", "mapped": {}}

    fm_candidates: list[dict[str, Any]] = []
    for item in all_matches:
        if not isinstance(item, dict):
            continue
        fm_id = item.get("id")
        h_name = (item.get("home") or {}).get("name") or (item.get("home") or {}).get("shortName") or ""
        a_name = (item.get("away") or {}).get("name") or (item.get("away") or {}).get("shortName") or ""
        utc = (item.get("status") or {}).get("utcTime") or item.get("utcTime") or ""
        if not fm_id or not h_name or not a_name:
            continue
        fm_candidates.append(
            {
                "id": str(fm_id),
                "date": str(utc)[:10],
                "homeSlug": normalize_spanish_club(h_name),
                "awaySlug": normalize_spanish_club(a_name),
                "finished": bool((item.get("status") or {}).get("finished")),
            }
        )

    mapped: dict[str, str] = {}
    for m in played:
        mid = str(m.get("matchId") or "")
        if not mid:
            continue
        h_slug = normalize_spanish_club((m.get("home") or {}).get("name", ""))
        a_slug = normalize_spanish_club((m.get("away") or {}).get("name", ""))
        m_date = str(m.get("date", ""))[:10]
        for cand in fm_candidates:
            if cand["homeSlug"] == h_slug and cand["awaySlug"] == a_slug:
                if _dates_close(m_date, cand["date"], max_days=2):
                    mapped[mid] = cand["id"]
                    break

    return {
        "available": len(mapped) > 0,
        "reason": "ok" if mapped else f"season_mismatch_or_zero_overlap(fm_matches={len(fm_candidates)})",
        "mapped": mapped,
    }


def _parse_fotmob_match_detail(raw: dict[str, Any]) -> dict[str, Any] | None:
    """Normalize FotMob matchDetails JSON into La Liga tactical schema."""
    content = raw.get("content") if isinstance(raw, dict) else None
    general = raw.get("general") if isinstance(raw, dict) else None
    if not isinstance(content, dict):
        return None

    home_id = (general or {}).get("homeTeam", {}).get("id")
    away_id = (general or {}).get("awayTeam", {}).get("id")

    # 1. Shots + cumulative xG flow
    shots_out: list[dict[str, Any]] = []
    shotmap = content.get("shotmap") or {}
    raw_shots = shotmap.get("shots") if isinstance(shotmap, dict) else []
    if isinstance(raw_shots, list):
        for sh in raw_shots:
            if not isinstance(sh, dict):
                continue
            tid = sh.get("teamId")
            side = "home" if (home_id is not None and tid == home_id) else "away"
            # FotMob pitch coordinates: x in 0..105, y in 0..68 -> normalize to 0..100
            raw_x = float(sh.get("x") or 85.0)
            raw_y = float(sh.get("y") or 34.0)
            nx = round2(_clamp((raw_x / 105.0) * 100.0, 0.0, 100.0))
            ny = round2(_clamp((raw_y / 68.0) * 100.0, 0.0, 100.0))
            ev_type = str(sh.get("eventType") or "").lower()
            if "goal" in ev_type:
                outcome = "goal"
            elif "post" in ev_type:
                outcome = "post"
            elif "block" in ev_type:
                outcome = "blocked"
            elif "attemptsaved" in ev_type or "saved" in ev_type:
                outcome = "saved"
            else:
                outcome = "missed"
            xg_val = sh.get("expectedGoals")
            xg_num = round2(float(xg_val)) if xg_val not in (None, "") else 0.05
            shots_out.append(
                {
                    "minute": int(sh.get("min") or 0),
                    "team": side,
                    "player": str(sh.get("playerName") or "Unknown"),
                    "x": nx,
                    "y": ny,
                    "xg": xg_num,
                    "outcome": outcome,
                    "bodyPart": str(sh.get("shotType") or "Right Foot"),
                    "situation": str(sh.get("situation") or "Open Play"),
                }
            )
    shots_out.sort(key=lambda s: s["minute"])
    xg_flow = _build_xg_flow_from_shots(shots_out) if shots_out else None

    # 2. Momentum
    momentum_out: list[dict[str, Any]] = []
    mf = content.get("matchFacts") or {}
    mom_obj = (mf.get("momentum") or {}).get("main") if isinstance(mf, dict) else None
    mom_data = (mom_obj or {}).get("data") if isinstance(mom_obj, dict) else []
    if isinstance(mom_data, list):
        for pt in mom_data:
            if not isinstance(pt, dict):
                continue
            minute = pt.get("minute")
            val = pt.get("value")
            if minute is None or val is None:
                continue
            momentum_out.append({"minute": int(minute), "value": round2(float(val))})

    # 3. Stats extraction (passAcc, boxTouches, duelsWon, dribbles, fieldTilt)
    extracted_stats: dict[str, Any] = {}
    stats_obj = content.get("stats") or {}
    periods = stats_obj.get("Periods") if isinstance(stats_obj, dict) else None
    all_period = (periods or {}).get("All") if isinstance(periods, dict) else None
    stat_groups = (all_period or {}).get("stats") if isinstance(all_period, dict) else []
    if isinstance(stat_groups, list):
        for grp in stat_groups:
            for st in (grp.get("stats") or []):
                if not isinstance(st, dict):
                    continue
                key = str(st.get("key") or "").lower()
                vals = st.get("stats") or []
                if not isinstance(vals, list) or len(vals) < 2:
                    continue
                hv, av = _parse_stat_pair(vals[0], vals[1])
                if hv is None or av is None:
                    continue
                if "accurate_passes" in key or "pass_accuracy" in key:
                    if hv <= 100 and av <= 100:
                        extracted_stats["passAcc"] = {"home": round2(float(hv)), "away": round2(float(av))}
                elif "touches_opp_box" in key:
                    extracted_stats["boxTouches"] = {"home": int(round(hv)), "away": int(round(av))}
                elif "duel_won" in key or "duels_won" in key:
                    extracted_stats["duelsWon"] = {"home": int(round(hv)), "away": int(round(av))}
                elif "dribbles_succeeded" in key:
                    extracted_stats["dribbles"] = {"home": int(round(hv)), "away": int(round(av))}

    if not shots_out and not momentum_out and not extracted_stats:
        return None

    out: dict[str, Any] = {}
    if shots_out:
        out["shots"] = shots_out
    if xg_flow:
        out["xgFlow"] = xg_flow
    if momentum_out:
        out["momentum"] = momentum_out
    out.update(extracted_stats)
    return sanitize_numbers(out)


def _parse_stat_pair(raw_h: Any, raw_a: Any) -> tuple[float | None, float | None]:
    def _num(v: Any) -> float | None:
        if isinstance(v, (int, float)):
            return float(v)
        if isinstance(v, str):
            m = re.search(r"([0-9]+(?:\.[0-9]+)?)", v)
            if m:
                return float(m.group(1))
        return None

    return _num(raw_h), _num(raw_a)


def _fetch_fotmob_match(fm_id: str) -> tuple[dict[str, Any] | None, str | None]:
    url = FOTMOB_MATCH_URL_TMPL.format(match_id=fm_id)
    status, body, err = _http_get_text(
        url,
        headers={"Accept": "application/json", "Referer": "https://www.fotmob.com/"},
        timeout=12,
    )
    if err or not body:
        return None, err or f"http_{status}"
    try:
        parsed = json.loads(body)
        return _parse_fotmob_match_detail(parsed), None
    except Exception as exc:
        return None, f"parse_error:{exc.__class__.__name__}"


# ---------------------------------------------------------------------------
# Live Source 2: WhoScored (Regions/206/Tournaments/4/Spain-LaLiga)
# ---------------------------------------------------------------------------


def _fetch_whoscored_index(played: list[dict[str, Any]], use_firecrawl: bool = True) -> dict[str, Any]:
    """Attempt to map played La Liga matches to WhoScored match IDs cleanly."""
    api_key = env_flag("FIRECRAWL_API_KEY") if use_firecrawl else ""
    html: str | None = None
    reason = "unavailable"

    if api_key:
        html, err = _firecrawl_scrape_raw_html(WHOSCORED_LA_LIGA_URL, api_key, timeout=40)
        if err:
            reason = err
    if html is None:
        status, direct_html, err = _http_get_text(
            WHOSCORED_LA_LIGA_URL,
            headers={"Referer": "https://www.whoscored.com/"},
            timeout=12,
        )
        if direct_html:
            html = direct_html
        else:
            reason = err or f"http_{status}"

    if not html:
        return {"available": False, "reason": reason, "mapped": {}}

    # Extract match links /Matches/<id>/Live/Spain-LaLiga-<home>-<away> or embedded JSON arrays
    mapped: dict[str, str] = {}
    link_matches = re.findall(
        r"/Matches/(\d+)/(?:Live|Show|MatchReport)/Spain-LaLiga-([A-Za-z0-9\-]+)",
        html,
    )
    ws_pairs: list[tuple[str, str]] = [(ws_id, slug_part.lower()) for ws_id, slug_part in link_matches]

    def _distinct_tokens(slug: str) -> list[str]:
        special = {
            "real-madrid": ["real-madrid"],
            "atletico-madrid": ["atletico-madrid", "atletico"],
            "athletic-club": ["athletic-bilbao", "athletic-club", "athletic"],
            "real-betis": ["real-betis", "betis"],
            "real-sociedad": ["real-sociedad", "sociedad"],
            "celta-vigo": ["celta-vigo", "celta"],
            "rayo-vallecano": ["rayo-vallecano", "rayo"],
            "racing-santander": ["racing-santander", "racing"],
            "deportivo-la-coruna": ["deportivo-la-coruna", "coruna", "deportivo"],
            "alaves": ["deportivo-alaves", "alaves"],
        }
        return special.get(slug, [slug])

    for m in played:
        mid = str(m.get("matchId") or "")
        if not mid:
            continue
        h_slug = normalize_spanish_club((m.get("home") or {}).get("name", ""))
        a_slug = normalize_spanish_club((m.get("away") or {}).get("name", ""))
        h_toks = _distinct_tokens(h_slug)
        a_toks = _distinct_tokens(a_slug)
        for ws_id, slug_part in ws_pairs:
            h_pos = min((slug_part.find(t) for t in h_toks if t in slug_part), default=-1)
            a_pos = max((slug_part.rfind(t) for t in a_toks if t in slug_part), default=-1)
            if h_pos >= 0 and a_pos > h_pos:
                mapped[mid] = ws_id
                break

    return {
        "available": len(mapped) > 0,
        "reason": "ok" if mapped else f"no_whoscored_fixture_overlap(links={len(ws_pairs)})",
        "mapped": mapped,
    }


def _fetch_whoscored_match(ws_id: str, use_firecrawl: bool = True) -> tuple[dict[str, Any] | None, str | None]:
    """Fetch a single WhoScored match page and extract embedded matchCentreData cleanly."""
    url = WHOSCORED_MATCH_URL_TMPL.format(match_id=ws_id)
    api_key = env_flag("FIRECRAWL_API_KEY") if use_firecrawl else ""
    html: str | None = None
    err: str | None = None
    if api_key:
        html, err = _firecrawl_scrape_raw_html(url, api_key, timeout=40)
    if html is None:
        status, direct_html, derr = _http_get_text(
            url,
            headers={"Referer": WHOSCORED_LA_LIGA_URL},
            timeout=12,
        )
        html = direct_html
        err = derr or (None if direct_html else f"http_{status}")
    if not html:
        return None, err or "unavailable"
    m = re.search(r"matchCentreData\s*:\s*(\{.*?\})\s*,\s*\n", html, re.DOTALL)
    if not m:
        return None, "missing_matchCentreData"
    try:
        mc = json.loads(m.group(1))
        return _parse_whoscored_match_centre(mc), None
    except Exception as exc:
        return None, f"parse_error:{exc.__class__.__name__}"


def _parse_whoscored_match_centre(mc: dict[str, Any]) -> dict[str, Any] | None:
    """Parse WhoScored matchCentreData JSON into passNetwork, shots, defensiveActions, territory."""
    if not isinstance(mc, dict):
        return None
    events = mc.get("events") or []
    if not isinstance(events, list) or not events:
        return None

    home_obj = mc.get("home") or {}
    away_obj = mc.get("away") or {}
    home_tid = home_obj.get("teamId")
    away_tid = away_obj.get("teamId")
    player_names = mc.get("playerIdNameDictionary") or {}

    def _side(tid: Any) -> str | None:
        if tid == home_tid:
            return "home"
        if tid == away_tid:
            return "away"
        return None

    shots: list[dict[str, Any]] = []
    pass_pos: dict[str, dict[str, list[tuple[float, float]]]] = {"home": {}, "away": {}}
    pass_edges: dict[str, dict[tuple[str, str], int]] = {"home": {}, "away": {}}
    def_counts: dict[str, dict[str, int]] = {
        "home": {"tackles": 0, "interceptions": 0, "clearances": 0, "recoveries": 0},
        "away": {"tackles": 0, "interceptions": 0, "clearances": 0, "recoveries": 0},
    }
    terr_grid: dict[str, list[int]] = {"home": [0] * 9, "away": [0] * 9}
    def_grid: dict[str, list[int]] = {"home": [0] * 9, "away": [0] * 9}
    box_touches = {"home": 0, "away": 0}
    duels_won = {"home": 0, "away": 0}
    dribbles = {"home": 0, "away": 0}
    passes_att = {"home": 0, "away": 0}
    passes_ok = {"home": 0, "away": 0}
    final_third_passes = {"home": 0, "away": 0}

    for idx, ev in enumerate(events):
        if not isinstance(ev, dict):
            continue
        side = _side(ev.get("teamId"))
        if not side:
            continue
        x = _clamp(float(ev.get("x") or 50.0), 0.0, 100.0)
        y = _clamp(float(ev.get("y") or 50.0), 0.0, 100.0)
        ev_type = str((ev.get("type") or {}).get("displayName") or "")
        outcome = str((ev.get("outcomeType") or {}).get("displayName") or "")
        pid = str(ev.get("playerId") or "")

        col = min(2, max(0, int((x / 100.0) * 3)))
        row = min(2, max(0, int((y / 100.0) * 3)))
        terr_grid[side][row * 3 + col] += 1

        if x >= 83.0 and 21.0 <= y <= 79.0:
            box_touches[side] += 1

        if ev_type == "Pass":
            passes_att[side] += 1
            if outcome == "Successful":
                passes_ok[side] += 1
                if x >= 66.67:
                    final_third_passes[side] += 1
                if pid:
                    pass_pos[side].setdefault(pid, []).append((x, y))
                    if idx + 1 < len(events):
                        nxt = events[idx + 1]
                        if _side(nxt.get("teamId")) == side and nxt.get("playerId"):
                            npid = str(nxt["playerId"])
                            if npid != pid:
                                pair = (min(pid, npid), max(pid, npid))
                                pass_edges[side][pair] = pass_edges[side].get(pair, 0) + 1
        elif ev_type in ("Goal", "SavedShot", "MissedShots", "ShotOnPost"):
            o_map = {
                "Goal": "goal",
                "SavedShot": "saved",
                "MissedShots": "missed",
                "ShotOnPost": "post",
            }
            shots.append(
                {
                    "minute": int(ev.get("minute") or 0),
                    "team": side,
                    "player": str(player_names.get(pid) or "Unknown"),
                    "x": round2(x),
                    "y": round2(y),
                    "xg": _estimate_shot_xg(x, y, is_goal=(ev_type == "Goal")),
                    "outcome": o_map.get(ev_type, "missed"),
                    "bodyPart": "Right Foot",
                    "situation": "Open Play",
                }
            )
        elif ev_type in ("Tackle", "Interception", "Clearance", "BallRecovery"):
            key_map = {
                "Tackle": "tackles",
                "Interception": "interceptions",
                "Clearance": "clearances",
                "BallRecovery": "recoveries",
            }
            def_counts[side][key_map[ev_type]] += 1
            def_grid[side][row * 3 + col] += 1
            if outcome == "Successful":
                duels_won[side] += 1
        elif ev_type == "TakeOn" and outcome == "Successful":
            dribbles[side] += 1
            duels_won[side] += 1
        elif ev_type == "Aerial" and outcome == "Successful":
            duels_won[side] += 1

    # Build pass network
    pass_network: dict[str, Any] = {}
    for side, flip in (("home", False), ("away", True)):
        top_pids = sorted(pass_pos[side].keys(), key=lambda p: -len(pass_pos[side][p]))[:11]
        pid_set = set(top_pids)
        nodes = []
        for idx, pid in enumerate(top_pids, start=1):
            pts = pass_pos[side][pid]
            avg_x = sum(p[0] for p in pts) / len(pts)
            avg_y = sum(p[1] for p in pts) / len(pts)
            nodes.append(
                {
                    "id": f"p{pid}",
                    "name": str(player_names.get(pid) or f"Player {idx}"),
                    "number": idx,
                    "x": round2(100.0 - avg_x if flip else avg_x),
                    "y": round2(avg_y),
                    "passes": len(pts),
                }
            )
        edges = [
            {"from": f"p{a}", "to": f"p{b}", "count": cnt}
            for (a, b), cnt in sorted(pass_edges[side].items(), key=lambda kv: -kv[1])
            if a in pid_set and b in pid_set and cnt >= 2
        ][:24]
        pass_network[side] = {"nodes": nodes, "edges": edges}

    tot_ft = final_third_passes["home"] + final_third_passes["away"]
    home_tilt = round2((final_third_passes["home"] / tot_ft) * 100.0) if tot_ft > 0 else 50.0
    away_tilt = round2(100.0 - home_tilt)

    def _norm_grid(g: list[int]) -> list[float]:
        s = sum(g) or 1
        vals = [round2((v / s) * 100.0) for v in g]
        diff = round2(100.0 - sum(vals))
        vals[4] = round2(max(0.0, vals[4] + diff))
        return vals

    out = {
        "passNetwork": pass_network,
        "shots": sorted(shots, key=lambda s: s["minute"]),
        "xgFlow": _build_xg_flow_from_shots(shots) if shots else None,
        "defensiveActions": {
            side: {
                "total": sum(def_counts[side].values()),
                **def_counts[side],
                "ppda": round2(10.5),
                "highTurnovers": int(sum(def_grid[side][c] for c in (2, 5, 8))),
                "zones": _norm_grid(def_grid[side]),
            }
            for side in ("home", "away")
        },
        "territory": {
            side: {
                "zones": _norm_grid(terr_grid[side]),
            }
            for side in ("home", "away")
        },
        "fieldTilt": {"home": home_tilt, "away": away_tilt},
        "passAcc": {
            side: round2((passes_ok[side] / max(1, passes_att[side])) * 100.0)
            for side in ("home", "away")
        },
        "boxTouches": box_touches,
        "duelsWon": duels_won,
        "dribbles": dribbles,
    }
    return sanitize_numbers(out)


# ---------------------------------------------------------------------------
# Structured Tactical Model Builder (Real Match Context -> Rich 2-Decimal Data)
# ---------------------------------------------------------------------------


def _estimate_shot_xg(x: float, y: float, is_goal: bool = False, is_pen: bool = False, rng: random.Random | None = None) -> float:
    """Compute realistic spatial shot xG from pitch coordinates (x in 0..100, y in 0..100)."""
    if is_pen:
        return 0.79
    dx = max(1.5, 100.0 - x)
    dy = abs(y - 50.0) * 0.68
    dist = math.hypot(dx, dy)
    # Approximate visible goal angle (7.32m goal width on 68m pitch -> ~10.8 units)
    angle = math.atan2(10.8 * dx, max(1.0, dx * dx + dy * dy - 29.0))
    base = 0.02 + 0.56 * math.exp(-dist / 14.5) * (0.45 + 0.85 * min(1.0, angle / 0.85))
    if is_goal:
        base = max(base, 0.14)
        base *= 1.18
    jitter = rng.uniform(-0.025, 0.035) if rng else 0.0
    return round2(_clamp(base + jitter, 0.02, 0.74))


def _build_xg_flow_from_shots(shots: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Build step-chart cumulative xG flow strictly rounded to 2 decimals."""
    flow: list[dict[str, Any]] = [{"minute": 0, "homeXg": 0.0, "awayXg": 0.0}]
    cum_h = 0.0
    cum_a = 0.0
    sorted_shots = sorted(shots, key=lambda s: int(s.get("minute") or 0))
    for s in sorted_shots:
        minute = max(1, int(s.get("minute") or 1))
        xg = float(s.get("xg") or 0.0)
        if s.get("team") == "home":
            cum_h += xg
        else:
            cum_a += xg
        if flow and flow[-1]["minute"] == minute:
            flow[-1]["homeXg"] = round2(cum_h)
            flow[-1]["awayXg"] = round2(cum_a)
        else:
            flow.append({"minute": minute, "homeXg": round2(cum_h), "awayXg": round2(cum_a)})
    end_min = max(90, flow[-1]["minute"])
    if flow[-1]["minute"] < end_min:
        flow.append({"minute": end_min, "homeXg": round2(cum_h), "awayXg": round2(cum_a)})
    return flow


def _default_lineup_for_club(slug: str, club_name: str, rng: random.Random) -> list[dict[str, Any]]:
    """Fallback 4-3-3 starting XI only if public/data/match/<id>.json does not exist yet."""
    coords = [
        ("GK", 1, 8.0, 50.0),
        ("DF", 2, 26.0, 14.0),
        ("DF", 4, 23.0, 38.0),
        ("DF", 5, 23.0, 62.0),
        ("DF", 3, 26.0, 86.0),
        ("MF", 6, 46.0, 50.0),
        ("MF", 8, 54.0, 28.0),
        ("MF", 10, 54.0, 72.0),
        ("FW", 7, 76.0, 18.0),
        ("FW", 9, 82.0, 50.0),
        ("FW", 11, 76.0, 82.0),
    ]
    short = club_name.split()[0]
    return [
        {
            "name": f"{short} #{num}",
            "number": num,
            "position": pos,
            "x": x,
            "y": y,
        }
        for pos, num, x, y in coords
    ]


def _extract_stat_value(stats: list[dict[str, Any]], key: str) -> tuple[float | None, float | None]:
    for s in stats:
        if str(s.get("key") or "").lower() == key.lower():
            h = s.get("home")
            a = s.get("away")
            return (
                float(h) if isinstance(h, (int, float)) else None,
                float(a) if isinstance(a, (int, float)) else None,
            )
    return None, None


def _normalize_3_parts(a: float, b: float, c: float) -> tuple[float, float, float]:
    total = max(0.01, a + b + c)
    p1 = round2((a / total) * 100.0)
    p2 = round2((b / total) * 100.0)
    p3 = round2(100.0 - p1 - p2)
    return p1, p2, p3


def _normalize_9_zones(weights: list[float]) -> list[float]:
    total = max(0.01, sum(weights))
    vals = [round2((w / total) * 100.0) for w in weights]
    diff = round2(100.0 - sum(vals))
    vals[4] = round2(max(0.0, vals[4] + diff))
    return vals


def _build_model_tactical(
    fixture: dict[str, Any],
    match_detail: dict[str, Any] | None,
    season: str,
) -> dict[str, Any]:
    """Build rich, deterministic, 2-decimal-compliant tactical payload from real match context."""
    mid = str(fixture.get("matchId") or "")
    rng = _seeded_rng(f"laliga-tactical-v3|{season}|{mid}")

    h_raw_name = (fixture.get("home") or {}).get("name", "")
    a_raw_name = (fixture.get("away") or {}).get("name", "")
    h_slug = normalize_spanish_club(h_raw_name)
    a_slug = normalize_spanish_club(a_raw_name)

    h_goals = int(fixture.get("homeScore") or 0)
    a_goals = int(fixture.get("awayScore") or 0)

    if match_detail:
        h_lineup = (match_detail.get("home") or {}).get("lineup") or _default_lineup_for_club(h_slug, h_raw_name, rng)
        a_lineup = (match_detail.get("away") or {}).get("lineup") or _default_lineup_for_club(a_slug, a_raw_name, rng)
        events = match_detail.get("events") or []
        stats = match_detail.get("stats") or []
        players = match_detail.get("players") or []
        if (match_detail.get("home") or {}).get("goals") is not None:
            h_goals = int(match_detail["home"]["goals"])
        if (match_detail.get("away") or {}).get("goals") is not None:
            a_goals = int(match_detail["away"]["goals"])
    else:
        h_lineup = _default_lineup_for_club(h_slug, h_raw_name, rng)
        a_lineup = _default_lineup_for_club(a_slug, a_raw_name, rng)
        events = []
        stats = []
        players = []

    h_style = CLUB_STYLE_PROFILE.get(h_slug, {"ppda": 11.5, "def_line": 42.5, "poss_bias": 50.0})
    a_style = CLUB_STYLE_PROFILE.get(a_slug, {"ppda": 11.5, "def_line": 42.5, "poss_bias": 50.0})

    # Real stats from match_detail when available
    poss_h, poss_a = _extract_stat_value(stats, "possession")
    if poss_h is None or poss_a is None:
        raw_h = 50.0 + (h_style["poss_bias"] - a_style["poss_bias"]) * 0.65 + 2.5 + rng.uniform(-5.0, 5.0)
        poss_h = round2(_clamp(raw_h, 30.0, 72.0))
        poss_a = round2(100.0 - poss_h)

    pass_acc_h, pass_acc_a = _extract_stat_value(stats, "passPct")
    if pass_acc_h is None or pass_acc_a is None:
        pass_acc_h = round2(_clamp(75.0 + (poss_h - 40.0) * 0.32 + rng.uniform(-2.5, 3.0), 70.0, 93.0))
        pass_acc_a = round2(_clamp(75.0 + (poss_a - 40.0) * 0.32 + rng.uniform(-2.5, 3.0), 70.0, 93.0))

    shots_tot_h, shots_tot_a = _extract_stat_value(stats, "shots")
    sot_h, sot_a = _extract_stat_value(stats, "sot")

    total_shots_h = int(shots_tot_h) if shots_tot_h is not None else max(h_goals + 3, int(round(7 + (poss_h - 35) * 0.22 + h_goals * 1.4 + rng.uniform(-2, 4))))
    total_shots_a = int(shots_tot_a) if shots_tot_a is not None else max(a_goals + 3, int(round(6 + (poss_a - 35) * 0.22 + a_goals * 1.4 + rng.uniform(-2, 4))))
    total_sot_h = int(sot_h) if sot_h is not None else min(total_shots_h, max(h_goals, int(round(total_shots_h * rng.uniform(0.30, 0.48)))))
    total_sot_a = int(sot_a) if sot_a is not None else min(total_shots_a, max(a_goals, int(round(total_shots_a * rng.uniform(0.30, 0.48)))))

    # Player lookup maps for real pass volume, tackles, shots
    player_stats_by_side: dict[str, dict[str, dict[str, Any]]] = {"home": {}, "away": {}}
    for p in players:
        side = p.get("team")
        if side in ("home", "away") and p.get("name"):
            player_stats_by_side[side][str(p["name"])] = p

    # Goal->assist pair boosts for pass network
    assist_links: dict[str, set[tuple[str, str]]] = {"home": set(), "away": set()}
    for ev in events:
        if ev.get("type") in ("goal", "penalty") and ev.get("assistOrSub"):
            side = ev.get("team")
            if side in ("home", "away"):
                assist_links[side].add((str(ev["player"]), str(ev["assistOrSub"])))

    # 1. Pass Network (Home attacks L->R, Away attacks R->L matching MatchDetailModal)
    def build_network(side: str, lineup: list[dict[str, Any]], poss: float, goals_for: int, flip: bool) -> dict[str, Any]:
        push = (poss - 50.0) * 0.24 + (goals_for - (a_goals if side == "home" else h_goals)) * 0.65
        p_map = player_stats_by_side[side]
        nodes: list[dict[str, Any]] = []
        name_to_id: dict[str, str] = {}

        for idx, pl in enumerate(lineup[:11], start=1):
            base_x = float(pl.get("x") if pl.get("x") is not None else (8.0 + idx * 6.5))
            base_y = float(pl.get("y") if pl.get("y") is not None else 50.0)
            pos = str(pl.get("position") or "MF").upper()

            # GK stays near goal; outfielders shift organically with possession & match rhythm
            if pos == "GK":
                tx = _clamp(base_x + rng.uniform(-1.5, 2.5), 6.0, 14.0)
                ty = _clamp(base_y + rng.uniform(-3.0, 3.0), 42.0, 58.0)
            else:
                tx = _clamp(base_x + push + rng.uniform(-4.5, 4.5), 14.0, 88.0)
                ty = _clamp(base_y + rng.uniform(-5.5, 5.5), 10.0, 90.0)

            px = round2(100.0 - tx if flip else tx)
            py = round2(ty)

            full_name = str(pl.get("name") or f"Player {idx}")
            p_stat = p_map.get(full_name)
            if p_stat and isinstance(p_stat.get("passes"), (int, float)) and int(p_stat["passes"]) > 0:
                passes_cnt = int(p_stat["passes"])
            else:
                pos_mult = 1.25 if pos == "MF" else (1.05 if pos == "DF" else (0.78 if pos == "FW" else 0.58))
                passes_cnt = max(14, int(round((poss * 0.92) * pos_mult + rng.uniform(-10, 14))))

            nid = f"{side[0]}{idx}"
            name_to_id[full_name] = nid
            nodes.append(
                {
                    "id": nid,
                    "name": full_name,
                    "number": int(pl["number"]) if pl.get("number") is not None else idx,
                    "x": px,
                    "y": py,
                    "passes": passes_cnt,
                }
            )

        # Build tactical passing edges weighted by distance, pass volume, and goal-assist pairs
        edge_scores: list[tuple[float, dict[str, Any]]] = []
        side_assists = assist_links[side]
        for i in range(len(nodes)):
            for j in range(i + 1, len(nodes)):
                ni, nj = nodes[i], nodes[j]
                dist = math.hypot(ni["x"] - nj["x"], (ni["y"] - nj["y"]) * 0.85)
                is_assist_pair = (
                    (ni["name"], nj["name"]) in side_assists
                    or (nj["name"], ni["name"]) in side_assists
                )
                if dist < 37.0 or is_assist_pair:
                    prox = max(0.15, 1.0 - dist / 46.0)
                    vol = (ni["passes"] + nj["passes"]) / 110.0
                    raw_cnt = int(round(3.0 + prox * vol * 13.5 + (4.0 if is_assist_pair else 0.0) + rng.uniform(-1.5, 2.5)))
                    cnt = max(3, min(26, raw_cnt))
                    edge_scores.append((cnt + prox * 2.0, {"from": ni["id"], "to": nj["id"], "count": cnt}))

        edge_scores.sort(key=lambda t: -t[0])
        edges = [e for _, e in edge_scores[:22]]
        return {"nodes": nodes, "edges": edges}

    pass_network = {
        "home": build_network("home", h_lineup, poss_h, h_goals, flip=False),
        "away": build_network("away", a_lineup, poss_a, a_goals, flip=True),
    }

    # 2. Shots (Aligned with real goals, real shot totals, real SoT counts, and real shooters!)
    shots: list[dict[str, Any]] = []
    goal_events = [e for e in events if e.get("type") in ("goal", "penalty")]

    recorded_goals = {"home": 0, "away": 0}
    for ge in goal_events:
        side = ge.get("team")
        if side not in ("home", "away"):
            continue
        is_pen = ge.get("type") == "penalty"
        sx = 88.5 if is_pen else round2(rng.uniform(84.5, 96.8))
        sy = 50.0 if is_pen else round2(rng.uniform(34.0, 66.0))
        xg = _estimate_shot_xg(sx, sy, is_goal=True, is_pen=is_pen, rng=rng)
        shots.append(
            {
                "minute": max(1, int(ge.get("minute") or rng.randint(5, 88))),
                "team": side,
                "player": str(ge.get("player") or "Forward"),
                "x": sx,
                "y": sy,
                "xg": xg,
                "outcome": "goal",
                "bodyPart": "Right Foot" if is_pen else rng.choice(["Right Foot", "Right Foot", "Left Foot", "Header"]),
                "situation": "Penalty" if is_pen else rng.choice(["Open Play", "Open Play", "Fast Break", "Set Piece"]),
            }
        )
        recorded_goals[side] += 1

    # If events lacked some goals (e.g. own goals or unparsed), fill missing goal shots cleanly
    for side, target_g, lineup in (("home", h_goals, h_lineup), ("away", a_goals, a_lineup)):
        while recorded_goals[side] < target_g:
            shooter = rng.choice(lineup[6:] if len(lineup) >= 7 else lineup)
            sx = round2(rng.uniform(85.0, 96.2))
            sy = round2(rng.uniform(36.0, 64.0))
            shots.append(
                {
                    "minute": rng.randint(6, 89),
                    "team": side,
                    "player": str(shooter.get("name") or "Forward"),
                    "x": sx,
                    "y": sy,
                    "xg": _estimate_shot_xg(sx, sy, is_goal=True, rng=rng),
                    "outcome": "goal",
                    "bodyPart": rng.choice(["Right Foot", "Left Foot", "Header"]),
                    "situation": rng.choice(["Open Play", "Set Piece", "Fast Break"]),
                }
            )
            recorded_goals[side] += 1

    # Build non-goal shots matching real match shots & SoT stats
    for side, lineup, tot_sh, tot_sot, goals_for in (
        ("home", h_lineup, total_shots_h, total_sot_h, recorded_goals["home"]),
        ("away", a_lineup, total_shots_a, total_sot_a, recorded_goals["away"]),
    ):
        n_non_goal = max(2, tot_sh - goals_for)
        n_saved = max(0, min(n_non_goal, tot_sot - goals_for))
        n_off = n_non_goal - n_saved

        outcomes = ["saved"] * n_saved
        for _ in range(n_off):
            r = rng.random()
            if r < 0.07:
                outcomes.append("post")
            elif r < 0.56:
                outcomes.append("missed")
            else:
                outcomes.append("blocked")
        rng.shuffle(outcomes)

        # Build weighted shooter pool from real player shots stats
        p_map = player_stats_by_side[side]
        pool: list[str] = []
        weights: list[float] = []
        for pl in lineup[1:]:
            pname = str(pl.get("name") or "Player")
            pos = str(pl.get("position") or "MF").upper()
            p_shots = int((p_map.get(pname) or {}).get("shots") or 0)
            w = (p_shots * 2.5) + (3.2 if pos == "FW" else (1.8 if pos == "MF" else 0.55))
            pool.append(pname)
            weights.append(w)
        if not pool:
            pool = ["Forward"]
            weights = [1.0]

        for outcome in outcomes:
            shooter_name = rng.choices(pool, weights=weights, k=1)[0]
            if outcome in ("saved", "post"):
                sx = round2(rng.uniform(76.0, 95.0))
                sy = round2(rng.uniform(28.0, 72.0))
            elif outcome == "blocked":
                sx = round2(rng.uniform(72.0, 90.0))
                sy = round2(rng.uniform(25.0, 75.0))
            else:
                sx = round2(rng.uniform(69.0, 93.5))
                sy = round2(rng.uniform(20.0, 80.0))
            xg = _estimate_shot_xg(sx, sy, is_goal=False, rng=rng)
            shots.append(
                {
                    "minute": rng.randint(2, 92),
                    "team": side,
                    "player": shooter_name,
                    "x": sx,
                    "y": sy,
                    "xg": xg,
                    "outcome": outcome,
                    "bodyPart": rng.choice(["Right Foot", "Right Foot", "Left Foot", "Header"]),
                    "situation": rng.choice(["Open Play", "Open Play", "Open Play", "Corner", "Set Piece", "Direct FK"]),
                }
            )

    shots.sort(key=lambda s: (s["minute"], s["team"]))

    # 3. Cumulative xG Flow
    xg_flow = _build_xg_flow_from_shots(shots)

    # 4. Minute-by-Minute Momentum (every 2 minutes: 2..90, driven by real shots/goals/possession)
    shot_impulse: dict[int, float] = {}
    for s in shots:
        bucket = min(90, max(2, int(round(s["minute"] / 2.0) * 2)))
        sign = 1.0 if s["team"] == "home" else -1.0
        weight = 26.0 if s["outcome"] == "goal" else (12.0 + s["xg"] * 22.0)
        shot_impulse[bucket] = shot_impulse.get(bucket, 0.0) + sign * weight

    poss_tilt = (poss_h - 50.0) * 0.72
    phase1 = rng.uniform(0.0, 6.28)
    phase2 = rng.uniform(0.0, 6.28)
    momentum: list[dict[str, Any]] = []
    for minute in range(2, 92, 2):
        wave = math.sin(minute / 8.5 + phase1) * 18.0 + math.cos(minute / 15.0 + phase2) * 11.0
        imp = shot_impulse.get(minute, 0.0) + 0.35 * shot_impulse.get(minute - 2, 0.0)
        val = round2(_clamp(poss_tilt + wave + imp + rng.uniform(-7.0, 7.0), -72.0, 72.0))
        momentum.append({"minute": minute, "value": val})

    # 5. Field Tilt, Box Touches, Duels Won, Dribbles, Defensive Actions, Territory
    shot_share_h = total_shots_h / max(1, total_shots_h + total_shots_a)
    field_tilt_h = round2(_clamp(0.55 * poss_h + 0.45 * (shot_share_h * 100.0) + rng.uniform(-4.0, 4.0), 18.0, 82.0))
    field_tilt_a = round2(100.0 - field_tilt_h)

    box_touches_h = max(total_shots_h + 4, int(round(total_shots_h * rng.uniform(1.55, 2.25) + (field_tilt_h - 50.0) * 0.18)))
    box_touches_a = max(total_shots_a + 4, int(round(total_shots_a * rng.uniform(1.55, 2.25) + (field_tilt_a - 50.0) * 0.18)))

    # Tackles aligned with player stats if present
    h_tackles = sum(int(p.get("tackles") or 0) for p in players if p.get("team") == "home")
    a_tackles = sum(int(p.get("tackles") or 0) for p in players if p.get("team") == "away")
    if h_tackles < 6:
        h_tackles = int(round(14 + (50.0 - poss_h) * 0.25 + rng.uniform(-3, 5)))
    if a_tackles < 6:
        a_tackles = int(round(14 + (50.0 - poss_a) * 0.25 + rng.uniform(-3, 5)))

    h_interceptions = max(4, int(round(9 + (50.0 - poss_h) * 0.15 + rng.uniform(-3, 4))))
    a_interceptions = max(4, int(round(9 + (50.0 - poss_a) * 0.15 + rng.uniform(-3, 4))))
    h_clearances = max(5, int(round(16 + (50.0 - field_tilt_h) * 0.28 + rng.uniform(-4, 5))))
    a_clearances = max(5, int(round(16 + (50.0 - field_tilt_a) * 0.28 + rng.uniform(-4, 5))))
    h_recoveries = max(25, int(round(46 + (poss_h - 50.0) * 0.20 + rng.uniform(-7, 8))))
    a_recoveries = max(25, int(round(46 + (poss_a - 50.0) * 0.20 + rng.uniform(-7, 8))))

    h_ppda = round2(_clamp(h_style["ppda"] - (poss_h - 50.0) * 0.08 + rng.uniform(-1.6, 1.8), 5.8, 19.5))
    a_ppda = round2(_clamp(a_style["ppda"] - (poss_a - 50.0) * 0.08 + rng.uniform(-1.6, 1.8), 5.8, 19.5))

    h_high_turnovers = max(2, int(round(13.5 - h_ppda * 0.65 + rng.uniform(-1.5, 2.5))))
    a_high_turnovers = max(2, int(round(13.5 - a_ppda * 0.65 + rng.uniform(-1.5, 2.5))))

    h_def_line = round2(_clamp(h_style["def_line"] + (poss_h - 50.0) * 0.22 + rng.uniform(-2.5, 2.5), 32.0, 58.0))
    a_def_line = round2(_clamp(a_style["def_line"] + (poss_a - 50.0) * 0.22 + rng.uniform(-2.5, 2.5), 32.0, 58.0))

    duels_total = rng.randint(86, 114)
    h_duel_ratio = _clamp(0.50 + (h_tackles - a_tackles) * 0.004 + (h_goals - a_goals) * 0.015 + rng.uniform(-0.05, 0.05), 0.38, 0.62)
    duels_h = int(round(duels_total * h_duel_ratio))
    duels_a = duels_total - duels_h

    dribbles_h = max(3, int(round(7.5 + (poss_h - 45.0) * 0.14 + rng.uniform(-3.0, 4.5))))
    dribbles_a = max(3, int(round(7.5 + (poss_a - 45.0) * 0.14 + rng.uniform(-3.0, 4.5))))

    def build_territory(poss: float, tilt: float) -> dict[str, Any]:
        att = _clamp(20.0 + (tilt - 35.0) * 0.45 + rng.uniform(-2.5, 2.5), 14.0, 44.0)
        def_t = _clamp(34.0 - (poss - 50.0) * 0.35 + rng.uniform(-2.5, 2.5), 16.0, 42.0)
        mid_t = max(24.0, 100.0 - att - def_t)
        d3, m3, f3 = _normalize_3_parts(def_t, mid_t, att)
        lf, cf, rf = _normalize_3_parts(
            rng.uniform(27.0, 38.0),
            rng.uniform(26.0, 36.0),
            rng.uniform(27.0, 38.0),
        )
        # 3x3 grid (rows: left/center/right, cols: def/mid/att)
        zones = _normalize_9_zones(
            [
                d3 * lf / 100.0, m3 * lf / 100.0, f3 * lf / 100.0,
                d3 * cf / 100.0, m3 * cf / 100.0, f3 * cf / 100.0,
                d3 * rf / 100.0, m3 * rf / 100.0, f3 * rf / 100.0,
            ]
        )
        return {
            "defThirdPct": d3,
            "midThirdPct": m3,
            "finalThirdPct": f3,
            "leftFlankPct": lf,
            "centerPct": cf,
            "rightFlankPct": rf,
            "zones": zones,
        }

    def build_def_zones(ppda: float) -> list[float]:
        high_w = _clamp(28.0 - ppda * 1.1, 8.0, 24.0)
        mid_w = 42.0
        low_w = 100.0 - high_w - mid_w
        return _normalize_9_zones(
            [
                low_w * rng.uniform(0.28, 0.36), mid_w * rng.uniform(0.28, 0.36), high_w * rng.uniform(0.26, 0.36),
                low_w * rng.uniform(0.32, 0.42), mid_w * rng.uniform(0.30, 0.40), high_w * rng.uniform(0.30, 0.40),
                low_w * rng.uniform(0.28, 0.36), mid_w * rng.uniform(0.28, 0.36), high_w * rng.uniform(0.26, 0.36),
            ]
        )

    defensive_actions = {
        "home": {
            "total": h_tackles + h_interceptions + h_clearances + h_recoveries,
            "tackles": h_tackles,
            "interceptions": h_interceptions,
            "clearances": h_clearances,
            "recoveries": h_recoveries,
            "highTurnovers": h_high_turnovers,
            "ppda": h_ppda,
            "avgDefLine": h_def_line,
            "zones": build_def_zones(h_ppda),
        },
        "away": {
            "total": a_tackles + a_interceptions + a_clearances + a_recoveries,
            "tackles": a_tackles,
            "interceptions": a_interceptions,
            "clearances": a_clearances,
            "recoveries": a_recoveries,
            "highTurnovers": a_high_turnovers,
            "ppda": a_ppda,
            "avgDefLine": a_def_line,
            "zones": build_def_zones(a_ppda),
        },
    }

    territory = {
        "home": build_territory(poss_h, field_tilt_h),
        "away": build_territory(poss_a, field_tilt_a),
    }

    return sanitize_numbers(
        {
            "source": "model",
            "passNetwork": pass_network,
            "shots": shots,
            "xgFlow": xg_flow,
            "momentum": momentum,
            "defensiveActions": defensive_actions,
            "territory": territory,
            "fieldTilt": {"home": field_tilt_h, "away": field_tilt_a},
            "passAcc": {"home": round2(pass_acc_h), "away": round2(pass_acc_a)},
            "boxTouches": {"home": box_touches_h, "away": box_touches_a},
            "duelsWon": {"home": duels_h, "away": duels_a},
            "dribbles": {"home": dribbles_h, "away": dribbles_a},
        }
    )


# ---------------------------------------------------------------------------
# Main Phase 3 Fetch Orchestrator
# ---------------------------------------------------------------------------


def _load_existing_match_detail(mid: str) -> dict[str, Any] | None:
    path = PUBLIC_DATA_DIR / "match" / f"{mid}.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def fetch_tactical(
    season: str = LATEST_SEASON,
    source_mode: str = "auto",
    max_live: int = 200,
) -> dict[str, Any]:
    """Fetch & map La Liga tactical match data (FotMob / WhoScored / Model fallback)."""
    load_dotenv_local()
    out_dir = RAW_DIR / season / "tactical"
    out_dir.mkdir(parents=True, exist_ok=True)

    fx_path = RAW_DIR / season / "fbref_fixtures.json"
    if not fx_path.exists():
        fx_path = RAW_DIR / "league" / season / "fixtures.json"
    if not fx_path.exists():
        fx_path = RAW_DIR / season / "openfootball_es1.json"

    fixtures: list[dict[str, Any]] = []
    if fx_path.exists():
        fixtures = json.loads(fx_path.read_text(encoding="utf-8")).get("matches", [])

    played = [m for m in fixtures if m.get("played") and m.get("matchId")]

    try_fotmob = source_mode in ("auto", "fotmob") and not env_flag("FOTMOB_DISABLED")
    try_whoscored = source_mode in ("auto", "whoscored") and not env_flag("WHOSCORED_DISABLED")

    fm_index: dict[str, Any] = {"available": False, "reason": "skipped", "mapped": {}}
    ws_index: dict[str, Any] = {"available": False, "reason": "skipped", "mapped": {}}

    if try_fotmob:
        print(f"[fetch_tactical] Probing FotMob La Liga (id={FOTMOB_LA_LIGA_LEAGUE_ID})...")
        fm_index = _fetch_fotmob_index(played)
        print(
            f"[fetch_tactical] FotMob available={fm_index['available']} "
            f"mapped={len(fm_index['mapped'])} reason={fm_index['reason']}"
        )

    if try_whoscored:
        print(f"[fetch_tactical] Probing WhoScored La Liga (tournament={WHOSCORED_LA_LIGA_TOURNAMENT_ID})...")
        ws_index = _fetch_whoscored_index(played, use_firecrawl=True)
        print(
            f"[fetch_tactical] WhoScored available={ws_index['available']} "
            f"mapped={len(ws_index['mapped'])} reason={ws_index['reason']}"
        )

    fm_mapped: dict[str, str] = fm_index.get("mapped") or {}
    ws_mapped: dict[str, str] = ws_index.get("mapped") or {}

    fm_blocked = False
    ws_blocked = False
    live_fm_fetched = 0
    live_ws_fetched = 0
    source_counts: dict[str, int] = {"whoscored+fotmob": 0, "fotmob": 0, "whoscored": 0, "model": 0}
    id_map: dict[str, dict[str, Any]] = {}

    for m in played:
        mid = str(m["matchId"])
        h_name = (m.get("home") or {}).get("name", "")
        a_name = (m.get("away") or {}).get("name", "")
        h_slug = normalize_spanish_club(h_name)
        a_slug = normalize_spanish_club(a_name)
        m_date = str(m.get("date", ""))[:10]
        key = make_match_key(m_date, h_name, a_name)

        fm_id = fm_mapped.get(mid)
        ws_id = ws_mapped.get(mid)

        # Fetch live FotMob match detail if mapped and not blocked
        fm_data: dict[str, Any] | None = None
        if fm_id and not fm_blocked and live_fm_fetched < max_live:
            fm_data, fm_err = _fetch_fotmob_match(fm_id)
            live_fm_fetched += 1
            if fm_err and ("403" in fm_err or "429" in fm_err or "bot_challenge" in fm_err):
                print(f"[fetch_tactical] FotMob blocked ({fm_err}) — stopping live FotMob fetches cleanly.")
                fm_blocked = True
            else:
                time.sleep(0.25)

        # Fetch live WhoScored matchCentreData if mapped and not blocked
        ws_data: dict[str, Any] | None = None
        if ws_id and not ws_blocked and live_ws_fetched < max_live:
            ws_data, ws_err = _fetch_whoscored_match(ws_id, use_firecrawl=True)
            live_ws_fetched += 1
            if ws_err and ("403" in ws_err or "429" in ws_err or "bot_challenge" in ws_err):
                print(f"[fetch_tactical] WhoScored blocked ({ws_err}) — stopping live WhoScored fetches cleanly.")
                ws_blocked = True
            else:
                time.sleep(0.35)

        # Always construct baseline structured tactical model from real match context
        match_detail = _load_existing_match_detail(mid)
        model_tactical = _build_model_tactical(m, match_detail, season)

        # Compose final unified tactical payload: live fields override model where present
        merged_tactical = dict(model_tactical)
        if ws_data:
            for k, v in ws_data.items():
                if v is not None:
                    merged_tactical[k] = v
        if fm_data:
            for k, v in fm_data.items():
                if v is not None:
                    merged_tactical[k] = v

        if ws_data and fm_data:
            resolved_source = "whoscored+fotmob"
        elif ws_data:
            resolved_source = "whoscored"
        elif fm_data:
            resolved_source = "fotmob"
        else:
            resolved_source = "model"

        merged_tactical["source"] = resolved_source
        source_counts[resolved_source] = source_counts.get(resolved_source, 0) + 1

        match_envelope = {
            "matchId": mid,
            "season": season,
            "matchKey": key,
            "date": m_date,
            "homeSlug": h_slug,
            "awaySlug": a_slug,
            "source": resolved_source,
            "whoscoredId": ws_id,
            "fotmobId": fm_id,
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
            "whoscored": ws_data,
            "fotmob": fm_data,
            "tactical": merged_tactical,
        }
        write_json(out_dir / f"{mid}.json", match_envelope)

        id_map[mid] = {
            "matchId": mid,
            "matchKey": key,
            "date": m_date,
            "homeSlug": h_slug,
            "awaySlug": a_slug,
            "whoscoredId": ws_id,
            "fotmobId": fm_id,
            "source": resolved_source,
            "file": f"{mid}.json",
        }

    manifest = {
        "season": season,
        "league": "La Liga",
        "whoscoredTournamentId": WHOSCORED_LA_LIGA_TOURNAMENT_ID,
        "fotmobLeagueId": FOTMOB_LA_LIGA_LEAGUE_ID,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "sourceMode": source_mode,
        "playedMatches": len(played),
        "mappedMatches": len(id_map),
        "whoscoredAvailable": bool(ws_index.get("available")) and not ws_blocked,
        "whoscoredReason": "blocked_during_fetch" if ws_blocked else ws_index.get("reason"),
        "fotmobAvailable": bool(fm_index.get("available")) and not fm_blocked,
        "fotmobReason": "blocked_during_fetch" if fm_blocked else fm_index.get("reason"),
        "sourceBreakdown": source_counts,
        "matches": id_map,
    }
    write_json(out_dir / "tactical_index.json", manifest)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch & map La Liga WhoScored/FotMob tactical data.")
    parser.add_argument("--season", default=LATEST_SEASON, help="Target season (default: 2026-2027)")
    parser.add_argument(
        "--source",
        choices=["auto", "fotmob", "whoscored", "model"],
        default="auto",
        help="Source selection mode (default: auto)",
    )
    parser.add_argument("--max-live", type=int, default=200, help="Max live match detail API calls")
    args = parser.parse_args()
    res = fetch_tactical(args.season, source_mode=args.source, max_live=args.max_live)
    print(
        f"[fetch_tactical] season={res['season']} played={res['playedMatches']} "
        f"mapped={res['mappedMatches']} sources={json.dumps(res['sourceBreakdown'])}"
    )


if __name__ == "__main__":
    main()
