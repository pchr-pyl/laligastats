import type { MatchDetailData, MatchLineupPlayer } from "@/lib/types";
import type { BoardGoal } from "../Scoreboard";

export type Side = "home" | "away";
export type MatchEvent = NonNullable<MatchDetailData["events"]>[number];
export type MatchPlayer = NonNullable<MatchDetailData["players"]>[number];

export const GOAL_TYPES = ["goal", "penalty", "own_goal"];
export const minuteOf = (e: MatchEvent) => (e.extraMinute ? `${e.minute}+${e.extraMinute}'` : `${e.minute}'`);

export function goalsOf(m: MatchDetailData): BoardGoal[] {
  return (m.events ?? [])
    .filter((e) => GOAL_TYPES.includes(e.type))
    .map((e) => ({ side: e.team, player: e.player, min: `${minuteOf(e)}${e.type === "penalty" ? " (P)" : e.type === "own_goal" ? " (OG)" : ""}` }));
}

export const surname = (name: string) => {
  const p = name.trim().split(/\s+/);
  return p[p.length - 1];
};

export interface Placed extends MatchLineupPlayer { px: number; py: number }

/** Positions on a shared pitch (0–100 both ways): home fills the left half, away the right. */
export function placeLineup(players: MatchLineupPlayer[], formation: string | null | undefined, side: Side): Placed[] {
  if (!players.length) return [];
  // formations can carry symbols, such as "4-4-2◆" or "4-2-3-1 (1)"
  const rows = ((formation || "").match(/\d+(?:-\d+)+/)?.[0] || "4-3-3").split("-").map(Number).filter((n) => n > 0);
  const lines = [1, ...rows];
  const has = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const ordered = [...players];
  // without coordinates the keeper has to lead the list
  if (!players.some((p) => has(p.x) && has(p.y))) {
    const gk = ordered.findIndex((p) => (p.position || "").toUpperCase().includes("GK"));
    if (gk > 0) ordered.unshift(...ordered.splice(gk, 1));
  }
  const out: Placed[] = [];
  let i = 0;
  for (let line = 0; line < lines.length && i < ordered.length; line += 1) {
    const along = lines.length > 1 ? line / (lines.length - 1) : 0;
    for (let slot = 0; slot < lines[line] && i < ordered.length; slot += 1, i += 1) {
      const p = ordered[i];
      const px = has(p.x)
        ? side === "home" ? Math.min(47, Math.max(5, p.x * 0.48)) : Math.min(95, Math.max(53, 100 - p.x * 0.48))
        : side === "home" ? 6 + along * 37 : 94 - along * 37;
      const py = has(p.y) ? Math.min(92, Math.max(8, p.y)) : ((slot + 1) / (lines[line] + 1)) * 92 + 4;
      out.push({ ...p, px, py });
    }
  }
  for (; i < ordered.length; i += 1) out.push({ ...ordered[i], px: side === "home" ? 36 : 64, py: 18 + (i % 5) * 16 });
  return out;
}
