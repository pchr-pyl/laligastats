import type { PlayerCompareRow } from "@/lib/types";

/** null means the source has no value; it is never shown or ranked as zero. */
export interface DerivedPlayerProfile {
  player: PlayerCompareRow;
  minutesPerApp: number | null;
  ga: number;
  gaPer90: number;
  shotsTotal: number | null;
  sotPer90: number | null;
  sotTotal: number | null;
  shotAccuracyPct: number | null;
  goalsPerShotPct: number | null;
  axesRaw: Record<AxisKey, number | null>;
}

export type AxisKey =
  | "goals"
  | "ga"
  | "assists"
  | "shots"
  | "sot"
  | "accuracy"
  | "goalsPerShot"
  | "minutes";

export type AxisPercentiles = Record<AxisKey, number | null>;

export interface AxisMeta {
  key: AxisKey;
  labelEn: string;
  labelTh: string;
  category: "scoring" | "creativity" | "progression" | "defense";
  isPercent?: boolean;
  isInt?: boolean;
}

export const RADAR_AXES: readonly AxisMeta[] = [
  { key: "goals", labelEn: "Goals", labelTh: "ประตู", category: "scoring" },
  { key: "ga", labelEn: "G+A", labelTh: "ประตู+แอสซิสต์", category: "scoring" },
  { key: "assists", labelEn: "Assists", labelTh: "แอสซิสต์", category: "creativity" },
  { key: "shots", labelEn: "Shots", labelTh: "โอกาสยิง", category: "scoring" },
  { key: "sot", labelEn: "On target", labelTh: "ยิงเข้ากรอบ", category: "scoring" },
  {
    key: "accuracy",
    labelEn: "Accuracy",
    labelTh: "ความแม่นยำ %",
    category: "scoring",
    isPercent: true,
  },
  {
    key: "goalsPerShot",
    labelEn: "Goals/Shot",
    labelTh: "ประตูต่อการยิง %",
    category: "scoring",
    isPercent: true,
  },
  {
    key: "minutes",
    labelEn: "Minutes",
    labelTh: "นาทีลงสนาม",
    category: "progression",
    isInt: true,
  },
] as const;

/** Season total from a per-90 rate, or null when the rate is missing. */
export function totalFromPer90(
  rate: number | null | undefined,
  minutes: number
): number | null {
  return rate == null ? null : Math.round(rate * (minutes / 90));
}

export function deriveProfile(player: PlayerCompareRow): DerivedPlayerProfile {
  const minutes = player.minutes ?? 0;
  const goalsPer90 = player.per90.goals;
  const assistsPer90 = player.per90.assists;
  const gaPer90 = goalsPer90 + assistsPer90;
  const shotsPer90 = player.per90.shots ?? null;
  const sotPer90 = player.per90.sot ?? null;
  const shotAccuracyPct =
    shotsPer90 != null && shotsPer90 > 0 && sotPer90 != null
      ? Math.min(100, (sotPer90 / shotsPer90) * 100)
      : null;
  const goalsPerShotPct =
    shotsPer90 != null && shotsPer90 > 0
      ? Math.min(100, (goalsPer90 / shotsPer90) * 100)
      : null;

  return {
    player,
    minutesPerApp: player.appearances > 0 ? minutes / player.appearances : null,
    ga: player.goals + player.assists,
    gaPer90,
    shotsTotal: totalFromPer90(shotsPer90, minutes),
    sotPer90,
    sotTotal: totalFromPer90(sotPer90, minutes),
    shotAccuracyPct,
    goalsPerShotPct,
    axesRaw: {
      goals: goalsPer90,
      ga: gaPer90,
      assists: assistsPer90,
      shots: shotsPer90,
      sot: sotPer90,
      accuracy: shotAccuracyPct,
      goalsPerShot: goalsPerShotPct,
      minutes,
    },
  };
}

export function computePercentiles(
  target: DerivedPlayerProfile,
  pool: DerivedPlayerProfile[],
  scope: "samePos" | "allOutfield"
): AxisPercentiles {
  const peers = pool.filter((p) => {
    if (p.player.position === "GK") return false;
    if (scope === "samePos") return p.player.position === target.player.position;
    return true;
  });
  const effectivePeers = peers.length >= 3 ? peers : pool;

  const out = {} as AxisPercentiles;
  for (const axis of RADAR_AXES) {
    const val = target.axesRaw[axis.key];
    const known = effectivePeers
      .map((p) => p.axesRaw[axis.key])
      .filter((v): v is number => v != null);
    if (val == null || known.length === 0) {
      out[axis.key] = null;
      continue;
    }
    const below = known.filter((v) => v < val).length;
    const equal = known.filter((v) => v === val).length;
    const rawPct = ((below + equal * 0.5) / known.length) * 100;
    out[axis.key] = Math.max(1, Math.min(99, Math.round(rawPct)));
  }
  return out;
}

export interface SharedAxis {
  axis: AxisMeta;
  a: number;
  b: number;
}

/** Axes where both players have a real percentile. */
export function sharedAxes(pctA: AxisPercentiles, pctB: AxisPercentiles): SharedAxis[] {
  return RADAR_AXES.flatMap((axis) => {
    const a = pctA[axis.key];
    const b = pctB[axis.key];
    return a == null || b == null ? [] : [{ axis, a, b }];
  });
}

export function computeStyleOverlap(pctA: AxisPercentiles, pctB: AxisPercentiles): number {
  const axes = sharedAxes(pctA, pctB);
  if (axes.length === 0) return 0;
  const avgDiff = axes.reduce((s, d) => s + Math.abs(d.a - d.b), 0) / axes.length;
  return Math.max(0, Math.min(100, 100 - avgDiff));
}

/**
 * The same player in another season's pool. Ids contain the club, so a player
 * who moved is matched by name and nationality when exactly one row fits.
 */
export function findSamePlayer(
  player: PlayerCompareRow,
  pool: PlayerCompareRow[]
): PlayerCompareRow | null {
  const byId = pool.find((p) => p.id === player.id);
  if (byId) return byId;
  const byName = pool.filter(
    (p) => p.name === player.name && p.nationality === player.nationality
  );
  return byName.length === 1 ? byName[0] : null;
}

export function findStatisticalTwins(
  target: DerivedPlayerProfile,
  allProfiles: DerivedPlayerProfile[],
  excludeId: string,
  limit = 5
): Array<{ profile: DerivedPlayerProfile; similarity: number }> {
  const targetPct = computePercentiles(target, allProfiles, "allOutfield");
  return allProfiles
    .filter((p) => p.player.id !== target.player.id && p.player.id !== excludeId)
    .map((candidate) => {
      const candPct = computePercentiles(candidate, allProfiles, "allOutfield");
      const similarity = computeStyleOverlap(targetPct, candPct);
      return { profile: candidate, similarity };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}
