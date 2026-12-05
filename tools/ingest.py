# -*- coding: utf-8 -*-
"""Ingest fbref rawHtml dumps (JSON produced by firecrawl_scrape) into parsed JSON.

Usage:
  python -X utf8 tools/ingest.py <tmpfile.json> <kind> <html_out> <json_out> [json_out2 ...]

kinds: league_table | league_fixtures | league_keeperadv | club_schedule |
       club_matchlog | club_stats | match_report
"""
import json, re, sys, os
from urllib.parse import urlparse
from bs4 import BeautifulSoup as BS

BASE = "https://fbref.com"


def load_html(tmpfile):
    with open(tmpfile, encoding="utf-8") as f:
        data = json.load(f)
    html = data["rawHtml"] if isinstance(data, dict) and "rawHtml" in data else data
    return html


def save(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def cell_text(c):
    return re.sub(r"\s+", " ", c.get_text(" ", strip=True))


def table_rows(table):
    """Return (headers, rows) where headers/rows are lists of cell-text;
    row entries that contain a link also keep (href,text)."""
    heads = []
    thead = table.find("thead")
    if thead:
        for c in thead.find_all(["th", "td"]):
            heads.append(cell_text(c))
    out = []
    tbody = table.find("tbody") or table
    for tr in tbody.find_all("tr", recursive=False):
        if tr.find_parent("thead"):
            continue
        cells = []
        for c in tr.find_all(["th", "td"], recursive=False):
            a = c.find("a")
            d = {"text": cell_text(c)}
            if a and a.get("href"):
                href = a["href"]
                d["href"] = urlparse(href).path if href.startswith("http") else href
            cells.append(d)
        if any(c["text"] for c in cells):
            out.append(cells)
    return heads, out


def squad_from_href(path):
    m = re.match(r"/en/squads/([0-9a-f]+)/([^/]+)", path or "")
    if not m:
        return None, None
    slug = re.sub(r"-Stats$", "", m.group(2))
    return m.group(1), slug


def match_id_from_href(path):
    m = re.match(r"/en/matches/([0-9a-f]+)/", path or "")
    return m.group(1) if m else None


def parse_league_table(html):
    s = BS(html, "html.parser")
    t = s.find("table", id=re.compile(r"results.*overall"))
    heads, rows = table_rows(t)
    teams = []
    for r in rows:
        d = {}
        for h, c in zip(heads, r):
            key = re.sub(r"[^a-z0-9]+", "_", h.lower()).strip("_")
            d[key] = c["text"]
            if c.get("href"):
                d[key + "_href"] = c["href"]
        # normalize known columns
        team = next((c for c in r if c.get("href") and "/squads/" in c["href"]), None)
        fid, slug = squad_from_href(team["href"]) if team else (None, None)
        teams.append({
            "pos": d.get("rk", ""),
            "name": team["text"] if team else d.get("squad", ""),
            "fbrefId": fid,
            "fbrefSlug": slug,
            "MP": d.get("mp", ""), "W": d.get("w", ""), "D": d.get("d", ""),
            "L": d.get("l", ""), "GF": d.get("gf", ""), "GA": d.get("ga", ""),
            "GD": d.get("gd", ""), "Pts": d.get("pts", ""),
            "last5": d.get("last_5", ""),
        })
    return {"season": "2026-2027", "competition": "La Liga", "teams": teams}


def parse_schedule_table(table):
    """Parse an fbref scores-and-fixtures table -> list of match dicts."""
    heads, rows = table_rows(table)
    matches = []
    for r in rows:
        cells = {re.sub(r"[^a-z0-9]+", "_", h.lower()).strip("_"): c for h, c in zip(heads, r)}
        if cells.get("date", {}).get("text", "") in ("", "Date"):
            continue
        score_c = cells.get("score", {})
        report = cells.get("match_report") or cells.get("notes", {})
        href = report.get("href") or score_c.get("href") or ""
        mid = match_id_from_href(href)
        hs = cells.get("home", cells.get("home_team", {}))
        aw = cells.get("away", cells.get("away_team", {}))
        hid, hslug = squad_from_href(hs.get("href", ""))
        aid, aslug = squad_from_href(aw.get("href", ""))
        score = score_c.get("text", "")
        played = bool(re.search(r"\d+\s*[–-]\s*\d+", score))
        home_score = away_score = None
        m = re.match(r"(\d+)\s*[–-]\s*(\d+)", score)
        if m:
            home_score, away_score = int(m.group(1)), int(m.group(2))
        matches.append({
            "matchweek": cells.get("wk", cells.get("gameweek", {})).get("text", ""),
            "day": cells.get("day", cells.get("dayofweek", {})).get("text", ""),
            "date": cells.get("date", {}).get("text", ""),
            "time": cells.get("time", cells.get("start_time", {})).get("text", ""),
            "home": {"name": hs.get("text", ""), "fbrefId": hid, "fbrefSlug": hslug},
            "away": {"name": aw.get("text", ""), "fbrefId": aid, "fbrefSlug": aslug},
            "score": score, "homeScore": home_score, "awayScore": away_score,
            "played": played,
            "attendance": cells.get("attendance", {}).get("text", ""),
            "venue": cells.get("venue", {}).get("text", ""),
            "referee": cells.get("referee", {}).get("text", ""),
            "matchId": mid,
            "reportUrl": (BASE + href) if href else None,
        })
    return matches


def parse_league_fixtures(html):
    s = BS(html, "html.parser")
    tables = s.find_all("table", id=re.compile(r"^sched_"))
    matches = []
    for t in tables:
        matches.extend(parse_schedule_table(t))
    return {"season": "2026-2027", "competition": "La Liga", "matches": matches}


def parse_keeperadv(html):
    s = BS(html, "html.parser")
    out = {}
    for t in s.find_all("table", id=re.compile(r"stats_squads_keeper_adv")):
        key = "for" if t.get("id", "").endswith("_for") else "against"
        heads, rows = table_rows(t)
        teams = []
        for r in rows:
            team = next((c for c in r if c.get("href") and "/squads/" in c["href"]), None)
            fid, slug = squad_from_href(team["href"]) if team else (None, None)
            d = {re.sub(r"[^a-z0-9]+", "_", h.lower()).strip("_"): c["text"] for h, c in zip(heads, r)}
            d["team"] = team["text"] if team else ""
            d["fbrefId"], d["fbrefSlug"] = fid, slug
            teams.append(d)
        out[key] = {"headers": heads, "teams": teams}
    return {"season": "2026-2027", "competition": "La Liga", "keeper_adv": out}


def parse_club_schedule(html):
    """Club all-comps schedule: table#matchlogs_for, team-relative rows."""
    s = BS(html, "html.parser")
    matches = []
    for t in s.find_all("table", id="matchlogs_for"):
        heads, rows = table_rows(t)
        for r in rows:
            cells = {re.sub(r"[^a-z0-9]+", "_", h.lower()).strip("_"): c for h, c in zip(heads, r)}
            if cells.get("date", {}).get("text", "") in ("", "Date"):
                continue
            rep = cells.get("match_report", {})
            href = rep.get("href") or ""
            if not re.search(r"/en/matches/[0-9a-f]{6,}/", href):
                href = ""
            opp = cells.get("opponent", {})
            oid, oslug = squad_from_href(opp.get("href", ""))
            matches.append({
                "date": cells.get("date", {}).get("text", ""),
                "time": cells.get("start_time", cells.get("time", {})).get("text", ""),
                "comp": cells.get("comp", {}).get("text", ""),
                "round": cells.get("round", {}).get("text", ""),
                "day": cells.get("dayofweek", cells.get("day", {})).get("text", ""),
                "venue": cells.get("venue", {}).get("text", ""),
                "result": cells.get("result", {}).get("text", ""),
                "GF": (cells.get("goals_for") or cells.get("gf", {})).get("text", ""),
                "GA": (cells.get("goals_against") or cells.get("ga", {})).get("text", ""),
                "opponent": {"name": opp.get("text", ""), "fbrefId": oid, "fbrefSlug": oslug},
                "possession": cells.get("possession", {}).get("text", ""),
                "attendance": cells.get("attendance", {}).get("text", ""),
                "captain": cells.get("captain", {}).get("text", ""),
                "formation": cells.get("formation", {}).get("text", ""),
                "oppFormation": cells.get("opp_formation", {}).get("text", ""),
                "referee": cells.get("referee", {}).get("text", ""),
                "matchId": match_id_from_href(href),
                "reportUrl": (BASE + href) if href else None,
                "played": bool(href),
            })
    return {"season": "2026-2027", "matches": matches}


def parse_club_matchlog(html):
    """shooting / keeper / misc matchlogs: capture all stats tables."""
    s = BS(html, "html.parser")
    tables = []
    for t in s.find_all("table", class_="stats_table"):
        cap = t.find("caption")
        heads, rows = table_rows(t)
        tables.append({
            "id": t.get("id"),
            "caption": cap.get_text(" ", strip=True) if cap else None,
            "headers": heads,
            "rows": [[c["text"] for c in r] for r in rows],
        })
    return {"season": "2026-2027", "tables": tables}


def parse_club_stats(html):
    """club all_comps stats page -> players.json + keeper-squad.json content."""
    s = BS(html, "html.parser")
    result = {}
    for tid in ["stats_standard_combined", "stats_standard_12",
                "stats_keeper_combined", "stats_keeper_12",
                "stats_standard", "stats_keeper"]:
        t = s.find("table", id=tid)
        if not t:
            continue
        cap = t.find("caption")
        heads, rows = table_rows(t)
        result[tid] = {
            "caption": cap.get_text(" ", strip=True) if cap else None,
            "headers": heads,
            "rows": [[dict(c) for c in r] for r in rows],
        }
    return result


def parse_match_report(html):
    s = BS(html, "html.parser")
    out = {}
    # scorebox
    sb = s.find("div", class_="scorebox")
    if sb:
        out["scorebox"] = cell_text(sb)
        teams = sb.select(".team")
        out["teams"] = [cell_text(t) for t in teams]
        meta = sb.select(".scorebox_meta, .scorebox_title, p")
        out["meta"] = [cell_text(m) for m in meta if cell_text(m)]
    # all stat tables
    tables = []
    for t in s.find_all("table", class_="stats_table"):
        cap = t.find("caption")
        heads, rows = table_rows(t)
        tables.append({
            "id": t.get("id"),
            "caption": cap.get_text(" ", strip=True) if cap else None,
            "headers": heads,
            "rows": [[c["text"] for c in r] for r in rows],
        })
    out["tables"] = tables
    # scorers from comments/scorebox links
    out["scorers"] = []
    for a in s.select(".scorebox a[href*='/players/'], .game_goal a[href*='/players/']"):
        out["scorers"].append({"name": cell_text(a), "href": urlparse(a["href"]).path})
    return out


PARSERS = {
    "league_table": parse_league_table,
    "league_fixtures": parse_league_fixtures,
    "league_keeperadv": parse_keeperadv,
    "club_schedule": parse_club_schedule,
    "club_matchlog": parse_club_matchlog,
    "club_stats": parse_club_stats,
    "match_report": parse_match_report,
}


def main():
    tmpfile, kind, html_out = sys.argv[1], sys.argv[2], sys.argv[3]
    outs = sys.argv[4:]
    html = load_html(tmpfile)
    os.makedirs(os.path.dirname(html_out), exist_ok=True)
    with open(html_out, "w", encoding="utf-8") as f:
        f.write(html)
    parsed = PARSERS[kind](html)
    if kind == "club_stats":
        # split into players.json (standard) + keeper-squad.json (keeper tables)
        players = {k: v for k, v in parsed.items()
                   if "keeper" not in k and k.startswith("stats_standard")}
        keepers = {k: v for k, v in parsed.items() if "keeper" in k}
        save(outs[0], players)
        if len(outs) > 1:
            save(outs[1], keepers)
    else:
        save(outs[0], parsed)
    print("OK", kind, "->", outs)


if __name__ == "__main__":
    main()
