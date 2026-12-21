# HANDOFF

## Latest verified state — 2026-12-17, Orca worker task_01c2edf051fb (Copa del Rey R32 Dec 15–16 + FotMob xG refresh)
- Verified all tracked competitions as of 2026-12-17 09:10 ICT (02:10 UTC):
  - **La Liga (`2026-2027`)**: 162/380 played through MW16 (unchanged; MW17 kicks off Dec 19). All 162 played matches remain 100% complete (events, stats, lineups, players, tactical, xG).
  - **FotMob La Liga xG table**: refreshed `data/raw/2026-2027/fotmob_table.json` (Espanyol xG 17.74→17.73 / xGA 21.01→20.95 / xPTS 20.04→20.07; Celta Vigo xG 18.65→18.59 / xGA 24.42→24.41 / xPTS 18.73→18.70).
  - **UEFA (`europe.json`)**: unchanged (UCL MD6 & UEL MD6 complete at MP=6; UECL MD6 Ajax vs Getafe kicks off 2026-12-17 20:00 UTC).
  - **Copa del Rey Round of 32 (Dec 15–16)**: added `scripts/fetch_copa_matches.py` and wired `copa-matches/` into `scripts/build_all.py` + `scripts/merge_tactical.py` for all **11 newly completed matches** involving La Liga clubs (double-confirmed via FotMob + BeSoccer/RFEF/Sport/Goal/Flashscore), each with full match report (lineups, bench, events, 24 team stats, 31–34 players, venue/attendance/referee) and FotMob tactical overlay (in-play shots, xG flow, momentum, boxTouches, passAcc, duelsWon, dribbles; penalty shootout kicks excluded from in-play xG/shots):
    - Dec 15: CE Europa 1–0 Málaga (`fotmob-1000025107`), Zamora 0–3 Real Betis (`fotmob-1000025108`), Antequera 1–1 Villarreal [Pen 4–2] (`fotmob-1000025097`), Cartagena 1–1 Sevilla [Pen 0–2] (`fotmob-1000025099`), Real Zaragoza 0–3 Barcelona (`fotmob-1000025101`).
    - Dec 16: Girona 0–3 Deportivo Alavés (`fotmob-1000025110`), Reus 1–2 Real Sociedad (`fotmob-1000025100`), Arosa SC 0–5 Atlético Madrid (`fotmob-1000025096`), CD Mirandés 1–2 Deportivo La Coruña (`fotmob-1000025103`), Rayo Majadahonda 2–1 Osasuna (`fotmob-1000025104`), Sant Andreu 1–2 Valencia (`fotmob-1000025102`).
    - Remaining tonight (2026-12-17 20:00 UTC): Granada vs Athletic Club, Real Ávila vs Real Madrid.
  - **Bug fix (`scripts/build_all.py`)**: stripped parenthetical penalty shootout notation in `_parse_int` (e.g., `"4 (3)"` → `4`), fixing Rayo Vallecano's Dec 1 Copa del Rey score vs Europa (`43–44` → `4–4`, Copa del Rey GF/GA `46–46` → `7–6`).
- Verified:
  - `python -X utf8 scripts/refresh.py --validate-only`: passed 100% (`286` JSON files, `13` seasons, `33` dossiers, `162` La Liga match details, `34` logos, `0` errors).
  - `merge_tactical.py`: `222` merged (`151` Sofascore + `71` FotMob = `162` La Liga + `49` Europe + `11` Copa del Rey), `0` skipped, `0` cleared.
  - `npm run typecheck`: passed, 0 errors.
  - `npm run build`: passed (`309/309` static pages exported to `out/`).
- Source limitations: `FIRECRAWL_API_KEY` not present in worktree `.env.local` (FBref club squad `players.json` & `players-compare/2026-2027.json` remain at prior Dec 8 dump); Understat remains unavailable (FotMob xG table active); FotMob pass-network endpoint remains unavailable (401).
- Pending / next: commit, push to `origin/main`, deploy `out/` via Wrangler to Cloudflare Pages (`laligastats`), verify live site. After 2026-12-17 night matches finish, refresh UECL MD6 (Ajax vs Getafe) + remaining 2 Copa del Rey R32 matches (Athletic Club, Real Madrid), then MW17 (Dec 19–21).

## Previous verified state — 2026-12-15, Orca worker task_1e828f4895e1 (Premier League sister-site cross-link)
- Added accessible, bilingual (EN/TH) same-tab cross-site navigation linking to `https://eplstats.pages.dev` (`EPL_SITE_ORIGIN` in `src/lib/site.ts`, i18n keys in `src/lib/i18n.ts`):
  - Top `Navbar` (`src/components/Navbar.tsx`): pill button (`hidden sm:inline-flex`) in right controls with `ArrowLeftRight` icon, showing `EPL` (`sm`–`1359px`) / `Premier League` (`>= 1360px`) in EN and `พรีเมียร์ลีก` in TH, with full `aria-label` / `title` (`Switch to Premier League Stats` / `สลับไปดูสถิติพรีเมียร์ลีก`).
  - Mobile nav drawer (`src/components/Navbar.tsx`, `sm:hidden`): full-width link card below a hairline divider showing `Premier League` / `พรีเมียร์ลีก` and `eplstats.pages.dev` so `<640px` mobile headers stay uncrowded.
  - Shared `<footer>` (`src/app/layout.tsx` via `SisterLeagueFooterLink`): subtle bilingual link (`Premier League` / `พรีเมียร์ลีก`).
- Verified:
  - `npm run typecheck` (`tsc --noEmit`): passed, 0 errors.
  - `python -X utf8 scripts/refresh.py --validate-only`: passed 100% (275 JSON files, 13 seasons, 33 dossiers, 162 match details, 34 logos, 0 errors).
  - `npm run build`: passed (309/309 static pages exported to `out/`, Next.js lint & type validity clean).
  - Playwright rendered verification on served `out/` across 15 viewport/language checks (`1440`, `1360`, `1280`, `1024`, `768`, `640`, `375` closed & open drawer, EN & TH, light & dark): 0 page errors, 0 horizontal overflow, 0 overlaps, crisp single-row header and mobile drawer verified via screenshots.
- Published (2026-12-15, Orca worker task_da2d62f35278): Owner approved publishing to `origin/main` for Cloudflare Pages production deployment (`https://laligastats.pages.dev`). No data files touched.
- Next command: Verify live deployment at `https://laligastats.pages.dev`.

## Previous verified state — 2026-12-08, Devin (production UI + data audit)
- Browser-verified production `laligastats.pages.dev` (Playwright, 1440x900): Results·Matchweek 15 renders all 10 matches with correct scores; opened Match Detail modal for each — all 10 show correct FT score, xG, venue, attendance, referee, events timeline, and tab bar (Facts/Lineups/Passing map/Stats/Shot map/Players/H2H). Sevilla–Málaga (`10a8e8bc`) additionally verified Stats (17 rows), Lineups pitch, Shot map (`Source: Sofascore`, 17 vs 10 shots, xG flow 2.33/0.38). 0 console errors.
- Data audit: fetched all 151 played `public/data/match/*.json` from production and diffed vs validated local — 0 diffs on score/status/date; `league-mw/2026-2027.json` 380 fixtures identical, 151 played all scored. Minor observation: Sevilla–Málaga shot map shows Málaga 10 shots vs Stats tab Total Shots 9 (different counting scope, not a score error).
- No code/data changes this session; working tree unchanged apart from pre-existing uncommitted icon/scratch files.

## Previous verified state — 2026-12-08, Devin (MW15 publish)
- Verified all 10 MW15 results vs Opta Analyst snapshots (`analyst-matchday-14-15-verify.json`, `-dec06`, `-dec07`, `-16-preview`): every played score matches `fixtures.json` and `public/data/league-mw/2026-2027.json` exactly. No post-MW15 results exist yet (MW16 Dec 11–14 + rescheduled Rayo–Athletic Dec 9 all still Fixture).
- All 10 MW15 match JSONs present in `public/data/match/` with 11+11 lineups, events, stats, tactical=sofascore; Sevilla–Málaga (`10a8e8bc`) uses laliga.com/Opta provenance via `merge_laliga_match.py`.
- Re-ran gates: `refresh.py --validate-only` 215 JSON / 151 match details / 0 errors; `npm run build` 307/307 pages.
- Committed refresh data + pipeline code only (`scripts/{fetch_clubs_subset,merge_laliga_match,parse_laliga_match}.py`, `refresh.py` step 6b wiring, all `data/` + `public/data/` refresh outputs). Left uncommitted: unrelated PWA icon work (`src/app/layout.tsx`, `public/favicon.svg`, `manifest.webmanifest`, `favicon-32/icon-192/icon-512/apple-touch-icon`) and scratch files (`nul`, `nul_tmp.json`, `tsdb_teams.json`, `data/tmp_scrape/`, `data/raw_html/clubs_check/`).
- Deployed `npx wrangler pages deploy out --project-name laligastats --branch main` → https://8eb9eda7.laligastats.pages.dev. Production `laligastats.pages.dev/data/league-mw/2026-2027.json` verified: all 10 MW15 scores correct, `latestMatchweek=15`; spot-checked match JSONs `10a8e8bc`/`4c8c2269`/`d528e8fe` live with events, 11+11 lineups, tactical=sofascore. Homepage is client-rendered so scores verified via data JSON, not HTML.

## Previous verified state — 2026-12-06, Devin (MW15 midweek refresh)
- Refreshed league pages via Firecrawl (`rawHtml`, `maxAge: 0`): `table.json` (standings updated through Dec 5 results, e.g. Barcelona MP16/Pts45), `fixtures.json` (380 fixtures, still 146 played — Dec 6–7 MW15 remainder not yet on FBref), `keeperadv.json`. Semantically identical fixtures; table changed.
- Refetched all 20 current clubs × 5 pages (100 fetches) via new resumable `scripts/fetch_clubs_batch.py` + `scripts/fc_scrape.py` (Firecrawl API direct, `.env.local` key); ingested via `tools/apply_batch.py` → `data/batch_clubs.json`. Needed 2 runs (HTTP 429 at 4 workers; succeeded at 2 workers after cooldown) + manual re-ingest of 5 transient FAILs. All 120 club raw outputs fresh.
- Understat still unavailable (`available=False`); FotMob table fallback OK (20 teams, xG source `fotmob`).
- New match reports: none needed — all 146 played matches already have cached `data/raw_html/matches/*.html`.
- Pipeline run: `build_all.py` (13 seasons, 146 played, xgSource=fotmob) → `merge_fbref_matches` (146 merged, 2,543 events, 4,618 players) → `merge_tactical` (146 sofascore) → `refresh.py --validate-only` **PASSED** (206 JSON, 13 seasons, 33 dossiers, 146 match details, 0 errors) → `npm run build` **PASSED** (307/307 pages).
- MP cross-check: played-match counts per team == table MP for all 20 clubs.
- Pending: Dec 6–7 MW15 matches (Osasuna–Elche, Athletic–Real Madrid, Getafe–Valencia, Atlético–Betis, Sevilla–Málaga + rest of MW15) not yet marked played on FBref — rerun refresh after they finish. No commit/deploy requested.
- Next command: `python -X utf8 scripts/fetch_fbref_matches.py --season 2026-2027 --limit 10` after re-scraping fixtures, or full `python -X utf8 scripts/refresh.py --season 2026-2027`.

## Previous verified state — 2026-12-06, Swarm Verifier (100% 146/146 FBref + Sofascore & historical players-compare)
- Full 2026–27 MW15 data coverage achieved and verified:
  - **146/146 (100%)** played 2026–27 La Liga matches have real FBref match reports (`events` 2,543, `lineups`, `bench`, `stats`, 21-column `players` 4,618), including all 4 Dec 5 MW15 reports (`320d8266`, `29ee2a6e`, `9cd667fb`, `7eff95a6`).
  - **146/146 (100%)** played 2026–27 matches have real Sofascore tactical overlays (`shots`, `xgFlow`, `momentum`; `passNetwork: null` where unavailable, 0 model/RNG fallbacks).
  - **Historical `players-compare`**: fetched 611 real FBref La Liga players for `2025-2026` and 601 for `2024-2025` via `scripts/fetch_fbref_historical_players.py`, compiled into `public/data/players-compare/2025-2026.json` (94 qualified players) and `2024-2025.json` (94 qualified players) alongside `2026-2027.json` (90 players).
  - **Capology wages probe**: verified `https://www.capology.com/club/barcelona/salaries/` via Firecrawl (`rawHtml`, `maxAge: 0`) is accessible without paywall (1,009,273 bytes, EUR salary tables present); kept wages `null` for this release and ready to fetch all 20 clubs when requested.
- Verified commands:
  - `python -X utf8 scripts/refresh.py --validate-only`: exit 0, 0 errors (`206` JSON files, `13` seasons, `33` club dossiers, `146` match details, `34` logos).
  - Fabricated-marker audit across `public/data/**/*.json`: 0 hits.
  - `npx tsc --noEmit`: exit 0, 0 errors.
  - `npm run build`: exit 0, `307/307` static pages exported to `out/`.
- Live Playwright verification (1440x900 serving `out/`): 0 `pageerror`, 0 failed `/data/*.json` or `/logos/*.svg` requests, 0 broken images.
  - `29ee2a6e` (Barcelona 4–1 Celta Vigo): verified `Facts`, `Lineups`, `Passing map` (clean empty state), `Shot map` (`Source: Sofascore`, 21 vs 8 shots), and `Players` (21-column table, 16+16 players).
  - `/players-compare/`: verified smooth switching across `26/27`, `25/26` (Lamine Yamal vs Kylian Mbappé, strict 2-decimal Per 90, `'—'` for missing fields), and `24/25`.
- Pending: Ready for `@deployer` final commit, push to `origin/main`, and Cloudflare Pages deploy (`npx wrangler pages deploy out --project-name laligastats --branch main`). Capology 20-club wages fetch optional upon request.
- Next command: `npx wrangler pages deploy out --project-name laligastats --branch main` (after committing validated changes).

## Previous verified state — 2026-12-06, Swarm Verifier (FBref match merge + MatchDetailModal verification)
- Verified after `@data-pipeline` merged all 142 cached FBref match reports (`scripts/parse_fbref_match.py`, `scripts/fetch_fbref_matches.py`, `scripts/merge_fbref_matches.py`) preserving 24 real Sofascore tactical overlays, and `@scaffold` updated `MatchDetailModal.tsx`, `page.tsx`, `StandingsTable.tsx`, `types.ts`, `layout.tsx`, `favicon.svg`, and `manifest.webmanifest`.
- Verified commands:
  - `python -X utf8 scripts/refresh.py --validate-only`: exit 0, 0 errors (`202` JSON files, `13` seasons, `33` club dossiers, `146` match details, `34` logos).
  - Fabricated-marker audit across `public/data/**/*.json`: 0 hits (`"model"`, `phase1_featured_model`, `sofascore+model_passmap`, `Capology estimate`, `"estimated"`).
  - `npx tsc --noEmit`: exit 0, 0 errors.
  - `npm run build`: exit 0, `307/307` static pages exported to `out/`.
- Live Playwright verification (1440x900 serving `out/`): 0 `pageerror`, 0 failed `/data/*.json` or `/logos/*.svg` requests, 0 broken images.
  - Homepage: `2026-2027` renders 20 clubs with `IN PROGRESS` badge; switching to `2024-2025` renders 20 clubs with `COMPLETED` badge.
  - Merged Sofascore + FBref match `6fa3d51e` (Deportivo Alavés 3–0 Getafe): `Facts` (venue, attendance, referee, timeline events, goalscorers, team stats), `Lineups` (`3-5-2` pitch + managers), `Passing map` (clean `"Pass network data not available yet"` empty state), `Stats`, `Shot map` (`Source: Sofascore` pill + 18 vs 6 shots), `Players` (21-column table, 16+16 players, `'—'` for missing `PKwon`/`PKcon`), and `H2H` all verified.
  - Merged FBref-only match `09782d0e` (Alavés vs Deportivo La Coruña): real FBref facts/lineups/players rendered while `Shot map` showed a clean empty state.
  - `/barcelona/squad/`: confirmed clean `"Wage data not available"` note when wages are null.
- Pending: No commit or deploy performed (awaiting explicit user approval). 4 Dec 5 Opta-only MW15 matches still await FBref match report URLs.
- Next command (when ready to refresh or deploy): `python -X utf8 scripts/refresh.py --season 2026-2027` or (after approval) `npx wrangler pages deploy out --project-name laligastats --branch main`.

## Previous verified state — 2026-12-06, Codex
- Completed the interrupted data cleanup using cached FBref, OpenFootball, FotMob and Sofascore inputs. The rebuild covers 13 seasons and 142 played 2026–27 matches. FotMob supplies league xG for 20 clubs while Understat is unavailable. Wages and unsupported match details remain missing.
- Re-merged 24 matches from real Sofascore payloads; 118 lack tactical data, and none have a verified pass network. Both league fixture views now match report availability. The validator rejects legacy fabricated source labels, including mixed model pass maps.
- Verified: `python scripts/refresh.py --validate-only` passed (198 JSON files, 142 reports, 0 errors); `npx tsc --noEmit` and `npm run build` passed (307 static pages). Chrome/Playwright verified match empty states, Sofascore badge and source, hidden pass-map controls when missing, EN/TH wage messages, mobile squad, favicon, manifest and OpenGraph.
- Pending and blockers: no live source refresh; prior Sofascore 403 remains unverified. Swarm worker errors and quota limits were visible in the supplied screenshot; current quotas were not exposed. The automatic command policy blocked removal of the zero-byte reserved Windows file `nul`. No commit or deploy was performed.
- Next command if updating source snapshots: `python -X utf8 scripts/refresh.py --season 2026-2027`. Use available sources and rerun the validation gate and build before any approved commit or deploy.

## Last update: 2026-12-06, Claude Code (Sonnet 5.5): data completeness check
- User asked: data incomplete, please update.
- Found: 142 played matches all have stats/events/players. `tactical` is empty on 105 matches; `home.xg` is null on all 142 (Understat `available: false`).
- 118 of 142 raw files in `data/raw/2026-2027/tactical/` are empty envelopes.
- Edited `scripts/fetch_sofascore.py`: empty envelopes are retried, empty responses are no longer saved. Not verified against live data.
- Blocker: Sofascore API returns HTTP 403 `{"reason": "challenge"}` to headless Chromium (probed 2026-12-05). Retry run fetched nothing (`season 26/27 not found`). No bypass attempted.
- This session changed no data files and did no build, deploy or commit. `refresh.py --validate-only` passed (0 errors) on the current tree.
- Warning: the tree also holds uncommitted work not made by this session (files timed 2026-12-05 about 22:34-22:37): FotMob xG fallback (`scripts/fetch_fotmob_table.py`, edits in `build_all.py`, `la_liga_config.py`, `refresh.py`), rebuilt data JSONs, `data/raw_html/league/*.html`, stray empty file `nul`. No handoff note found for it. Left untouched; confirm owner before committing.
- Next: later retry `python -X utf8 scripts/fetch_sofascore.py --season 2026-2027 --limit 3`; if it succeeds, run without `--limit`, then `merge_tactical.py`, `refresh.py --validate-only`, `npm run build`. Otherwise pick another permitted data source.

## Previous: 2026-12-05, Claude Code (Sonnet 5.5): deployed to production
- User approved. `npx wrangler pages deploy out --project-name laligastats --branch main` succeeded (https://65e8135d.laligastats.pages.dev). Includes the Sofascore merge described below, so the "Deploy" pending item is done.
- Committed and pushed to `origin/main` afterwards (user approved). The "Uncommitted" notes below are historical; only `tsdb_teams.json` stays untracked.
- Open: `ADMIN_TOKEN` appears unset (`/api/admin/overview` returns 503); user must set it in Cloudflare Pages. Live UI not checked in a browser.

## Previous: Sofascore merge + build

### Done
- `scripts/merge_tactical.py`: empty `[]` / `{}` fields are now skipped, so matches without data are not labelled `sofascore` and existing model data is not overwritten.
- Ran the merge: 24 merged, 118 skipped. 24 files in `public/data/match/` changed.

### Verified
- `python scripts/refresh.py --validate-only`: passed, 0 errors.
- `npm run build`: exit 0. `out/data/match`: 22 `sofascore`, 2 `sofascore+model_passmap`, 13 `phase1_featured_model`, 105 empty.
- Not checked in a browser.

### Pending
- Deploy (needs user approval): `npx wrangler pages deploy out --project-name laligastats --branch main`
- Commit (not requested yet).
- Possible UI issue (from reading code, not seen): in `src/components/MatchDetailModal.tsx` the 22 matches without `passNetwork` still show the pass-map caption and overlay buttons.
- `build_all.py` rewrites match JSON, so re-run the merge after any rebuild. The validation gate does not catch a missing merge.
- 15 matches still carry model (estimated) data.

### Working tree
- Uncommitted: `AGENTS.md`, `HANDOFF.md`, `scripts/merge_tactical.py`, 24 match JSONs.
- Commit `c13adc9` (club crests) appeared during the previous session, not made by Claude Code. Another agent may be active.
- Untracked `tsdb_teams.json`: origin not checked.

## 2026-12-06 — Codex: resumed interrupted cleanup
- Read prior handoff and compared it with the workspace. Partial pipeline and UI edits are present. The supplied Swarm screenshot shows worker errors and a quota limit; current third-party quotas are not exposed here.
- Verification pending: inspect partial diffs, rebuild and merge cached sources, then run validation, TypeScript, build and browser checks.
- Next command: git diff --stat

- TypeScript passed on the inherited UI edits. Two data rebuild attempts hit Windows EINVAL on different output files. Wired the dormant fabricated-source checks into validation and switched JSON writes to atomic replacement.
- Next command: python -X utf8 scripts/build_all.py

- Rebuild succeeded: 13 seasons, 142 played matches, FotMob team xG fallback. Cached tactical merge accepted 24 Sofascore matches, skipped 118 empty envelopes.
- Next: collect validation/build logs and smoke-test the static export through a browser.

- First rebuilt export passed validation. Found and fixed fixture cards missing the tactical badge even when their match report had Sofascore data. The tactical merge now synchronizes both league fixture views.
- Pending: rerun the merge and final validation/build, then browser checks.
- Blocker: automatic command policy rejected deletion of the empty Windows reserved-name file nul.

## 2026-12-06 — Codex: main publication
- User authorized a commit and push to main. Local main matched origin/main before committing, and the data validation gate passed again with 198 JSON files and zero errors.
- Commit scope: validated data and UI cleanup, reproducible FotMob snapshot and fetch script, and handoff. Untracked raw HTML captures, tsdb_teams.json, and the empty nul file are outside this commit.
- No blocker for Git publication. Next command: git push origin main. A separate deployment was not requested.

## 2026-12-06 — Codex: data coverage audit
- Previous publication verified: origin/main matched commit 4ce05c2. This follow-up audited the published dataset locally; no source or application files changed.
- Across 142 reports: 24 have both teams' xG, shot maps, xG flow and momentum. All 142 lack event timelines, match stat rows, player stat rows, starting XIs, benches and pass networks. Formation metadata is present in all 142.
- League standings contain xG for all 20 current clubs. Player comparison contains 90 players for 2026–27 and zero for 2024–25 and 2025–26. Verified wages are still unavailable.
- Pending: choose a permitted source with match lineups, events and stats before expanding the pipeline. No live source availability probed for this audit. Baseline command on resume: python scripts/refresh.py --validate-only

## 2026-12-06 — Codex: source availability investigation
- User requested filling missing data. Read handoff and checked existing FotMob/Sofascore fetch paths. Source probes pending.
- Next command: python -X utf8 scripts/fetch_sofascore.py --season 2026-2027 --limit 3

- Source probes: direct FotMob league API returned HTTP 404, direct Sofascore seasons endpoint returned HTTP 403, and TheSportsDB returned HTTP 403. Existing Sofascore fetcher retried three fixtures but reported season 26/27 not found and fetched nothing. A web reader could see Sofascore season metadata (ID 97268), but the project's direct fetch path cannot access it.
- No match data was added. Pending: obtain an accessible authorized match-data source and implement its lineup, event and stat mapping; verify coverage before rebuilding. Existing data remains as previously audited.
- Next command: python -X utf8 scripts/fetch_sofascore.py --season 2026-2027 --limit 3

## 2026-12-06 — Codex: Firecrawl match report probe
- Firecrawl connector and the existing Python firecrawl_scrape function both successfully fetched the current Alavés–Getafe FBref report (6fa3d51e) using rawHtml and maxAge 0. CLI read FIRECRAWL_API_KEY from .env.local. No dedicated Firecrawl CLI is required.
- Saved one raw sample at data/raw_html/matches/6fa3d51e.html. It contains two lineups and benches, 20 timeline events, two team player-stat tables and team stats. No parsed match output was written.
- Pending: implement FBref match parser and persistent merge preserving existing real tactical fields, fetch remaining played reports with controlled rate and resumability, then validate coverage, run validation gate and UI/build checks. Do not claim completed coverage yet.
- Next command: inspect src/lib/types.ts and src/components/MatchDetailModal.tsx to map report fields before implementing the parser.

## 2026-12-06 — Stats Football: scheduled MW15 refresh
- Confirmed four December 5 full-time scores on Opta (Racing 1–2 Deportivo, Rayo 2–1 Levante, Villarreal 3–1 Real Sociedad, Barcelona 4–1 Celta). Existing FBref fixture snapshot has blank scores and no match report IDs for those four. Refresh and validation underway. No publication requested.
- Completed the standard refresh, rebuild of 13 seasons and tactical merge. The four verified scores are in the saved raw fixtures with Opta provenance and match the four built match summaries. Played match count increased from 142 to 146.
- Validation passed separately (202 JSON files, 146 match details, zero errors). Understat was unavailable; FotMob supplied league xG for 20 clubs. Tactical merge retained 24 Sofascore overlays. FotMob tactical returned HTTP 404 and WhoScored mapped no fixtures. Firecrawl initially rate limited the FBref fixtures request; a retry returned the four fixture rows without scores or report IDs. Keeper advanced scrape remained rate limited.
- Pending: FBref match IDs and per-match xG/tactical for the four December 5 matches. Next refresh: python -X utf8 scripts/refresh.py --season 2026-2027. Local update only.

## 2026-12-06 — deployer (swarm): publication to origin/main
- User approved "push to main". Committed FBref match parser/fetcher/merger scripts, refresh.py wiring, MatchDetailModal/types updates, rebuilt public/data (142 merged FBref reports, 24 Sofascore overlays preserved) and tracked data/raw/2026-2027 snapshots. Excluded .env.local, data/raw_html/, tsdb_teams.json and nul. No Cloudflare deploy run (not requested; wrangler auth still unconfirmed).
- Next command on resume: git status -sb (verify main == origin/main).

## 2026-12-07 — Stats Football: MW15 December 6 refresh
- Opta confirms Osasuna 2–0 Elche, Athletic 1–1 Real Madrid, Getafe 0–3 Valencia, Atlético Madrid 5–6 Real Betis. Existing local fixture records show these matches unplayed. Standard refresh and source-preserving merge started.
- Completed standard refresh on 2026-12-07 using Opta verified full-time scores for the four December 6 fixtures. Refreshed snapshots, rebuilt all 13 seasons and preserved earlier confirmed results. 150 league matches now marked played.
- Merged 146 cached FBref reports and 146 Sofascore tactical overlays. FotMob tactical API returned 404, WhoScored returned 500, Understat unavailable. FotMob league xG table available for 20 teams. Validation passed with 210 JSON files, 150 match details and zero errors.
- The four new matches lack FBref match IDs in the saved fixture snapshot; their detailed source coverage needs follow-up. No commit or deploy. Next: recheck FBref reports and source-backed match details.

## 2026-12-08 — Orca worker task_9b4688b8c0ec: MW15 completion (all 10 played)
- Sevilla–Málaga confirmed FT 6–1 (laliga.com, ESPN, BBC, EuropaPress, malagacf.com). Patched fixtures: FBref matchId `10a8e8bc`, resultSource Opta Analyst provenance (Opta id `8avxktdkibtrz3ff239krynf8`). Found FBref IDs for the 4 Dec 6 matches via schedule scrapes: Osasuna–Elche `913462d6`, Athletic–Real Madrid `4c8c2269`, Getafe–Valencia `43bcf968`, Atlético–Betis `d528e8fe`. All 5 FBref reports fetched to `data/raw_html/matches/` and merged (151 FBref merges, 2,612 events, 4,739 players, 0 tactical lost).
- Sevilla–Málaga had no FBref lineup/event detail usable at merge time, so built `scripts/fetch_laliga_match.py` + `scripts/merge_laliga_match.py`: parses laliga.com `__NEXT_DATA__` Opta payload (22 events, 17 stats, formations 4-2-3-1 vs 3-5-2, managers, attendance 39,727, xG 2.33/0.38) and merges with provenance "laliga". Wired into `scripts/refresh.py` as step 6b in both normal and phase2 paths so future builds retain it. `merge_laliga_match.py` `_squad_positions` reads FBref club `players.json` via column indices with unique-surname fallback for display-name mismatches.
- `scripts/fetch_clubs_subset.py` (resumable) fetched all 50 club pages for the 10 MW15 clubs; 3 transient 429 ingest FAILs re-ingested OK. Understat unavailable; FotMob league table OK (xgSource=fotmob). Sofascore tactical overlays exist for all 5 new matches incl. `10a8e8bc`.
- Verified: `refresh.py --validate-only` 215 JSON / 151 match details / 0 errors; `npm run build` clean (307 pages); served `out/` on :3111 — league standings show MW15 with all 10 results, match modal verified for Sevilla–Málaga (events, stats, xG, formations) and Atlético–Betis (FBref path). All 10 MW15 match JSONs have 11+11 lineups, events, stats, tactical=sofascore.
- Known minor gaps: Sevilla–Málaga provenance is laliga.com (not FBref) for events/stats/lineups/players; one Sevilla player (Andrés López Gallo) position unresolved (MF default) due to FBref display-name variant; `/api/track` 404 expected under static `serve`. FBref table scrape was mid-update for some clubs (Athletic MP14) — re-scrape before next publish if needed. Played count 151. No commit/push/deploy.

## 2026-12-08 — Orca worker task_022173048497: latest-status check + refresh
- Owner asked (via coordinator) to verify latest FT results incl. all matches finished after MW15, fill available detail, preserve existing data, rebuild+validate, report coverage/blockers. Local only.
- Opta Analyst API (`theanalyst.com/wp-json/sdapi/v1/soccerdata/match?scope=comp&id=34pl8szyvrbwcmfkuocjm3r6t`) checked for 2026-11-28→12-08 (saved `analyst-matchday-14-15-verify.json`): all 21 played matches match local fixtures/scores exactly — no missing or changed results. Window 12-07→12-16 (`analyst-matchday-16-preview.json`): only Sevilla–Málaga played; all 10 MW16 fixtures (Dec 11–14) plus rescheduled MW8 Rayo–Athletic (Dec 9) still status Fixture. Nothing new to ingest.
- Ran full `scripts/refresh.py --season 2026-2027`: FBref fixtures 380 / played 151 unchanged; Understat unavailable; FotMob table OK (20 teams, xgSource=fotmob); tactical mapped 151/151 (sofascore); FBref merge 151 (2,612 events, 4,739 players); laliga merge 1; validation gate 215 JSON / 151 match details / 0 errors.
- Found FBref league table scrape regressed for the two Dec 7 participants: Sevilla showed MP14/22pts and Málaga MP14 (Dec 7 match not yet counted upstream). Fixture-derived truth is Sevilla 15MP 7-4-4 28-23 25pts and Málaga 15MP 0-5-10 13-34 5pts; patched `data/raw/2026-2027/fbref_table.json` and `data/raw/league/2026-2027/table.json` rows (MP/W/D/L/GF/GA/GD/Pts/last5) for both clubs. Other 18 rows verified identical to fixture computation. Built standings are computed from fixtures so public/data was already correct (Sevilla #5 25pts, Málaga #20).
- Blockers unchanged: Understat unavailable, FotMob tactical API 404, WhoScored no fixture overlap — sofascore remains tactical source. FBref table may keep lagging; re-verify before next publish. No commit/push/deploy.
- 2026-12-20 Claude Code task_ac72d5f16118 Read AGENTS, HANDOFF, runbook. Isolated origin/main 5068673 in ../liga-dec20. Opta Played Rayo 3-2 Málaga (13:00 UTC); Celta–Atlético still Playing at 16:45 UTC so excluded; later Dec 20 fixtures not started. LaLiga FullTime, FotMob finished 3-2, Opta pass matrix, shots 17-17 confirmed. Ingested via ing.py, table.py, build_all, merges (tactical 227). FotMob league table scrape included the live Celta–Atlético game (Atlético MP18), so kept previous Atlético and Celta rows. Next: audit.py, refresh.py --validate-only, build, commit, push, deploy, live check.
- 2026-12-20 Claude Code task_ac72d5f16118 Validation 290 JSON 167 matches 0 errors; build 309/309; 289 exported JSONs byte-match. Only Rayo 3-2 Málaga added (one fixture row changed). Committing and pushing, then deploy and live check.
- 2026-12-21 Claude Code task_ac72d5f16118 Pushed 9fa43da; Production ee654dd8-0cad-43ef-b652-6802bdf73653 main 9fa43da. 289/289 live JSONs byte-match, Rayo 3-2 Málaga dialog (FT, players, passing tables) passed, 0 page errors. Pending: Celta–Atlético and remaining MW17 fixtures after FT; FBref reports, Understat unavailable. Next: python -X utf8 scripts/refresh.py --season 2026-2027 in isolated origin/main.
- 2026-12-21 Claude Code task_707547e6606f Opta Played Celta 0-2 Atlético (15:15 UTC), LaLiga FullTime, FotMob finished. Alavés–Elche and Getafe–Levante still Playing, excluded. Ingested, rebuilt, merges 228, validation 292 JSON 168 matches 0 errors. Next: build, commit, push, deploy, live check.
- 2026-12-21 Claude Code task_707547e6606f Pushed 2530d96; Production de3e64df-895d-4ebc-bdf8-e41d3e9e6be3. 290/290 live JSONs byte-match, Celta 0-2 Atlético dialog passed, 0 page errors. Pending: Alavés–Elche, Getafe–Levante, Deportivo–Real Madrid, Athletic–Betis after FT. Next: python -X utf8 scripts/refresh.py --season 2026-2027 in isolated origin/main.
- 2026-12-21 Claude Code task_af4f1c0e5e8e Opta Played: Alavés 2-0 Elche, Getafe 1-0 Levante; LaLiga FullTime + FotMob finished confirmed, shots match. Deportivo 0-3 Real Madrid: Opta Played and FotMob finished but LaLiga page still SecondHalf, so deferred (FotMob table rows for Deportivo and Madrid kept at old values as they include that match). Athletic–Betis not started. Validation 170 matches 0 errors.
- 2026-12-21 Claude Code task_af4f1c0e5e8e Pushed f47b000; Production 517fe23f-ea0a-460a-9590-6ed111238e2d. 292/292 live JSONs match, Getafe 1-0 Levante and Alavés 2-0 Elche dialogs passed. Pending: Deportivo 0-3 Real Madrid (retry when LaLiga page shows FullTime; ll_dep.json/fm_dep.json/opta pass matrix cached in worktree, run ing.py with LLF=ll_dep.json FMF=fm_dep.json OI=4 TAG=dep HN='Dep. A Coruña' HS=deportivo-la-coruna), Athletic–Betis.
- 2026-12-21 Claude Code task_0c9eabab4f00 LaLiga FullTime now confirmed with Opta Played and FotMob finished for Deportivo 0-3 Real Madrid. Ingested, validated 171 matches 0 errors. Next: build, commit, push, deploy, live check.
- 2026-12-21 Claude Code task_0c9eabab4f00 Pushed ec8e455; Production 293fd61f deployed, 293/293 live JSONs match, Deportivo 0-3 Real Madrid dialog passed. Only Athletic–Betis (Dec 21 20:00 UTC) remains for MW17.
## 2026-12-22 Codex task_918695f7f9cd (La Liga MW17 final match refresh)
- Read `HANDOFF.md`, `AGENTS.md`, and `scripts/REFRESH_RUNBOOK.md`; `data/clubs.json` identifies `2026-2027` as latest season. The shared checkout had unrelated UI/icon edits and lagged `origin/main` by 16 commits, so refresh work is isolated at `C:\Users\DELL\Desktop\liga-dec22` from `origin/main` (`7f21c63`).
- Matchday 17's final Spanish-day fixture was Athletic Club–Real Betis at 21:00 CET on Dec 21 (20:00 UTC / 03:00 Bangkok Dec 22); the +150-minute gate elapsed at 05:30 Bangkok. Official LALIGA results show 2–1 and Cadena SER reports Final; the source checkout still had it scheduled.
- Verified/pending: nine MW17 results were already present; one newly confirmed FT result requires refresh. Next command: `python scripts/refresh.py --season 2026-2027` in `C:\Users\DELL\Desktop\liga-dec22`.
- Full `python scripts/refresh.py --season 2026-2027` completed: FBref fixture cache still showed Athletic–Betis as scheduled, while refresh reported 171 played squad-stat rows; Understat unavailable, FotMob/WhoScored match tactical APIs returned 404/403, and cached overlays merged (231, 0 skipped, 0 cleared). Initial gate passed (295 JSON files, 171 detail files, 0 errors), but the latest result was not included by the fixture feed.
- Official LALIGA results list Athletic 2–1 Betis; Cadena SER's post-match article marks the match Final and gives goals (Deossa 9', Williams 43', Navarro 48', Nico Williams 65'). Pending: record this confirmed FT in the raw fixture with source URL, rebuild and merge, then rerun validation. Next command: patch `data/raw/2026-2027/fbref_fixtures.json`, then `python scripts/build_all.py --season 2026-2027`.
- Patched the unplayed raw fixture with the source-confirmed 2–1 FT result (ID `20262027-mw17-ath-bet-172`) and rebuilt runtime outputs; standings now show Athletic 17 MP / 27 pts and Betis 17 MP / 31 pts. The new match detail intentionally has no events, lineups, or tactical stats because no suitable current match payload was available; score provenance is LALIGA.com + Cadena SER.
- Rebuilt match details/tactical caches and reran validation: build reports 172 played; FBref merge 152, LALIGA merge 20, tactical merge 231 (0 skipped, 0 cleared); gate passed 296 JSON / 13 seasons / 33 clubs / 172 match details / 34 logos, 0 errors. Trimmed only generated timestamp rewrites and MW16 key-order-only rewrites from the candidate; no public results removed. Next: rerun `python scripts/refresh.py --validate-only`, review scoped diff, then commit/push/deploy and verify production.
- Scoped validated data and HANDOFF changes were committed as `c621464` and pushed successfully to `origin/main` (advanced from `7f21c63`). This includes the confirmed Athletic 2–1 Betis result, generated standings/club/insight outputs, refreshed current-season raw caches, and new detail JSON; old-season timestamp-only files and MW16 key-order-only rewrites were excluded.
- Gate and staged whitespace check passed; commit is on remote main. Pending: build static export, deploy production, verify live commit/data and affected match. Next command: `npm run build`.
- `npm run build` could not start because the isolated worktree has no `node_modules` (`next` not recognized); no export or deployment occurred. Next command: `npm ci` in this worktree, then retry `npm run build`.
- Dependencies installed with `npm ci`; `npm run build` succeeded on Next.js 15.5.29 and exported all 309 static pages. Next command: `npx wrangler pages deploy out --project-name laligastats --branch main`.
- Wrangler production deployment `3ded969f-8170-43df-9f1c-920caf054ea2` completed from `main` source `c621464`. Live `https://laligastats.pages.dev/data/manifest.json`, league MW17 JSON, and new match JSON were fetched; coverage is 2014-2015, fixture and detail both show Athletic 2–1 Betis / played, and production MW17 has 172 played.
- Working tree currently has only these post-deploy HANDOFF notes uncommitted. Next command: amend the validated commit to include this handoff record, push the updated commit, and redeploy so production metadata matches remote main.
- Final deployment after handoff update succeeded as Production deployment `7cff07f9-c07d-4cb4-9f79-0d5498512a27`, branch `main`, source `ec17066`; remote `origin/main` matches `ec17066`. Re-fetched production MW17 and match JSON: both say Athletic Club 2–1 Real Betis, played; coverage remains 2014-2015. No pending work; refresh, validation, build, push, deployment, and live checks are complete.
- Fresh Firecrawl rawHtml (maxAge 0) for LALIGA official match page returned `FullTime`, Opta match `g2650923`, and 19 official events; saved parsed `__NEXT_DATA__` raw source under `data/raw/laliga_matches/2026-2027/20262027-mw17-ath-bet-172.json`. Fresh FotMob page HTML shows finished match, 4-2-3-1 formations, detailed stats and 5868172; local page JSON is queued for conversion into the existing tactical cache format.
- Pending: verify parser output (lineups/events/stats), merge FotMob overlays, run rebuild/gate, deploy and live-verify.
- 2026-12-22 Codex task_2adf8a88717b Checked fresh LALIGA (rawHtml, maxAge 0; FullTime, Opta g2650923, 17 usable events, both 4-2-3-1 lineups and benches) and FotMob match page (finished, match 5868172, 29 shots, 92 momentum points, provider xG 2.23-1.83); AS lineup page corroborates starters and formations. Added the sourced official match payload and FotMob tactical cache, and updated tactical parsing/merge to preserve FotMob aggregate xG instead of the rounded shot-flow sum (which ends 2.23-1.84); passing network is absent from the checked FotMob payload and stays null.
- Rebuilt 2026-2027, merged FBref 152, LALIGA 21 and tactical 232 rows with zero skipped; the validation gate passed 296 JSON, 13 seasons, 33 club dossiers, 172 match details and 34 logos with zero errors. Next: run static build, commit/push validated relevant files, deploy, and verify production match data.
- 2026-12-22 Codex task_2adf8a88717b Pushed data and parser changes as `6f16e31`; production deployment `6458a7cd-a0ee-4105-8912-d351eb43331c` is live on main at source `6f16e31`. Production manifest, MW17 fixture feed and match detail returned HTTP 200; live fixture is played Athletic 2-1 Betis with tactical available, and detail has 11 starters each, 17 events, xG 2.23-1.83, 29 shots and 92 momentum points. No pass network is present in the checked FotMob payload; `passNetwork` remains null rather than inferred. Next: record final handoff state in git and redeploy that metadata commit, then verify production source.
- 2026-12-22 Codex task_2adf8a88717b Final production verification: Cloudflare's newest Production deployment `80f39df3-44a8-4ca7-ba70-1682ea604c12` serves source `f719229` on main. Live match list shows MW17 Athletic 2-1 Betis and FotMob xG 2.23-1.83; opened the match dialog and verified FT, formations, event timeline, stats, and the lineups tab with both teams' starters and benches; production JSON endpoints returned HTTP 200. Static build exported all 309 pages; validation gate passed with zero errors. No pass network exists in the current FotMob payload and it remains null; no remaining work.
