# -*- coding: utf-8 -*-
"""Apply a batch spec file: JSON list of
{tmp, kind, slug, log?} -> ingest each into data/raw/.

kind: club_schedule | club_matchlog | club_stats | match_report | league_*
For club_matchlog, `log` = shooting|keeper|misc -> {slug}/{log}.json
club_stats -> players.json + keeper-squad.json
match_report -> data/raw/matches/2026-2027/{matchId}.json (matchId from tmp URL not known;
  caller passes `matchId`)
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")

def run(spec):
    tmp = spec["tmp"]
    kind = spec["kind"]
    slug = spec.get("slug")
    html_out = os.path.join(ROOT, "data", "raw_html",
                            "clubs" if slug else "league",
                            f"{slug or kind}.html")
    if kind == "club_schedule":
        out = os.path.join(ROOT, "data", "raw", "clubs", slug, "2026-2027", "schedule.json")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, out]
    elif kind == "club_matchlog":
        out = os.path.join(ROOT, "data", "raw", "clubs", slug, "2026-2027", f"{spec['log']}.json")
        html_out = html_out.replace(".html", f"-{spec['log']}.html")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, out]
    elif kind == "club_stats":
        d = os.path.join(ROOT, "data", "raw", "clubs", slug, "2026-2027")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, os.path.join(d, "players.json"),
                os.path.join(d, "keeper-squad.json")]
    elif kind == "match_report":
        out = os.path.join(ROOT, "data", "raw", "matches", "2026-2027", f"{spec['matchId']}.json")
        html_out = os.path.join(ROOT, "data", "raw_html", "matches", f"{spec['matchId']}.html")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, out]
    else:
        raise ValueError(kind)
    r = subprocess.run(args, capture_output=True, text=True)
    print(("OK " if r.returncode == 0 else "FAIL ") + kind + " " + str(spec.get("slug") or spec.get("matchId")), r.stderr.strip()[:200])
    return r.returncode == 0

def main():
    specs = json.load(open(sys.argv[1], encoding="utf-8"))
    ok = sum(run(s) for s in specs)
    print(f"{ok}/{len(specs)} ingested")

if __name__ == "__main__":
    main()
