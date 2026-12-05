# AGENTS.md — La Liga Stats (`laligastats`) Conventions

## Architecture & Build
- **Framework**: Next.js 15 App Router with static export (`output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`).
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`) with Light (`:root`) and Dark (`[data-theme="dark"]`) CSS custom properties in `src/app/globals.css`.
- **Fonts**: `Trirong` (`--font-display`), `IBM_Plex_Sans_Thai_Looped` (`--font-body`), and `Sarabun` (`--font-sarabun`) via `next/font/google`.
- **Hosting & Edge API**: Cloudflare Pages serving `out/` plus Pages Functions under `functions/api/` backed by Cloudflare D1 (`DB`) and KV (`CACHE_KV`).
- **Admin Security**: All `/api/admin/*` endpoints MUST use `functions/api/_auth.ts` and fail **closed** (HTTP `503` if `ADMIN_TOKEN` is unset/empty, HTTP `401` on invalid token using constant-time comparison). Never fail open.

## Data & Formatting Rules
- **Strict 2-Decimal Rule**: Every floating-point metric (xG, xGA, PPG, per-90 rates, percentages, deltas, etc.) MUST be rounded and formatted to **strictly 2 decimal places** (`formatDecimal`, `formatSignedDecimal`, `formatPercent`, Python `round2()`).
- **Integers Stay Integers**: Counts (MP, W, D, L, GF, GA, GD, Pts, minutes, ranks) MUST remain integers (`formatInt`, `formatSignedInt`) — never `.00`.
- **Missing Values**: Display `'—'` for `null`, `undefined`, or `NaN`.
- **Timezones**: Match kickoff times in UI are displayed in Bangkok time (`ICT / UTC+7`) via `formatBkkTime`.
- **Bilingual UI (EN / TH)**: All user-facing labels, tooltips, navigation, tabs, and headers must support both English (`en`) and Thai (`th`) via `src/lib/i18n.ts` and `useAppStore`.
- **No EPL Leftovers**: Zero references to Premier League, EPL, FA Cup, EFL Cup, or English club names in La Liga data, copy, or code.

## La Liga Competition IDs (FBref / Canonical)
- `12`: La Liga (`laliga`)
- `c569`: Copa del Rey (`copa_del_rey`)
- `c646`: Supercopa de España (`supercopa`)
- `c8`: UEFA Champions League (`europe`)
- `c19`: UEFA Europa League (`europe`)
- `c882`: UEFA Conference League (`europe`)

## Data Pipeline & Validation Gate
- **Firecrawl Scraping**: Always request `formats: ["rawHtml"]` with `maxAge: 0` when scraping FBref or external match pages.
- **Understat**: Target league `La_liga`; if blocked or unavailable, gracefully fall back to `null` (never fabricate silent unflagged values).
- **Dynamic Coverage**: Storylines and copy must read `coverageFrom` dynamically from `public/data/manifest.json` — never hardcode a starting season year.
- **Validation Gate**: Before any deploy or commit of data updates, run:
  ```bash
  python scripts/refresh.py --validate-only
  ```
  All checks (JSON validity, 20 clubs present, logos on disk, 2-decimal precision, zero EPL leftovers, `coverageFrom` set) must pass 100%.

## Agent Handoff (mandatory for every agent)
- Read `HANDOFF.md` before starting any work.
- Update `HANDOFF.md` after each meaningful step, not only at the end, so an interrupted session (quota, crash) can be resumed.
- Record: what was done, what is verified, what is pending, blockers, and the next command to run. Include date and agent name.
