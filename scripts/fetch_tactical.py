# -*- coding: utf-8 -*-
"""WhoScored + FotMob La Liga tactical match fetcher & auto-mapper (real data only).

Data-integrity rules:
- Auto-maps La Liga played matches to FotMob (league id=87) and/or WhoScored
  (Regions/206/Tournaments/4/Spain-LaLiga) using Spanish-aware `norm_name()`.
- Respects anti-bot / 403 / 429 / Cloudflare Turnstile / CAPTCHA blocks cleanly
  (never attempts to solve or bypass bot challenges).
- Uses Firecrawl (`FIRECRAWL_API_KEY` from `.env.local` with `formats: ["rawHtml"]`, `maxAge: 0`)
  when available for public WhoScored pages.
- NEVER generates or fabricates model/estimated/RNG tactical data. If live feeds yield
  nothing for a match, leaves existing real tactical files (e.g. Sofascore) untouched
  and does not write empty or fabricated payloads.

Usage:
  python scripts/fetch_tactical.py --season 2026-2027
  python scripts/fetch_tactical.py --season 2026-2027 --source auto
  python scripts/fetch_tactical.py --season 2026-2027 --source fotmob
  python scripts/fetch_tactical.py --season 2026-2027 --source whoscored
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
import re

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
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

FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v2/scrape"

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


def normalize_spanish_club(raw: str) -> str:
    """Spanish-aware club normalizer extending la_liga_config.norm_name()."""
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


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _http_get_text(
    url: str,
    headers: dict[str, str] | None = None,
    timeout: int = 12,
) -> tuple[int, str | None, str | None]:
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


def _build_xg_flow_from_shots(shots: list[dict[str, Any]]) -> list[dict[str, Any]]:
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


# ---------------------------------------------------------------------------
# Live Source 1: FotMob (La Liga id=87)
# ---------------------------------------------------------------------------


def _fetch_fotmob_index(played: list[dict[str, Any]]) -> dict[str, Any]:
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
    content = raw.get("content") if isinstance(raw, dict) else None
    general = raw.get("general") if isinstance(raw, dict) else None
    if not isinstance(content, dict):
        return None

    teams = {
        str(team_id): side
        for side in ("home", "away")
        if (team_id := (general or {}).get(f"{side}Team", {}).get("id")) is not None
    }

    shots_out: list[dict[str, Any]] = []
    shotmap = content.get("shotmap") or {}
    raw_shots = shotmap.get("shots") if isinstance(shotmap, dict) else []
    if isinstance(raw_shots, list):
        for sh in raw_shots:
            if not isinstance(sh, dict):
                continue
            side = teams.get(str(sh.get("teamId")))
            xg_val = sh.get("expectedGoals")
            own_goal = sh.get("isOwnGoal") is True
            if side is None or sh.get("x") is None or sh.get("y") is None:
                continue
            if own_goal:
                # FotMob's shot belongs to the defending player, but the goal
                # counts for the opponent and is located at the opposite end.
                side = "away" if side == "home" else "home"
            elif xg_val in (None, ""):
                continue
            raw_x = 105.0 - float(sh["x"]) if own_goal else float(sh["x"])
            raw_y = 68.0 - float(sh["y"]) if own_goal else float(sh["y"])
            nx = round2(_clamp((raw_x / 105.0) * 100.0, 0.0, 100.0))
            ny = round2(_clamp((raw_y / 68.0) * 100.0, 0.0, 100.0))
            ev_type = str(sh.get("eventType") or "").lower()
            if "goal" in ev_type:
                outcome = "goal"
            elif "post" in ev_type:
                outcome = "post"
            elif sh.get("isBlocked") or "block" in ev_type:
                outcome = "blocked"
            elif "attemptsaved" in ev_type or "saved" in ev_type:
                outcome = "saved"
            else:
                outcome = "missed"
            shots_out.append(
                {
                    "minute": int(sh.get("min") or 0) + int(sh.get("minAdded") or 0),
                    "team": side,
                    "player": str(sh.get("playerName") or "Unknown"),
                    "x": nx,
                    "y": ny,
                    "xg": float(xg_val) if xg_val not in (None, "") else None,
                    **({"ownGoal": True} if own_goal else {}),
                    "outcome": outcome,
                    "bodyPart": str(sh.get("shotType") or ""),
                    "situation": str(sh.get("situation") or ""),
                }
            )
    shots_out.sort(key=lambda s: s["minute"])
    xg_shots = [shot for shot in shots_out if not shot.get("ownGoal")]
    raw_xg_shots = sum(
        isinstance(shot, dict) and shot.get("isOwnGoal") is not True for shot in raw_shots or []
    )
    xg_flow = (
        _build_xg_flow_from_shots(xg_shots) if xg_shots and len(xg_shots) == raw_xg_shots else None
    )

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
                if key == "expected_goals":
                    extracted_stats["xg"] = {"home": round2(hv), "away": round2(av)}
                elif "accurate_passes" in key:
                    percentages = [re.search(r"(\d+(?:\.\d+)?)%", str(value)) for value in vals[:2]]
                    home_pct, away_pct = [float(pct[1]) if pct else None for pct in percentages]
                    if home_pct is not None and away_pct is not None:
                        extracted_stats["passAcc"] = {"home": round2(home_pct), "away": round2(away_pct)}
                elif "pass_accuracy" in key and hv <= 100 and av <= 100:
                    extracted_stats["passAcc"] = {"home": round2(hv), "away": round2(av)}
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


def _parse_whoscored_match_centre(mc: dict[str, Any]) -> dict[str, Any] | None:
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
                    "xg": None,
                    "outcome": o_map.get(ev_type, "missed"),
                    "bodyPart": "",
                    "situation": "",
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
        "defensiveActions": {
            side: {
                "total": sum(def_counts[side].values()),
                **def_counts[side],
                "highTurnovers": int(sum(def_grid[side][c] for c in (2, 5, 8))),
                "zones": _norm_grid(def_grid[side]),
            }
            for side in ("home", "away")
        },
        "territory": {
            side: {"zones": _norm_grid(terr_grid[side])}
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


def _fetch_whoscored_match(ws_id: str, use_firecrawl: bool = True) -> tuple[dict[str, Any] | None, str | None]:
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


# ---------------------------------------------------------------------------
# Main Fetch Orchestrator (Real Data Only — Never Fabricates)
# ---------------------------------------------------------------------------


def fetch_tactical(
    season: str = LATEST_SEASON,
    source_mode: str = "auto",
    max_live: int = 200,
) -> dict[str, Any]:
    """Fetch & map real La Liga tactical match data (FotMob / WhoScored only)."""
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
    source_counts: dict[str, int] = {"whoscored+fotmob": 0, "fotmob": 0, "whoscored": 0, "none": 0}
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

        fm_data: dict[str, Any] | None = None
        if fm_id and not fm_blocked and live_fm_fetched < max_live:
            fm_data, fm_err = _fetch_fotmob_match(fm_id)
            live_fm_fetched += 1
            if fm_err and ("403" in fm_err or "429" in fm_err or "bot_challenge" in fm_err):
                print(f"[fetch_tactical] FotMob blocked ({fm_err}) — stopping live FotMob fetches cleanly.")
                fm_blocked = True
            else:
                time.sleep(0.25)

        ws_data: dict[str, Any] | None = None
        if ws_id and not ws_blocked and live_ws_fetched < max_live:
            ws_data, ws_err = _fetch_whoscored_match(ws_id, use_firecrawl=True)
            live_ws_fetched += 1
            if ws_err and ("403" in ws_err or "429" in ws_err or "bot_challenge" in ws_err):
                print(f"[fetch_tactical] WhoScored blocked ({ws_err}) — stopping live WhoScored fetches cleanly.")
                ws_blocked = True
            else:
                time.sleep(0.35)

        if ws_data and fm_data:
            resolved_source: str | None = "whoscored+fotmob"
        elif ws_data:
            resolved_source = "whoscored"
        elif fm_data:
            resolved_source = "fotmob"
        else:
            resolved_source = None

        if resolved_source:
            merged_tactical: dict[str, Any] = {"source": resolved_source}
            if ws_data:
                merged_tactical.update({k: v for k, v in ws_data.items() if v is not None})
            if fm_data:
                merged_tactical.update({k: v for k, v in fm_data.items() if v is not None})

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
            source_counts[resolved_source] = source_counts.get(resolved_source, 0) + 1
        else:
            source_counts["none"] = source_counts.get("none", 0) + 1

        id_map[mid] = {
            "matchId": mid,
            "matchKey": key,
            "date": m_date,
            "homeSlug": h_slug,
            "awaySlug": a_slug,
            "whoscoredId": ws_id,
            "fotmobId": fm_id,
            "source": resolved_source,
        }

    # Preserve existing tactical_index.json sofascoreId metadata if present
    idx_path = out_dir / "tactical_index.json"
    if idx_path.exists():
        try:
            prev = json.loads(idx_path.read_text(encoding="utf-8")).get("matches", {})
            for mid, entry in id_map.items():
                if mid in prev and prev[mid].get("sofascoreId"):
                    entry["sofascoreId"] = prev[mid]["sofascoreId"]
                    if not entry["source"] and prev[mid].get("sourceMode"):
                        entry["sourceMode"] = prev[mid]["sourceMode"]
        except Exception:
            pass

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
    write_json(idx_path, manifest)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch & map real La Liga WhoScored/FotMob tactical data.")
    parser.add_argument("--season", default=LATEST_SEASON, help="Target season (default: 2026-2027)")
    parser.add_argument(
        "--source",
        choices=["auto", "fotmob", "whoscored"],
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
