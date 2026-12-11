"""Import official UEFA Champions League passing matrices from cached TPD PDFs.

With PyMuPDF installed, run python scripts/import_uefa_passing.py <pdf-directory>.
The normalized matrices go into the existing tactical caches for merge_tactical.py.
"""
from __future__ import annotations

import argparse
import json
import re
from calendar import month_name
from datetime import date
from pathlib import Path
from typing import NamedTuple

import pymupdf

from la_liga_config import LATEST_SEASON, RAW_DIR, write_json


class Word(NamedTuple):
    left: float
    top: float
    right: float
    bottom: float
    value: str

    @property
    def x(self) -> float:
        return (self.left + self.right) / 2

    @property
    def y(self) -> float:
        return (self.top + self.bottom) / 2


def _row(words: list[Word], y: float) -> list[Word]:
    return sorted((word for word in words if abs(word.y - y) < 2.5), key=lambda word: word.x)


def _column_value(row: list[Word], header: Word) -> str | None:
    values = [word.value for word in row if abs(word.x - header.x) < 4]
    if len(values) > 1:
        raise ValueError(f"Ambiguous cell near {header.value}: {values}")
    return values[0] if values else None


def _parse_team(words: list[Word], start: Word, end: Word, team: dict) -> dict:
    header = _row(words, start.y)
    pc_headers = [word for word in header if word.value == "PC"]
    if len(pc_headers) != 4:
        raise ValueError("Expected four printed passes-completed columns")
    columns = [word for word in header if start.x < word.x < pc_headers[0].x and word.value.isdecimal()]
    numbers = [int(word.value) for word in columns]
    if len(numbers) < 11 or len(numbers) != len(set(numbers)):
        raise ValueError(f"Invalid shirt numbers: {numbers}")

    lineup = {player["number"]: player for player in team["lineup"]}
    roster = {player["number"]: player for player in team["lineup"] + team["bench"]}
    if set(numbers[:11]) != lineup.keys() or not set(numbers) <= roster.keys():
        raise ValueError(f"UEFA passing table disagrees with roster: {numbers} vs {sorted(roster)}")

    times = sorted(
        (
            word for word in words
            if start.y < word.y < end.y
            and abs(word.x - start.x) < 15
            and re.fullmatch(r"\d{1,3}'\d{2}\x22", word.value)
        ),
        key=lambda word: word.y,
    )
    if len(times) != len(columns):
        raise ValueError(f"Expected {len(columns)} players, got {len(times)}")

    nodes, edges = [], []
    completed_total = 0
    received = dict.fromkeys(numbers, 0)
    for number, time in zip(numbers, times):
        row = _row(words, time.y)
        jersey = [word.value for word in row if 10 < time.x - word.x < 28 and word.value.isdecimal()]
        if jersey != [str(number)]:
            raise ValueError(f"Wrong shirt number in row {number}: {jersey}")

        completed = 0
        for recipient, column in zip(numbers, columns):
            value = _column_value(row, column)
            if recipient == number:
                if value is not None:
                    raise ValueError(f"Expected blank diagonal for #{number}, got {value}")
                continue
            if value is None:
                raise ValueError(f"Missing cell #{number} to #{recipient}")
            count = 0 if value == "-" else int(value)
            if count:
                edges.append({"from": str(number), "to": str(recipient), "count": count})
                completed += count
                received[recipient] += count

        published = int(_column_value(row, pc_headers[-1]))
        if completed > published:
            raise ValueError(f"#{number} row sum {completed} exceeds printed total {published}")
        completed_total += published
        nodes.append({"id": str(number), "name": roster[number]["name"], "number": number, "passes": completed})

    totals = _row(words, end.y)
    for recipient, column in zip(numbers, columns):
        if str(received[recipient]) != _column_value(totals, column):
            raise ValueError(f"#{recipient} column sum differs from printed total")
    if str(completed_total) != _column_value(totals, pc_headers[-1]):
        raise ValueError("Team completed-pass sum differs from printed total")
    return {"nodes": nodes, "edges": edges, "unpairedPasses": completed_total - sum(received.values())}


def parse_passing_pdf(path: Path, report: dict, source_url: str) -> dict:
    with pymupdf.open(path) as document:
        if len(document) != 1:
            raise ValueError("Expected a one-page UEFA passing report")
        page = document[0]
        heading = page.get_text(sort=True)[:400]
        match_date = date.fromisoformat(report["date"])
        score = rf'\b{report["home"]["goals"]}\s*-\s*{report["away"]["goals"]}\b'
        date_label = f"{match_date.day:02} {month_name[match_date.month]} {match_date.year}"
        if (
            "Passing Distribution" not in heading
            or not re.search(rf"Matchday {report['matchweek']}\s*-", heading)
            or date_label not in heading
            or not re.search(score, heading)
        ):
            raise ValueError(f"UEFA passing heading differs from report: {heading[:180]!r}")

        words = [Word(*item[:5]) for item in page.get_text("words")]
        headers = sorted((word for word in words if word.value == "From"), key=lambda word: word.y)
        starts = [
            next(word for word in _row(words, header.y) if word.value == "PT")
            for header in headers
        ]
        ends = sorted((word for word in words if word.value == "received:"), key=lambda word: word.y)
        if len(starts) != 2 or len(ends) != 2:
            raise ValueError("Expected two printed passing tables")
        return {
            "layout": "distribution",
            "sourceUrl": source_url,
            **{
                side: _parse_team(words, start, end, report[side])
                for side, start, end in zip(("home", "away"), starts, ends)
            },
        }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf_directory", type=Path)
    args = parser.parse_args()
    season_dir = RAW_DIR / LATEST_SEASON
    report_paths = (season_dir / "europe-matches").glob("*.json")
    matches = {}
    for path in report_paths:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data["report"]["competition"] == "UEFA Champions League":
            matches[data["sources"]["uefaMatch"].split("/")[-1]] = data["report"]

    updates = {}
    for path in sorted(args.pdf_directory.glob("*_TPD.pdf")):
        uefa_id = path.stem.split("_")[0]
        report = matches[uefa_id]
        cache_path = season_dir / "tactical" / f"{report['id']}.json"
        cache = json.loads(cache_path.read_text(encoding="utf-8"))
        if any((cache.get(key) or {}).get("passNetwork") for key in ("tactical", "fotmob", "whoscored")):
            print(f"{uefa_id}: preserved existing pitch network")
            continue
        try:
            network = parse_passing_pdf(
                path, report, f"https://www.uefa.com/newsfiles/UCL/{LATEST_SEASON[-4:]}/{path.name}",
            )
        except (ValueError, StopIteration) as error:
            raise ValueError(f"{uefa_id} ({report['id']}): {error}") from error
        cache["uefaPassNetwork"] = network
        updates[cache_path] = cache
        totals = [sum(edge["count"] for edge in network[side]["edges"]) for side in ("home", "away")]
        unpaired = [network[side]["unpairedPasses"] for side in ("home", "away")]
        print(f"{uefa_id} ({report['id']}): {totals[0]}–{totals[1]} paired passes ({unpaired[0]}–{unpaired[1]} unpaired)")

    if not updates:
        parser.exit(message="No new passing distributions imported.\n")
    for path, cache in updates.items():
        write_json(path, cache)


if __name__ == "__main__":
    main()
