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
