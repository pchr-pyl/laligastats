# HANDOFF

## Latest verified state — 2026-12-06, Codex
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

## 2026-12-06 — Stats Football: scheduled MW15 refresh
- Confirmed four December 5 full-time scores on Opta (Racing 1–2 Deportivo, Rayo 2–1 Levante, Villarreal 3–1 Real Sociedad, Barcelona 4–1 Celta). Existing FBref fixture snapshot has blank scores and no match report IDs for those four. Refresh and validation underway. No publication requested.
- Completed the standard refresh, rebuild of 13 seasons and tactical merge. The four verified scores are in the saved raw fixtures with Opta provenance and match the four built match summaries. Played match count increased from 142 to 146.
- Validation passed separately (202 JSON files, 146 match details, zero errors). Understat was unavailable; FotMob supplied league xG for 20 clubs. Tactical merge retained 24 Sofascore overlays. FotMob tactical returned HTTP 404 and WhoScored mapped no fixtures. Firecrawl initially rate limited the FBref fixtures request; a retry returned the four fixture rows without scores or report IDs. Keeper advanced scrape remained rate limited.
- Pending: FBref match IDs and per-match xG/tactical for the four December 5 matches. Next refresh: python -X utf8 scripts/refresh.py --season 2026-2027. Local update only.
