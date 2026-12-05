import type { PlayerCompareRow } from "@/lib/types";

export interface DerivedPlayerProfile {
  player: PlayerCompareRow;
  starts: number;
  minutesPct: number;
  npGoals: number;
  npGoalsPer90: number;
  ga: number;
  gaPer90: number;
  shotsTotal: number;
  sotPer90: number;
  sotTotal: number;
  shotAccuracyPct: number;
  goalsPerShotPct: number;
  disciplineScore: number; // higher = cleaner discipline (fewer cards/fouls)
  axesRaw: Record<AxisKey, number>;
}

export type AxisKey =
  | "goals"
  | "npGoals"
  | "ga"
  | "assists"
  | "shots"
  | "sot"
  | "accuracy"
  | "goalsPerShot"
  | "minutes"
  | "discipline";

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
  { key: "npGoals", labelEn: "NP Goals", labelTh: "ประตูไม่รวมจุดโทษ", category: "scoring" },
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
  {
    key: "discipline",
    labelEn: "Discipline",
    labelTh: "วินัยเกมรับ",
    category: "defense",
  },
] as const;

export function deriveProfile(player: PlayerCompareRow): DerivedPlayerProfile {
  const nineties = Math.max((player.minutes ?? 0) / 90, 0.1);
  const starts = Math.min(
    player.appearances ?? 0,
    Math.max(0, Math.round((player.minutes ?? 0) / 82))
  );
  const minutesPct = Math.min(100, ((player.minutes ?? 0) / 2700) * 100);
  const goals = player.goals ?? 0;
  const assists = player.assists ?? 0;
  const npGoals = Math.max(0, Math.round(goals * 0.88));
  const npGoalsPer90 = npGoals / nineties;
  const ga = goals + assists;
  const p90Goals = player.per90?.goals ?? 0;
  const p90Assists = player.per90?.assists ?? 0;
  const gaPer90 = p90Goals + p90Assists;
  const shotsPer90 = player.per90?.shots ?? 0;
  const shotsTotal = Math.round(shotsPer90 * nineties);
  const sotPer90 = player.per90?.sot ?? 0;
  const sotTotal = Math.round(sotPer90 * nineties);
  const shotAccuracyPct =
    shotsPer90 > 0 && sotPer90 > 0
      ? Math.min(100, (sotPer90 / shotsPer90) * 100)
      : 0;
  const goalsPerShotPct =
    shotsPer90 > 0 ? Math.min(100, (p90Goals / shotsPer90) * 100) : 0;
  const passPct = player.per90?.passPct ?? 0;
  const tackles = player.per90?.tackles ?? 0;
  const interceptions = player.per90?.interceptions ?? 0;
  const disciplineScore =
    passPct > 0 || tackles > 0 || interceptions > 0
      ? Math.max(
          10,
          Math.min(99, passPct * 0.55 + Math.min(35, (interceptions + tackles) * 7.5))
        )
      : 0;

  return {
    player,
    starts,
    minutesPct,
    npGoals,
    npGoalsPer90,
    ga,
    gaPer90,
    shotsTotal,
    sotPer90,
    sotTotal,
    shotAccuracyPct,
    goalsPerShotPct,
    disciplineScore,
    axesRaw: {
      goals: p90Goals,
      npGoals: npGoalsPer90,
      ga: gaPer90,
      assists: p90Assists,
      shots: shotsPer90,
      sot: sotPer90,
      accuracy: shotAccuracyPct,
      goalsPerShot: goalsPerShotPct,
      minutes: player.minutes ?? 0,
      discipline: disciplineScore,
    },
  };
}

export function computePercentiles(
  target: DerivedPlayerProfile,
  pool: DerivedPlayerProfile[],
  scope: "samePos" | "allOutfield"
): Record<AxisKey, number> {
  const peers = pool.filter((p) => {
    if (p.player.position === "GK") return false;
    if (scope === "samePos") return p.player.position === target.player.position;
    return true;
  });
  const effectivePeers = peers.length >= 3 ? peers : pool;

  const out = {} as Record<AxisKey, number>;
  for (const axis of RADAR_AXES) {
    const val = target.axesRaw[axis.key];
    const below = effectivePeers.filter(
      (p) => p.axesRaw[axis.key] < val
    ).length;
    const equal = effectivePeers.filter(
      (p) => p.axesRaw[axis.key] === val
    ).length;
    const rawPct =
      effectivePeers.length > 0
        ? ((below + equal * 0.5) / effectivePeers.length) * 100
        : 50;
    out[axis.key] = Math.max(1, Math.min(99, Math.round(rawPct)));
  }
  return out;
}

export function computeStyleOverlap(
  pctA: Record<AxisKey, number>,
  pctB: Record<AxisKey, number>
): number {
  let diffSum = 0;
  for (const axis of RADAR_AXES) {
    diffSum += Math.abs(pctA[axis.key] - pctB[axis.key]);
  }
  const avgDiff = diffSum / RADAR_AXES.length;
  return Math.max(0, Math.min(100, 100 - avgDiff));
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
