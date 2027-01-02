import type {
  ClubDossierData,
  ClubInfo,
  ClubsCompareData,
  EuropeData,
  InsightsData,
  LeagueMatchweekData,
  ManifestData,
  MatchDetailData,
  PlayersCompareData,
  RoundMatchSummary,
} from "./types";

const cache = new Map<string, Promise<unknown>>();
const DEFAULT_FETCH_TIMEOUT_MS = 15_000;

async function fetchJsonCached<T>(
  url: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<T> {
  const existing = cache.get(url);
  if (existing) {
    return existing as Promise<T>;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const promise = fetch(url, {
    headers: { Accept: "application/json" },
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
      }
      return (await res.json()) as T;
    })
    .catch((err) => {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s: ${url}`);
      }
      throw err;
    })
    .finally(() => {
      clearTimeout(timer);
    });

  cache.set(url, promise);

  try {
    return await promise;
  } catch (err) {
    cache.delete(url);
    throw err;
  }
}

export function clearDataCache(): void {
  cache.clear();
}

export function fetchManifest(): Promise<ManifestData> {
  return fetchJsonCached<ManifestData>("/data/manifest.json");
}

export async function fetchClubs(): Promise<ClubInfo[]> {
  const data = await fetchJsonCached<ClubInfo[] | { clubs: ClubInfo[] }>(
    "/data/clubs.json"
  );
  if (Array.isArray(data)) {
    return data;
  }
  return Array.isArray(data?.clubs) ? data.clubs : [];
}

export function fetchLeagueMatchweek(
  season = "2026-2027"
): Promise<LeagueMatchweekData> {
  return fetchJsonCached<LeagueMatchweekData>(
    `/data/league-mw/${encodeURIComponent(season)}.json`
  );
}

export function fetchClubDossier(slug: string): Promise<ClubDossierData> {
  return fetchJsonCached<ClubDossierData>(
    `/data/club/${encodeURIComponent(slug)}.json`
  );
}

export function fetchMatchDetail(matchId: string): Promise<MatchDetailData> {
  return fetchJsonCached<MatchDetailData>(
    `/data/match/${encodeURIComponent(matchId)}.json`
  );
}

/** Finished matches open even without a report; they get a basic page. */
export const hasMatchPage = (m: { hasDetail?: boolean; status: string }): boolean =>
  Boolean(m.hasDetail) || m.status === "played";

/** The full report, or a basic page from the schedule when a finished match has none. */
export async function fetchMatchPage(matchId: string): Promise<MatchDetailData> {
  try {
    return await fetchMatchDetail(matchId);
  } catch (err) {
    const row = await findScheduleRow(matchId).catch(() => undefined);
    // A row with hasDetail has a report, so the failure above was a real error.
    if (!row || row.status !== "played" || row.hasDetail) throw err;
    return basicMatch(row);
  }
}

type ScheduleRow = RoundMatchSummary & { season: string };

async function findScheduleRow(matchId: string): Promise<ScheduleRow | undefined> {
  // La Liga schedule ids start with the season: 20142015-mw38-rea-get-380
  const league = /^(\d{4})(\d{4})-mw/.exec(matchId);
  if (league) {
    const season = `${league[1]}-${league[2]}`;
    const row = (await fetchLeagueMatchweek(season)).fixtures.find((m) => m.id === matchId);
    return row && { ...row, season };
  }
  const others = await fetchJsonCached<Record<string, ScheduleRow>>("/data/basic-matches.json");
  return Object.hasOwn(others, matchId) ? others[matchId] : undefined;
}

// The schedule's venue is the home club's current stadium, not where the match was
// played, so it is left out.
function basicMatch(row: ScheduleRow): MatchDetailData {
  return {
    id: row.id,
    basic: true,
    season: row.season,
    matchweek: row.matchweek,
    round: row.round,
    date: row.date,
    timeBkk: row.timeBkk,
    compGroup: row.compGroup ?? "laliga",
    competition: row.competition ?? "La Liga",
    status: "played",
    home: { slug: row.homeSlug, name: row.homeName, nameTh: row.homeNameTh, logo: row.homeLogo, goals: row.homeGoals },
    away: { slug: row.awaySlug, name: row.awayName, nameTh: row.awayNameTh, logo: row.awayLogo, goals: row.awayGoals },
    stats: [],
  };
}

export function fetchInsights(): Promise<InsightsData> {
  return fetchJsonCached<InsightsData>("/data/insights.json");
}

export function fetchEurope(): Promise<EuropeData> {
  return fetchJsonCached<EuropeData>("/data/europe.json");
}

export function fetchPlayersCompare(
  season = "2026-2027"
): Promise<PlayersCompareData> {
  return fetchJsonCached<PlayersCompareData>(
    `/data/players-compare/${encodeURIComponent(season)}.json`
  );
}

export function fetchClubsCompare(): Promise<ClubsCompareData> {
  return fetchJsonCached<ClubsCompareData>("/data/clubs-compare.json");
}
