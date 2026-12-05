# HANDOFF

## Last update: 2026-12-05, Claude Code (Sonnet 5.5): deployed to production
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
