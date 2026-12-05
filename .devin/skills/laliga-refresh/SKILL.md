---
name: laliga-refresh
description: Incremental update of La Liga 2026-2027 fbref data after each matchweek. Use when user says "อัพเดตข้อมูล" / asks to refresh laligastats data. Covers Firecrawl scraping rules, batch workflow, ingest, build, validation.
---

# La Liga data refresh (matchweek ended)

Project root: `C:\Users\DELL\Desktop\Laliga`. Season: `2026-2027`.

## Hard rules (from user)

- fbref/WhoScored only via **Firecrawl MCP** (`firecrawl_scrape`). Never curl/requests/Playwright (Cloudflare).
- Every scrape: `formats: ["rawHtml"]`, `maxAge: 0`.
- Rate: max ~13 req/min → **5 parallel scrapes per batch, ~25s gap** between batches.
- Resumable: skip files already in `data/raw/` (unless `--force` equivalent = delete target first).
- Windows: always `python -X utf8`.
- Never print/commit `FIRECRAWL_API_KEY`.

## Pipeline

### 1. League-level pages (always refetch — they change weekly)

Force-refresh these 3 (delete old JSONs or overwrite):
- `data/raw/league/2026-2027/table.json` ← `/en/comps/12/2026-2027/2026-2027-La-Liga-Stats`
- `data/raw/league/2026-2027/fixtures.json` ← `/en/comps/12/2026-2027/schedule/2026-2027-La-Liga-Scores-and-Fixtures`
- `data/raw/league/2026-2027/keeperadv.json` ← `/en/comps/12/2026-2027/keepersadv/La-Liga-Stats`

Ingest kinds: `league_table`, `league_fixtures`, `league_keeperadv` via `tools/ingest.py <tmp> <kind> <html_out> <json_out>`.

### 2. New match reports

Played fixtures = rows in fixtures.json with scores. Target: `data/raw/matches/2026-2027/{matchId}.json`.

Find pending:
```bash
python -X utf8 -c "
import json,os
m=json.load(open('data/manifest.json',encoding='utf-8'))
done=set(os.listdir('data/raw/matches/2026-2027'))
pend=[e for e in m if e.get('kind')=='match_report' and e['matchId']+'.json' not in done]
print(len(pend))
for e in pend[:5]: print(e['url'])
"
```
NOTE: manifest.json is static (142 entries). For matches beyond initial scrape, regenerate pending list from fresh fixtures.json — matchIds are the 8-hex segment in `/en/matches/{id}/` URLs on the schedule page.

Per batch of ≤5 URLs: 5 parallel `firecrawl_scrape`, then:
```bash
python -X utf8 tools/auto_batch.py 600   # scans temp overflow dirs -> data/batch.json
python -X utf8 tools/apply_batch.py data/batch.json
```
Expect `OK match_report {id}` lines. Rate-limit failures: retry singly after ~60s pause.

Gotcha: fbref names some fixtures "El Clásico" / "El Derbi Madrileño" instead of "X vs. Y" — matchId extraction must come from URL, not title.

### 3. Club pages (20 clubs × 5 pages)

Per club (`fbrefSlug`/`fbrefId` from `data/clubs.json`, only `inCurrentSeason: true`):
- `schedule.json` ← `/en/squads/{id}/2026-2027/matchlogs/all_comps/schedule/{Club}-Scores-and-Fixtures-All-Competitions` (kind `club_schedule`)
- `shooting.json`, `keeper.json`, `misc.json` ← same path pattern with `{Club}-Match-Logs-All-Competitions`, kind `club_matchlog`, `log`=shooting|keeper|misc
- `players.json` + `keeper-squad.json` ← `/en/squads/{id}/2026-2027/all_comps/{Club}-Stats-All-Competitions`, kind `club_stats` (one fetch → two outputs)

Club matchlogs change every week → refetch all 20 (or at minimum clubs that played). 100 fetches ≈ 20 batches of 5.

### 4. xG (Understat) — optional, fail-fast

Probe `https://understat.com/league/La_liga/2026` once. If response is "We will come back soon"/blocked → skip, xG stays null. **Do not retry.**

### 5. Build + validate

```bash
python -X utf8 scripts/build_all.py
python -X utf8 scripts/refresh.py --validate-only
```
Validation must print `ALL VALIDATION CHECKS PASSED` / `errorCount: 0`.

### 6. Report (Thai)

Report: counts OK/FAIL, validation result, missing items. MP cross-check: sum of played matches per team must equal `MP` in table.json (watch name variants: `Racing Santander`=`Racing Sant`, `Deportivo A Coruña`=`Dep. A Coruña`).

## Key files

- `data/clubs.json` — 33 clubs registry (20 `inCurrentSeason`), fbrefId/fbrefSlug/nameTh/colors
- `data/manifest.json` — initial 242-URL fetch manifest (static, regenerate for new matches)
- `tools/ingest.py` — rawHtml JSON → parsed JSON (kinds above)
- `tools/apply_batch.py <spec.json>` — batch ingest runner
- `tools/auto_batch.py [window_sec]` — auto-detect pending match reports from temp overflow dir → `data/batch.json`
- `data/raw/{league,clubs,matches}/` — raw parsed JSON; `data/raw_html/` — raw HTML dumps
- `scripts/{build_all,refresh}.py` — build outputs to `data/built/` + `public/data/`

## Env quirks

- Firecrawl MCP scrape output >~300KB truncates to `C:\Users\DELL\AppData\Local\Temp\devin.exe-overflows\{hash}\content.txt` — auto_batch reads these.
- Overflow dir contains `shell-*` junk entries — scripts already filter by JSON-parse + matchId regex.
