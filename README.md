# LaLiga Stats — multi-club La Liga analytics dashboard

Season-by-season analytics for La Liga clubs: league home, per-club season
tables, match logs, attack / defense / squad / managers tabs, club and player
comparison, and an insights page.

Sibling project of [eplstats](https://github.com/pchr-pyl/eplstats) (Premier
League version).

Built with Next.js (App Router, static export), React, TypeScript, Tailwind CSS
and Recharts. Hosted on Cloudflare Pages with Pages Functions + D1 for feedback
and analytics.

## Data

- `data/raw/` — scrapes: fbref (fixtures, table, squad stats, per-club
  schedule/shooting/keeper/misc/players), Understat (xG), TheSportsDB and
  OpenFootball (team metadata), tactical JSON per match.
- `data/built/` + `public/data/` — built JSON consumed by the UI.
- `data/clubs.json`, `data/managers.json` — club registry and manager stints.

## Run locally

```bash
npm install
npm run dev
```

## More

`AGENTS.md` has the full technical notes: data layout, scraping gotchas,
build pipeline and deploy.
