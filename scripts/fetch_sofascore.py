# -*- coding: utf-8 -*-
"""Fetch real tactical match data from Sofascore via Playwright browser context.

Sofascore's JSON API (`/api/v1/...`) is gated by Cloudflare and returns 403 to
plain HTTP clients — it only works inside a real browser session on
sofascore.com. This script drives headless Chromium, issues fetch() calls in
page context, normalizes shotmap/graph payloads into our `tactical` schema,
and writes `data/raw/<season>/tactical/<matchId>.json` envelopes that
`merge_tactical.py` already knows how to consume (unified "tactical" key).

Usage:
  python scripts/fetch_sofascore.py --season 2026-2027 --limit 3
  python scripts/fetch_sofascore.py --season 2026-2027            # full run
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import LATEST_SEASON, RAW_DIR, norm_name, round2, write_json

SOFASCORE_TOURNAMENT_URL = "https://www.sofascore.com/football/tournament/spain/laliga/8"
LA_LIGA_UNIQUE_TOURNAMENT_ID = 8
TARGET_SEASON_YEAR = "26/27"
BATCH_SIZE = 8
BATCH_DELAY_MS = 400

# Club name aliases: our fixture name -> sofascore homeTeam/awayTeam name variants.
# norm_name() already strips accents/case; these cover structural differences.
NAME_ALIASES = {
    "deportivo alaves": ["deportivo alaves", "alaves", "deportivo alavés"],
    "athletic club": ["athletic club", "athletic bilbao", "athletic"],
    "deportivo la coruna": ["deportivo la coruna", "deportivo de a coruna", "deportivo coruna", "la coruna"],
    "malaga": ["malaga", "malaga cf", "málaga"],
    "real sociedad": ["real sociedad"],
    "rayo vallecano": ["rayo vallecano"],
    "real betis": ["real betis"],
    "real oviedo": ["real oviedo"],
    "real valladolid": ["real valladolid"],
    "sporting gijon": ["sporting gijon", "sporting de gijon"],
    "las palmas": ["las palmas", "ud las palmas"],
    "celta vigo": ["celta vigo", "celta de vigo", "rc celta"],
    "real madrid": ["real madrid"],
    "fc barcelona": ["fc barcelona", "barcelona"],
    "atletico madrid": ["atletico madrid", "atlético madrid", "atletico de madrid"],
    "sevilla": ["sevilla", "sevilla fc"],
    "valencia": ["valencia", "valencia cf"],
    "getafe": ["getafe"],
    "osasuna": ["osasuna", "ca osasuna"],
    "mallorca": ["mallorca", "rcd mallorca"],
    "girona": ["girona", "girona fc"],
    "villarreal": ["villarreal", "villarreal cf"],
    "espanyol": ["espanyol", "espanyol barcelona"],
    "elche": ["elche", "elche cf"],
    "levante": ["levante", "levante ud"],
    "leganes": ["leganes", "cd leganes"],
    "granada": ["granada", "granada cf"],
    "cadiz": ["cadiz", "cadiz cf"],
    "almeria": ["almeria", "ud almeria"],
    "eibar": ["eibar", "sd eibar"],
    "huesca": ["huesca", "sd huesca"],
    "cordoba": ["cordoba", "cordoba cf"],
    "racing santander": ["racing santander", "racing de santander"],
}


def _norm_team(name: str) -> str:
    n = norm_name(name or "")
    return n


def _team_matches(our_name: str, their_name: str) -> bool:
    a = _norm_team(our_name)
    b = _norm_team(their_name)
    if a == b:
        return True
    aliases = NAME_ALIASES.get(a, [])
    return b in {_norm_team(x) for x in aliases}


def _load_fixtures(raw_dir: Path, season: str) -> list[dict[str, Any]]:
    fx_path = raw_dir / season / "fbref_fixtures.json"
    if not fx_path.exists():
        fx_path = raw_dir / "league" / season / "fixtures.json"
    if not fx_path.exists():
        return []
    data = json.loads(fx_path.read_text(encoding="utf-8"))
    return data.get("matches", []) if isinstance(data, dict) else []


def _utc_date(ts: int | float | None) -> str:
    if not ts:
        return ""
    return datetime.fromtimestamp(int(ts), tz=timezone.utc).strftime("%Y-%m-%d")


def _map_outcome(shot: dict[str, Any]) -> str:
    st = str(shot.get("shotType") or "").lower()
    if "goal" in st and "miss" not in st:
        return "goal"
    if "post" in st or "woodwork" in st:
        return "post"
    if "block" in st:
        return "blocked"
    if "save" in st or "keeper" in st:
        return "saved"
    return "missed"


def _shot_minute(shot: dict[str, Any]) -> int:
    t = shot.get("time")
    if isinstance(t, (int, float)):
        return int(t)
    pts = shot.get("periodTimeSeconds")
    if isinstance(pts, (int, float)):
        return max(1, int(round(pts / 60)))
    return 0


def _normalize_shotmap(shotmap: list[dict[str, Any]]) -> list[dict[str, Any]]:
    shots: list[dict[str, Any]] = []
    for s in shotmap:
        if s.get("incidentType") != "shot":
            continue
        pc = s.get("playerCoordinates") or {}
        sx = pc.get("x")
        sy = pc.get("y")
        if sx is None or sy is None:
            continue
        # Sofascore playerCoordinates.x = distance FROM the opponent goal line
        # (0 = goal line, ~100 = own goal). Our schema wants progress TOWARD the
        # opponent goal (0 = own half, ~100 = goal line) -> invert.
        x = round2(100.0 - float(sx))
        y = round2(float(sy))
        player = s.get("player") or {}
        shots.append(
            {
                "minute": _shot_minute(s),
                "team": "home" if s.get("isHome") else "away",
                "player": player.get("name") or player.get("shortName") or "Unknown",
                "x": x,
                "y": y,
                "xg": round2(float(s.get("xg") or 0.0)),
                "outcome": _map_outcome(s),
                "bodyPart": s.get("bodyPart") or None,
                "situation": s.get("situation") or None,
            }
        )
    shots.sort(key=lambda s: (s["minute"], s["team"]))
    return shots


def _build_xgflow(shots: list[dict[str, Any]]) -> list[dict[str, Any]]:
    minutes = sorted({s["minute"] for s in shots})
    flow: list[dict[str, Any]] = []
    h = a = 0.0
    si = 0
    ordered = sorted(shots, key=lambda s: s["minute"])
    for m in minutes:
        while si < len(ordered) and ordered[si]["minute"] <= m:
            if ordered[si]["team"] == "home":
                h += ordered[si]["xg"]
            else:
                a += ordered[si]["xg"]
            si += 1
        flow.append({"minute": m, "homeXg": round2(h), "awayXg": round2(a)})
    return flow


def _normalize_momentum(graph: dict[str, Any]) -> list[dict[str, Any]]:
    pts = graph.get("graphPoints") or []
    out = []
    for p in pts:
        minute = p.get("minute")
        value = p.get("value")
        if minute is None or value is None:
            continue
        out.append({"minute": int(minute), "value": round2(float(value))})
    out.sort(key=lambda p: p["minute"])
    return out


def _fetch_rounds_js(rounds: list[int], season_id: int) -> str:
    arr = ",".join(str(r) for r in rounds)
    return f"""(async()=>{{
      const sid={season_id}; const out={{}};
      for (const r of [{arr}]) {{
        try {{
          const resp = await fetch(`/api/v1/unique-tournament/8/season/${{sid}}/events/round/${{r}}`, {{headers:{{accept:'application/json'}}}});
          if (resp.ok) {{ const d = await resp.json(); out[r] = d.events || []; }} else {{ out[r] = {{error: resp.status}}; }}
        }} catch(e) {{ out[r] = {{error: String(e)}}; }}
      }}
      return JSON.stringify(out);
    }})()"""


def _fetch_match_batch_js(event_ids: list[int]) -> str:
    ids = ",".join(str(i) for i in event_ids)
    return f"""(async()=>{{
      const ids=[{ids}]; const out={{}};
      await Promise.all(ids.map(async(id)=>{{
        try {{
          const [sm, gr] = await Promise.all([
            fetch(`/api/v1/event/${{id}}/shotmap`,{{headers:{{accept:'application/json'}}}}).then(r=>r.ok?r.json():null),
            fetch(`/api/v1/event/${{id}}/graph`,{{headers:{{accept:'application/json'}}}}).then(r=>r.ok?r.json():null),
          ]);
          out[id]={{shotmap:(sm&&sm.shotmap)||[],graph:gr||{{}}}};
        }} catch(e) {{ out[id]={{error:String(e)}}; }}
      }}));
      return JSON.stringify(out);
    }})()"""


def fetch_sofascore(season: str, limit: int | None = None, force: bool = False) -> dict[str, Any]:
    from playwright.sync_api import sync_playwright

    raw_dir = RAW_DIR
    out_dir = raw_dir / season / "tactical"
    out_dir.mkdir(parents=True, exist_ok=True)

    fixtures = [m for m in _load_fixtures(raw_dir, season) if m.get("played")]
    index_path = out_dir / "tactical_index.json"
    index: dict[str, Any] = {}
    if index_path.exists():
        index = json.loads(index_path.read_text(encoding="utf-8"))
    matches_index: dict[str, Any] = index.setdefault("matches", {})

    # Preload existing index match entries
    for m in fixtures:
        mid = m.get("matchId")
        if mid and mid not in matches_index:
            matches_index[mid] = {
                "matchId": mid,
                "date": m.get("date", ""),
                "homeSlug": norm_name((m.get("home") or {}).get("name", "")),
                "awaySlug": norm_name((m.get("away") or {}).get("name", "")),
                "sofascoreId": None,
                "sourceMode": "pending_phase3",
            }

    todo = []
    for m in fixtures:
        mid = m.get("matchId")
        if not mid:
            continue
        target = out_dir / f"{mid}.json"
        if target.exists() and not force:
            # Empty envelopes (blocked or failed requests) are retried.
            old = json.loads(target.read_text(encoding="utf-8")).get("tactical") or {}
            if old.get("shots") or old.get("momentum"):
                continue
        todo.append(m)
    if limit:
        todo = todo[:limit]

    print(f"[sofascore] played fixtures={len(fixtures)} todo={len(todo)}")

    stats = {"rounds": 0, "events": 0, "mapped": 0, "fetched": 0, "skipped": 0, "unmapped": []}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.goto(SOFASCORE_TOURNAMENT_URL, timeout=90000)
        page.wait_for_timeout(4000)

        # 1. Resolve season id
        season_id = None
        seasons_js = """(async()=>{const r=await fetch('/api/v1/unique-tournament/8/seasons',{headers:{accept:'application/json'}});const d=await r.json();return JSON.stringify(d.seasons||[]);})()"""
        seasons = json.loads(page.evaluate(seasons_js))
        for s in seasons:
            if s.get("year") == TARGET_SEASON_YEAR:
                season_id = s.get("id")
                break
        if not season_id:
            print("[sofascore] ERROR: season 26/27 not found")
            browser.close()
            return stats
        print(f"[sofascore] seasonId={season_id}")

        # 2. Fetch rounds 1..38 in batches of 6
        all_events: list[dict[str, Any]] = []
        round_nums = list(range(1, 39))
        for i in range(0, len(round_nums), 6):
            chunk = round_nums[i : i + 6]
            raw = page.evaluate(_fetch_rounds_js(chunk, season_id))
            data = json.loads(raw)
            stats["rounds"] += len(chunk)
            for r, evs in data.items():
                if isinstance(evs, list):
                    stats["events"] += len(evs)
                    all_events.extend(evs)
            page.wait_for_timeout(BATCH_DELAY_MS)
        print(f"[sofascore] total events={stats['events']}")

        # 3. Map sofascore events -> our matches
        #    Our date is the UTC match date; sofascore startTimestamp is UTC.
        event_by_key: dict[tuple[str, str, str], dict[str, Any]] = {}
        for e in all_events:
            if (e.get("status") or {}).get("type") != "finished":
                continue
            h = (e.get("homeTeam") or {}).get("name", "")
            a = (e.get("awayTeam") or {}).get("name", "")
            d = _utc_date(e.get("startTimestamp"))
            key = (d, _norm_team(h), _norm_team(a))
            event_by_key[key] = e

        mapped: list[tuple[dict[str, Any], dict[str, Any]]] = []
        for m in todo:
            mid = m["matchId"]
            our_date = m.get("date", "")
            h_name = (m.get("home") or {}).get("name", "")
            a_name = (m.get("away") or {}).get("name", "")
            found = None
            # direct key
            direct = event_by_key.get((our_date, _norm_team(h_name), _norm_team(a_name)))
            if direct:
                found = direct
            else:
                # alias-tolerant scan (dates must match)
                for (d, eh, ea), e in event_by_key.items():
                    if d == our_date and _team_matches(h_name, _denorm(eh)) and _team_matches(a_name, _denorm(ea)):
                        found = e
                        break
            if not found:
                stats["unmapped"].append({"matchId": mid, "date": our_date, "home": h_name, "away": a_name})
                continue
            mapped.append((m, found))
            entry = matches_index.setdefault(mid, {})
            entry["sofascoreId"] = found.get("id")
            entry["sourceMode"] = "sofascore"
            entry["date"] = our_date
        stats["mapped"] = len(mapped)
        print(f"[sofascore] mapped={len(mapped)} unmapped={len(stats['unmapped'])}")
        for u in stats["unmapped"][:15]:
            print(f"  unmapped: {u['date']} {u['home']} vs {u['away']} ({u['matchId']})")

        # 4. Fetch shotmap+graph per event in batches
        for i in range(0, len(mapped), BATCH_SIZE):
            chunk = mapped[i : i + BATCH_SIZE]
            ids = [int(e["id"]) for _, e in chunk]
            raw = page.evaluate(_fetch_match_batch_js(ids))
            payload = json.loads(raw)
            for m, e in chunk:
                mid = m["matchId"]
                eid = e.get("id")
                got = payload.get(str(eid)) or payload.get(eid) or {}
                if got.get("error"):
                    print(f"  [{mid}] fetch error: {got['error']}")
                    stats["skipped"] += 1
                    continue
                shots = _normalize_shotmap(got.get("shotmap") or [])
                momentum = _normalize_momentum(got.get("graph") or {})
                xgflow = _build_xgflow(shots)
                if not shots and not momentum:
                    print(f"  [{mid}] empty response, not saved")
                    stats["skipped"] += 1
                    continue
                envelope = {
                    "tactical": {
                        "source": "sofascore",
                        "eventId": eid,
                        "shots": shots,
                        "xgFlow": xgflow,
                        "momentum": momentum,
                    },
                    "source": "sofascore",
                    "fetchedAt": datetime.now(timezone.utc).isoformat(),
                }
                write_json(out_dir / f"{mid}.json", envelope)
                stats["fetched"] += 1
            page.wait_for_timeout(BATCH_DELAY_MS)
            done = min(i + BATCH_SIZE, len(mapped))
            print(f"[sofascore] progress {done}/{len(mapped)}")

        browser.close()

    write_json(index_path, index)
    print(
        f"[sofascore] DONE fetched={stats['fetched']} skipped={stats['skipped']} "
        f"mapped={stats['mapped']} unmapped={len(stats['unmapped'])}"
    )
    return stats


def _denorm(normed: str) -> str:
    """Best-effort display name for logging only."""
    return normed


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch Sofascore tactical data for La Liga matches.")
    parser.add_argument("--season", default=LATEST_SEASON)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    fetch_sofascore(args.season, limit=args.limit, force=args.force)


if __name__ == "__main__":
    main()
