#!/usr/bin/env python3
"""Index finished cup and European matches that have no detailed report.

La Liga matches without a report are read from public/data/league-mw/<season>.json.
Other competitions only appear inside the club dossiers, so this collects them into
public/data/basic-matches.json, keyed by match id. It reads existing data only and adds nothing.
"""

from __future__ import annotations

import json
from typing import Any

from la_liga_config import PUBLIC_DATA_DIR

OUT_PATH = PUBLIC_DATA_DIR / "basic-matches.json"


def collect_basic_matches() -> dict[str, dict[str, Any]]:
    matches: dict[str, dict[str, Any]] = {}
    for path in sorted((PUBLIC_DATA_DIR / "club").glob("*.json")):
        dossier = json.loads(path.read_text(encoding="utf-8"))
        club = dossier["club"]
        own = {"Slug": club["slug"], "Name": club["name"], "NameTh": club["nameTh"], "Logo": club["logo"]}
        for m in dossier.get("matches", []):
            if m.get("compGroup") == "laliga" or m.get("status") != "played" or m.get("hasDetail"):
                continue
            if m.get("gf") is None or m.get("ga") is None or m["id"] in matches:
                continue
            opponent = {k: m.get(f"opponent{k}") for k in own}
            # A neutral venue ("N") has no home side; the dossier's club is listed first.
            away_from_home = m.get("venue") == "A"
            home, away = (opponent, own) if away_from_home else (own, opponent)
            goals = (m["ga"], m["gf"]) if away_from_home else (m["gf"], m["ga"])
            matches[m["id"]] = {
                "id": m["id"],
                "season": m["season"],
                "matchweek": m.get("matchweek"),
                "round": m.get("round"),
                "date": m["date"],
                "timeBkk": m.get("timeBkk"),
                "status": "played",
                "compGroup": m["compGroup"],
                "competition": m["competition"],
                **{f"home{k}": v for k, v in home.items()},
                **{f"away{k}": v for k, v in away.items()},
                "homeGoals": goals[0],
                "awayGoals": goals[1],
            }
    return dict(sorted(matches.items(), key=lambda kv: (kv[1]["date"], kv[0]), reverse=True))


def main() -> None:
    matches = collect_basic_matches()
    OUT_PATH.write_text(json.dumps(matches, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"basic-matches.json: {len(matches)} matches")


if __name__ == "__main__":
    main()
