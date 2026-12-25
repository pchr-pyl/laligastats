import type { CompGroup } from "@/lib/competitions";
import { normalizeCompGroup } from "@/lib/competitions";
import type {
  ClubAttackMetrics,
  ClubDefenseMetrics,
  ClubDossierData,
  ClubInfo,
  ClubMatchRow,
  ClubMiscMetrics,
  ClubSeasonRow,
  ManagerEra,
  ResultCode,
  SquadPlayerRow,
} from "@/lib/types";
import type { Lang, ThemeMode } from "@/store/useAppStore";
import { formatDecimal, formatInt, resolveKickoffDate } from "@/lib/format";

/**
 * Formats integer counts as exact integers and floating-point values strictly to 2 decimals.
 */
export function formatCountOrDecimal(val: number | null | undefined): string {
  if (typeof val !== "number" || !Number.isFinite(val)) return "—";
  return Number.isInteger(val) ? formatInt(val) : formatDecimal(val);
}

/**
 * Extended match row allowing optional granular FBref matchlog columns when present in JSON.
 */
export interface ExtendedClubMatchRow extends ClubMatchRow {
  timeUtc?: string | null;
  day?: string | null;
  attendance?: number | null;
  referee?: string | null;
  sot?: number | null;
  shotsOnTarget?: number | null;
  sota?: number | null;
  sotAgainst?: number | null;
  saves?: number | null;
  savePct?: number | null;
  psxg?: number | null;
  pk?: number | null;
  pkAtt?: number | null;
  crdY?: number | null;
  yellowCards?: number | null;
  crdR?: number | null;
  redCards?: number | null;
  twoCrdY?: number | null;
  secondYellow?: number | null;
  fls?: number | null;
  fouls?: number | null;
  fld?: number | null;
  fouled?: number | null;
  off?: number | null;
  offsides?: number | null;
  crs?: number | null;
  crosses?: number | null;
  int?: number | null;
  interceptions?: number | null;
  tklW?: number | null;
  tacklesWon?: number | null;
  pkWon?: number | null;
  pkCon?: number | null;
  og?: number | null;
  ownGoals?: number | null;
  goalkeeper?: string | null;
  manager?: string | null;
}

export function tr(lang: Lang, en: string, th: string): string {
  return lang === "th" ? th : en;
}

export function getClubDisplayName(
  club: Pick<ClubInfo, "name" | "nameTh"> | null | undefined,
  lang: Lang
): string {
  if (!club) return "—";
  return lang === "th" && club.nameTh ? club.nameTh : club.name;
}

export function getClubAccent(
  club: Pick<ClubInfo, "color" | "brandLight" | "brandDark"> | null | undefined,
  theme: ThemeMode
): string {
  if (!club) return "var(--brand)";
  if (theme === "dark") {
    return club.brandDark || club.color || "var(--brand)";
  }
  return club.brandLight || club.color || "var(--brand)";
}

export function formatSeasonShort(season: string | null | undefined): string {
  if (!season) return "—";
  const m = season.match(/^(\d{4})[-/](\d{4})$/);
  if (m) {
    return `${m[1].slice(2)}/${m[2].slice(2)}`;
  }
  const m2 = season.match(/^(\d{4})[-/](\d{2})$/);
  if (m2) {
    return `${m2[1].slice(2)}/${m2[2]}`;
  }
  return season;
}

export function formatSeasonStartYear(season: string | null | undefined): string {
  if (!season) return "—";
  const m = season.match(/^(\d{4})[-/](\d{4})$/);
  if (m) return `${m[1]}/${m[2].slice(2)}`;
  return season;
}

export function seasonStartNum(season: string): number {
  const m = season.match(/^(\d{4})/);
  return m ? Number(m[1]) : 0;
}

export function sortSeasonsAsc(seasons: string[]): string[] {
  return Array.from(new Set(seasons)).sort((a, b) => seasonStartNum(a) - seasonStartNum(b));
}

export function sortSeasonsDesc(seasons: string[]): string[] {
  return Array.from(new Set(seasons)).sort((a, b) => seasonStartNum(b) - seasonStartNum(a));
}

export function normalizeMetricMap<T extends { season: string }>(
  input: Record<string, T> | T[] | undefined | null
): Record<string, T> {
  if (!input) return {};
  if (Array.isArray(input)) {
    const out: Record<string, T> = {};
    for (const row of input) {
      if (row && row.season) {
        out[row.season] = row;
      }
    }
    return out;
  }
  return input;
}

export function normalizeSquadMap(
  input: Record<string, SquadPlayerRow[]> | SquadPlayerRow[] | undefined | null,
  fallbackSeason: string
): Record<string, SquadPlayerRow[]> {
  if (!input) return {};
  if (Array.isArray(input)) {
    return { [fallbackSeason]: input };
  }
  return input;
}

export function getMatchComp(m: ClubMatchRow): CompGroup {
  return normalizeCompGroup(m.compGroup || m.competition);
}

export function filterMatchesByComp(
  matches: ClubMatchRow[],
  comp: CompGroup
): ExtendedClubMatchRow[] {
  const list = matches as ExtendedClubMatchRow[];
  if (comp === "all") return list;
  return list.filter((m) => getMatchComp(m) === comp);
}

export function getPlayedMatches(matches: ClubMatchRow[]): ExtendedClubMatchRow[] {
  return (matches as ExtendedClubMatchRow[]).filter(
    (m) => m.status === "played" && m.gf !== null && m.ga !== null
  );
}

export function computePointsForMatch(m: Pick<ClubMatchRow, "gf" | "ga" | "result">): number {
  if (m.result === "W") return 3;
  if (m.result === "D") return 1;
  if (m.result === "L") return 0;
  if (m.gf !== null && m.ga !== null) {
    if (m.gf > m.ga) return 3;
    if (m.gf === m.ga) return 1;
    return 0;
  }
  return 0;
}

export function computeResultForMatch(
  m: Pick<ClubMatchRow, "gf" | "ga" | "result">
): ResultCode | null {
  if (m.result === "W" || m.result === "D" || m.result === "L") return m.result;
  if (m.gf !== null && m.ga !== null) {
    if (m.gf > m.ga) return "W";
    if (m.gf === m.ga) return "D";
    return "L";
  }
  return null;
}

export function aggregateMatchesToSeasonRow(
  season: string,
  compGroup: CompGroup,
  matches: ClubMatchRow[],
  baseRow?: ClubSeasonRow
): ClubSeasonRow {
  const played = getPlayedMatches(matches);
  let w = 0;
  let d = 0;
  let l = 0;
  let gf = 0;
  let ga = 0;
  let cs = 0;
  let xgSum = 0;
  let xgCount = 0;
  let xgaSum = 0;
  let xgaCount = 0;
  let possSum = 0;
  let possCount = 0;
  let shotsSum = 0;
  let shotsCount = 0;

  for (const m of played) {
    const res = computeResultForMatch(m);
    if (res === "W") w += 1;
    else if (res === "D") d += 1;
    else if (res === "L") l += 1;
    const gFor = m.gf ?? 0;
    const gAgainst = m.ga ?? 0;
    gf += gFor;
    ga += gAgainst;
    if (gAgainst === 0) cs += 1;
    if (typeof m.xg === "number" && Number.isFinite(m.xg)) {
      xgSum += m.xg;
      xgCount += 1;
    }
    if (typeof m.xga === "number" && Number.isFinite(m.xga)) {
      xgaSum += m.xga;
      xgaCount += 1;
    }
    if (typeof m.possession === "number" && Number.isFinite(m.possession)) {
      possSum += m.possession;
      possCount += 1;
    }
    if (typeof m.shots === "number" && Number.isFinite(m.shots)) {
      shotsSum += m.shots;
      shotsCount += 1;
    }
  }

  const mp = played.length;
  const pts = w * 3 + d;
  const ppg = mp > 0 ? pts / mp : 0;
  const winPct = mp > 0 ? (w / mp) * 100 : 0;
  const cleanSheetPct = mp > 0 ? (cs / mp) * 100 : 0;
  const xg = xgCount > 0 ? xgSum : baseRow?.xg ?? null;
  const xga = xgaCount > 0 ? xgaSum : baseRow?.xga ?? null;

  return {
    season,
    compGroup,
    competition: baseRow?.competition,
    rank: compGroup === "laliga" ? baseRow?.rank ?? null : null,
    mp,
    w,
    d,
    l,
    gf,
    ga,
    gd: gf - ga,
    pts,
    ppg,
    winPct,
    xg,
    xga,
    xgd: xg !== null && xga !== null ? xg - xga : baseRow?.xgd ?? null,
    xpts: compGroup === "laliga" ? baseRow?.xpts ?? null : null,
    possession: possCount > 0 ? possSum / possCount : baseRow?.possession ?? null,
    shotsPer90: shotsCount > 0 ? shotsSum / shotsCount : baseRow?.shotsPer90 ?? null,
    sotPer90: baseRow?.sotPer90 ?? null,
    cleanSheets: cs,
    cleanSheetPct,
    yellowCards: baseRow?.yellowCards ?? null,
    redCards: baseRow?.redCards ?? null,
    manager: baseRow?.manager ?? null,
    topScorer: baseRow?.topScorer ?? null,
    topScorerGoals: baseRow?.topScorerGoals ?? null,
  };
}

/**
 * Returns sorted (oldest -> newest) ClubSeasonRow[] for the active CompGroup.
 * Uses precomputed `dossier.seasons` rows when present for `compGroup`, or aggregates from `dossier.matches`.
 */
export function getSeasonRowsForComp(
  dossier: ClubDossierData,
  comp: CompGroup
): ClubSeasonRow[] {
  const precomputed = (dossier.seasons || []).filter(
    (s) => normalizeCompGroup(s.compGroup) === comp
  );

  if (precomputed.length > 0) {
    return [...precomputed].sort((a, b) => seasonStartNum(a.season) - seasonStartNum(b.season));
  }

  // For 'laliga', fall back to any season row if compGroup wasn't tagged
  if (comp === "laliga" && dossier.seasons && dossier.seasons.length > 0) {
    return [...dossier.seasons].sort((a, b) => seasonStartNum(a.season) - seasonStartNum(b.season));
  }

  // Group matches by season for the requested comp
  const filteredMatches = filterMatchesByComp(dossier.matches || [], comp);
  const bySeason = new Map<string, ClubMatchRow[]>();
  for (const m of filteredMatches) {
    const arr = bySeason.get(m.season) || [];
    arr.push(m);
    bySeason.set(m.season, arr);
  }

  // If comp === 'all' and matches only cover recent seasons, enrich older seasons from dossier.seasons
  const seasonSet = new Set<string>(bySeason.keys());
  if (comp === "all") {
    for (const s of dossier.seasons || []) {
      seasonSet.add(s.season);
    }
  }

  const baseBySeason = new Map<string, ClubSeasonRow>();
  for (const s of dossier.seasons || []) {
    if (!baseBySeason.has(s.season) || normalizeCompGroup(s.compGroup) === "laliga") {
      baseBySeason.set(s.season, s);
    }
  }

  const rows: ClubSeasonRow[] = [];
  for (const season of sortSeasonsAsc(Array.from(seasonSet))) {
    const seasonMatches = bySeason.get(season) || [];
    const played = getPlayedMatches(seasonMatches);
    const base = baseBySeason.get(season);
    if (played.length > 0) {
      rows.push(aggregateMatchesToSeasonRow(season, comp, seasonMatches, base));
    } else if (comp === "all" && base) {
      rows.push({ ...base, compGroup: "all" });
    }
  }

  return rows;
}

export interface SplitSummary {
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  winPct: number;
  cleanSheets: number;
  cleanSheetPct: number;
  xg: number | null;
  xga: number | null;
}

export function computeSplitFromMatches(matches: ClubMatchRow[]): SplitSummary {
  const played = getPlayedMatches(matches);
  let w = 0;
  let d = 0;
  let l = 0;
  let gf = 0;
  let ga = 0;
  let cs = 0;
  let xgSum = 0;
  let xgCount = 0;
  let xgaSum = 0;
  let xgaCount = 0;

  for (const m of played) {
    const res = computeResultForMatch(m);
    if (res === "W") w += 1;
    else if (res === "D") d += 1;
    else if (res === "L") l += 1;
    gf += m.gf ?? 0;
    ga += m.ga ?? 0;
    if ((m.ga ?? 0) === 0) cs += 1;
    if (typeof m.xg === "number" && Number.isFinite(m.xg)) {
      xgSum += m.xg;
      xgCount += 1;
    }
    if (typeof m.xga === "number" && Number.isFinite(m.xga)) {
      xgaSum += m.xga;
      xgaCount += 1;
    }
  }

  const mp = played.length;
  const pts = w * 3 + d;
  return {
    mp,
    w,
    d,
    l,
    gf,
    ga,
    gd: gf - ga,
    pts,
    ppg: mp > 0 ? pts / mp : 0,
    winPct: mp > 0 ? (w / mp) * 100 : 0,
    cleanSheets: cs,
    cleanSheetPct: mp > 0 ? (cs / mp) * 100 : 0,
    xg: xgCount > 0 ? xgSum : null,
    xga: xgaCount > 0 ? xgaSum : null,
  };
}

export function getMatchSot(m: ExtendedClubMatchRow): number | null {
  const v = m.sot ?? m.shotsOnTarget;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function getMatchSota(m: ExtendedClubMatchRow): number | null {
  const v = m.sota ?? m.sotAgainst;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function getMatchSaves(m: ExtendedClubMatchRow): number | null {
  if (typeof m.saves === "number" && Number.isFinite(m.saves)) return m.saves;
  const sota = getMatchSota(m);
  if (sota !== null && m.ga !== null) {
    return Math.max(0, sota - m.ga);
  }
  return null;
}

export function getResultStyles(result: ResultCode | null): {
  bg: string;
  color: string;
  label: string;
} {
  if (result === "W") {
    return { bg: "var(--success-soft)", color: "var(--success)", label: "W" };
  }
  if (result === "D") {
    return { bg: "var(--warning-soft)", color: "var(--warning)", label: "D" };
  }
  if (result === "L") {
    return { bg: "var(--danger-soft)", color: "var(--danger)", label: "L" };
  }
  return { bg: "var(--bg-secondary)", color: "var(--text-muted)", label: "—" };
}

export interface PaceSeasonSummary {
  season: string;
  gamesCount: number;
  pts: number;
  gf: number;
  ga: number;
  xg: number | null;
  xga: number | null;
  shots: number | null;
  sot: number | null;
  shotsAgainst: number | null;
  sotAgainst: number | null;
  cs: number;
}

/**
 * Computes cumulative totals across the first `nGames` played matches of each season.
 */
export function computeSeasonPaceRankings(
  matches: ExtendedClubMatchRow[],
  nGames: number
): PaceSeasonSummary[] {
  const bySeason = new Map<string, ExtendedClubMatchRow[]>();
  for (const m of getPlayedMatches(matches)) {
    const arr = bySeason.get(m.season) || [];
    arr.push(m);
    bySeason.set(m.season, arr);
  }

  const out: PaceSeasonSummary[] = [];
  for (const [season, list] of bySeason.entries()) {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const slice = sorted.slice(0, nGames);
    if (slice.length === 0) continue;

    let pts = 0;
    let gf = 0;
    let ga = 0;
    let cs = 0;
    let xgSum = 0;
    let xgCount = 0;
    let xgaSum = 0;
    let xgaCount = 0;
    let shSum = 0;
    let shCount = 0;
    let sotSum = 0;
    let sotCount = 0;
    let shaSum = 0;
    let shaCount = 0;
    let sotaSum = 0;
    let sotaCount = 0;

    for (const m of slice) {
      pts += computePointsForMatch(m);
      gf += m.gf ?? 0;
      ga += m.ga ?? 0;
      if ((m.ga ?? 0) === 0) cs += 1;
      if (typeof m.xg === "number") {
        xgSum += m.xg;
        xgCount += 1;
      }
      if (typeof m.xga === "number") {
        xgaSum += m.xga;
        xgaCount += 1;
      }
      if (typeof m.shots === "number") {
        shSum += m.shots;
        shCount += 1;
      }
      const sot = getMatchSot(m);
      if (sot !== null) {
        sotSum += sot;
        sotCount += 1;
      }
      if (typeof m.shotsAgainst === "number") {
        shaSum += m.shotsAgainst;
        shaCount += 1;
      }
      const sota = getMatchSota(m);
      if (sota !== null) {
        sotaSum += sota;
        sotaCount += 1;
      }
    }

    out.push({
      season,
      gamesCount: slice.length,
      pts,
      gf,
      ga,
      xg: xgCount > 0 ? xgSum : null,
      xga: xgaCount > 0 ? xgaSum : null,
      shots: shCount > 0 ? shSum : null,
      sot: sotCount > 0 ? sotSum : null,
      shotsAgainst: shaCount > 0 ? shaSum : null,
      sotAgainst: sotaCount > 0 ? sotaSum : null,
      cs,
    });
  }

  return out.sort((a, b) => seasonStartNum(b.season) - seasonStartNum(a.season));
}

export interface LikeForLikeRow {
  key: string;
  opponentSlug: string;
  opponentName: string;
  opponentNameTh?: string;
  venue: "H" | "A" | "N";
  current: ExtendedClubMatchRow;
  previous: ExtendedClubMatchRow | null;
  ptsDelta: number | null;
  gfDelta: number | null;
  gaDelta: number | null;
  xgDelta: number | null;
  xgaDelta: number | null;
}

/**
 * Matches fixtures in `currentSeason` against the exact same opponent + venue in `prevSeason`.
 */
export function computeLikeForLike(
  matches: ExtendedClubMatchRow[],
  currentSeason: string,
  prevSeason: string | null
): LikeForLikeRow[] {
  const currPlayed = getPlayedMatches(matches)
    .filter((m) => m.season === currentSeason)
    .sort((a, b) => a.date.localeCompare(b.date));

  const prevMap = new Map<string, ExtendedClubMatchRow>();
  if (prevSeason) {
    for (const m of getPlayedMatches(matches).filter((x) => x.season === prevSeason)) {
      prevMap.set(`${m.opponentSlug}__${m.venue}`, m);
    }
  }

  return currPlayed.map((m) => {
    const key = `${m.opponentSlug}__${m.venue}`;
    const prev = prevMap.get(key) ?? null;
    const currPts = computePointsForMatch(m);
    const prevPts = prev ? computePointsForMatch(prev) : null;
    return {
      key: `${m.id}_${key}`,
      opponentSlug: m.opponentSlug,
      opponentName: m.opponentName,
      opponentNameTh: m.opponentNameTh,
      venue: m.venue,
      current: m,
      previous: prev,
      ptsDelta: prevPts !== null ? currPts - prevPts : null,
      gfDelta: prev && m.gf !== null && prev.gf !== null ? m.gf - prev.gf : null,
      gaDelta: prev && m.ga !== null && prev.ga !== null ? m.ga - prev.ga : null,
      xgDelta:
        prev && typeof m.xg === "number" && typeof prev.xg === "number"
          ? m.xg - prev.xg
          : null,
      xgaDelta:
        prev && typeof m.xga === "number" && typeof prev.xga === "number"
          ? m.xga - prev.xga
          : null,
    };
  });
}

export function getAttackMetricForSeason(
  dossier: ClubDossierData,
  season: string
): ClubAttackMetrics | null {
  const map = normalizeMetricMap(dossier.attack);
  return map[season] ?? null;
}

export function getDefenseMetricForSeason(
  dossier: ClubDossierData,
  season: string
): ClubDefenseMetrics | null {
  const map = normalizeMetricMap(dossier.defense);
  return map[season] ?? null;
}

export function getMiscMetricForSeason(
  dossier: ClubDossierData,
  season: string
): ClubMiscMetrics | null {
  const map = normalizeMetricMap(dossier.misc);
  return map[season] ?? null;
}

export function getDayOfWeekShort(
  dateStr: string | null | undefined,
  lang: Lang,
  timeUtc?: string | null,
  timeBkk?: string | null
): string {
  if (!dateStr) return "—";
  const resolved = resolveKickoffDate(dateStr, timeUtc, timeBkk);
  const d =
    resolved ?? new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", {
      timeZone: "Asia/Bangkok",
      weekday: "short",
    }).format(d);
  } catch {
    return "—";
  }
}

export function computeRolling10Series(
  managers: ManagerEra[],
  matches: ExtendedClubMatchRow[]
): Array<{
  idx: number;
  date: string;
  season: string;
  ppg: number;
  manager: string;
  opponent: string;
}> {
  // Prefer precomputed rolling10Ppg on manager eras if present
  const precomputed: Array<{
    idx: number;
    date: string;
    season: string;
    ppg: number;
    manager: string;
    opponent: string;
  }> = [];
  let runningIdx = 1;
  const sortedEras = [...managers].sort((a, b) => a.from.localeCompare(b.from));
  for (const era of sortedEras) {
    if (Array.isArray(era.rolling10Ppg) && era.rolling10Ppg.length > 0) {
      for (const pt of era.rolling10Ppg) {
        precomputed.push({
          idx: runningIdx++,
          date: pt.date,
          season: pt.season || "",
          ppg: pt.ppg,
          manager: era.name,
          opponent: pt.opponent || "",
        });
      }
    }
  }
  if (precomputed.length > 0) return precomputed;

  // Fallback: compute from club played matches ordered chronologically
  const played = [...getPlayedMatches(matches)].sort((a, b) => a.date.localeCompare(b.date));
  const series: Array<{
    idx: number;
    date: string;
    season: string;
    ppg: number;
    manager: string;
    opponent: string;
  }> = [];
  const windowPts: number[] = [];

  for (let i = 0; i < played.length; i += 1) {
    const m = played[i];
    windowPts.push(computePointsForMatch(m));
    if (windowPts.length > 10) windowPts.shift();
    if (windowPts.length >= 5) {
      const avg = windowPts.reduce((acc, v) => acc + v, 0) / windowPts.length;
      const mgr =
        m.manager ||
        sortedEras.find(
          (e) => m.date >= e.from && (!e.to || m.date <= e.to)
        )?.name ||
        sortedEras[sortedEras.length - 1]?.name ||
        "—";
      series.push({
        idx: i + 1,
        date: m.date,
        season: m.season,
        ppg: avg,
        manager: mgr,
        opponent: m.opponentName,
      });
    }
  }
  return series;
}

export function normalizePosGroup(pos: string | null | undefined): "GK" | "DF" | "MF" | "FW" {
  if (!pos) return "MF";
  const u = pos.toUpperCase();
  if (u.includes("GK") || u.includes("KEEP")) return "GK";
  if (u.includes("DF") || u.includes("CB") || u.includes("LB") || u.includes("RB") || u.includes("WB")) {
    return "DF";
  }
  if (u.includes("FW") || u.includes("ST") || u.includes("CF") || u.includes("LW") || u.includes("RW")) {
    return "FW";
  }
  return "MF";
}
