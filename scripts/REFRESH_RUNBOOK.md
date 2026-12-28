# La Liga Stats — Data Refresh & Pipeline Runbook

This runbook documents the end-to-end Python data pipeline for **La Liga Stats** (`laligastats.pages.dev`), covering Phase 1 (2026–2027 skeleton), Phase 2 (historical backfill 2014–2015 through 2025–2026), and Phase 3 (WhoScored + FotMob tactical enrichment).

---

## 1. Competition IDs & Sources

| Group | Competition | FBref Comp ID | URL / Source |
| :--- | :--- | :--- | :--- |
| `laliga` | La Liga | `12` | `https://fbref.com/en/comps/12/{season}/{season}-La-Liga-Stats` |
| `copa_del_rey` | Copa del Rey | `c569` | FBref club matchlogs (`Copa del Rey`) |
| `supercopa` | Supercopa de España | `c646` | FBref club matchlogs (`Supercopa de España`) |
| `europe` | UEFA Champions League | `c8` | FBref club matchlogs (`Champions Lg`) |
| `europe` | UEFA Europa League | `c19` | FBref club matchlogs (`Europa Lg`) |
| `europe` | UEFA Conference League | `c882` | FBref club matchlogs (`Conf League`) |
| `europe` | UEFA Super Cup | `c122` | FBref club matchlogs (`UEFA Super Cup`) |
| `europe` | FIFA Club World Cup | `c719` | FBref club matchlogs (`Club World Cup`) |

- **Understat xG**: `https://understat.com/league/La_liga/{start_year}` (falls back to `null` when blocked).
- **Zero-key Schedule Mirror**: `https://raw.githubusercontent.com/openfootball/football.json/master/{short}/es.1.json`.
- **Firecrawl Scrape Settings**: Always pass `formats: ["rawHtml"]` and `maxAge: 0` when `FIRECRAWL_API_KEY` is configured.

---

## 2. Standard Weekly Refresh (Phase 1 / Ongoing)

```bash
# Optional: set FIRECRAWL_API_KEY for fresh FBref HTML scrapes
# export FIRECRAWL_API_KEY="fc-..."

# 1. Full orchestrator (fetch -> understat -> reconcile/build -> retry detail + xG/tactical -> merge -> validate)
python scripts/refresh.py --season 2026-2027

# 2. Validation gate only (zero network)
python scripts/refresh.py --validate-only
```

### Individual Pipeline Steps

```bash
python scripts/fetch_fbref.py --season 2026-2027
python scripts/fetch_understat.py --season 2026-2027
python scripts/build_all.py --season 2026-2027
python scripts/fetch_fbref_matches.py --season 2026-2027 --limit 25  # when FIRECRAWL_API_KEY is configured
python scripts/fetch_tactical.py --season 2026-2027
python scripts/build_storylines.py
python scripts/merge_tactical.py --season 2026-2027
python scripts/refresh.py --validate-only
```

The scheduled refresh must run `scripts/refresh.py --season 2026-2027` for every
eligible pass, including later passes with no newly finished fixtures. The builder
reconciles each current fixture snapshot against the OpenFootball schedule mirror
and previously published match reports before rebuilding league matchweeks, form,
standings and club pages. It preserves confirmed scores when a live schedule is
late, records score provenance, and stops on conflicting confirmed scores. It then
retries up to 25 uncached FBref reports when `FIRECRAWL_API_KEY` is configured and
retries FotMob/WhoScored match detail for every confirmed played fixture. Cached
reports and tactical data are merged after retrieval, so missing detail and xG can
arrive on a later pass without a new FT.

For time-based run gating, compare the current instant and each candidate kickoff
in `Europe/Madrid` (including daylight-saving time). A fixture is eligible only
after its scheduled kickoff; a calendar-date comparison alone is insufficient.
Keep running subsequent scheduled passes while reports or xG/detail are missing.

---

## 3. Phase 2 — Historical Backfill (`2014-2015` → `2025-2026`)

1. Set `FIRECRAWL_API_KEY` in the environment.
2. Iterate historical seasons from `2014-2015` through `2025-2026`:
   ```bash
   for s in 2014-2015 2015-2016 2016-2017 2017-2018 2018-2019 2019-2020 2020-2021 2021-2022 2022-2023 2023-2024 2024-2025 2025-2026; do
     python scripts/fetch_fbref.py --season $s
     python scripts/fetch_understat.py --season $s
   done
   python scripts/build_all.py --season 2026-2027
   python scripts/refresh.py --validate-only
   ```
3. Verify `data/clubs.json` seasons array contains **only** top-flight La Liga campaigns (never Segunda División).

---

## 4. Phase 3 — Tactical Enrichment (WhoScored + FotMob)

1. `fetch_tactical.py` maps played La Liga matches by `(date, norm_name(home), norm_name(away))` using Spanish-aware accent & suffix normalization (`CF`, `CD`, `UD`, `RCD`, `CA`, `SD`, `RC`, `Real`, `Club`, `Deportivo`, `Balompié`).
2. Save per-match tactical payloads to `data/raw/{season}/tactical/{matchId}.json` with `whoscored` and/or `fotmob` blocks (WhoScored-only fallback is supported when FotMob is absent).
3. Run `python scripts/merge_tactical.py --season 2026-2027` to enrich `public/data/match/{matchId}.json` with `passNetwork`, `shots`, `xgFlow`, and `momentum`.

---

## 5. Validation Gate Checklist (`refresh.py --validate-only`)

The validation gate fails with non-zero exit code if ANY check fails:
1. All JSON files under `data/` and `public/data/` parse cleanly as UTF-8 JSON.
2. `public/data/manifest.json` has `coverageFrom == "2014-2015"` and `latestSeason == "2026-2027"`.
3. All 20 current `2026-2027` clubs appear in `public/data/league-mw/2026-2027.json` standings.
4. Every club in `data/clubs.json` (current + historical) has `public/data/club/<slug>.json`.
5. Every logo referenced in `data/clubs.json` plus `public/logos/laliga.svg` exists on disk.
6. Zero forbidden legacy English-league strings (`Premier League`, `Man Utd`, `FA Cup`, `EFL Cup`, `eplstats`) appear anywhere in `public/data/**`.
7. Every floating-point value across all runtime JSON files obeys strict 2-decimal precision (`round(v, 2) == v`), while integer fields remain integers.
