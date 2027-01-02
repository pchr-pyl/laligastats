# -*- coding: utf-8 -*-
"""Apply a batch spec file: JSON list of
{tmp, kind, slug, log?} -> ingest each into data/raw/.

kind: club_schedule | club_matchlog | club_stats | match_report | league_*
For club_matchlog, `log` = shooting|keeper|misc -> {slug}/{log}.json
club_stats -> players.json + keeper-squad.json
match_report -> data/raw/matches/2026-2027/{matchId}.json (matchId from tmp URL not known;
  caller passes `matchId`)
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
SAFE_SEGMENT_RE = re.compile(r"^[a-zA-Z0-9_-]+$")


def _validate_segment(value, label):
    if not isinstance(value, str) or not SAFE_SEGMENT_RE.match(value):
        raise ValueError(f"Invalid {label}: {value!r}")
    return value

def run(spec):
    tmp = spec["tmp"]
    kind = _validate_segment(spec["kind"], "kind")
    slug = _validate_segment(spec["slug"], "slug") if spec.get("slug") is not None else None
    html_out = os.path.join(ROOT, "data", "raw_html",
                            "clubs" if slug else "league",
                            f"{slug or kind}.html")
    if kind == "club_schedule":
        if not slug:
            raise ValueError("slug is required for club_schedule")
        out = os.path.join(ROOT, "data", "raw", "clubs", slug, "2026-2027", "schedule.json")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, out]
    elif kind == "club_matchlog":
        if not slug:
            raise ValueError("slug is required for club_matchlog")
        log = _validate_segment(spec.get("log"), "log")
        out = os.path.join(ROOT, "data", "raw", "clubs", slug, "2026-2027", f"{log}.json")
        html_out = html_out.replace(".html", f"-{log}.html")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, out]
    elif kind == "club_stats":
        if not slug:
            raise ValueError("slug is required for club_stats")
        d = os.path.join(ROOT, "data", "raw", "clubs", slug, "2026-2027")
        args = [sys.executable, "-X", "utf8", os.path.join(TOOLS, "ingest.py"),
                tmp, kind, html_out, os.path.join(d, "players.json"),
                os.path.join(d, "keeper-squad.json")]
    elif kind == "match_report":
        match_id = _validate_segment(spec.get("matchId"), "matchId")
        out = os.path.join(ROOT, "data", "raw", "matches", "2026-2027", f"{match_id}.json")
        html_out = os.path.join(ROOT, "data", "raw_html", "matches", f"{match_id}.html")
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
