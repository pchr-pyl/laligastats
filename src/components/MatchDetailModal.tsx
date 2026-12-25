"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
  MapPin,
  Shield,
  Users,
  X,
  Activity,
  Target,
  BarChart3,
  ListChecks,
  History,
  GitBranch,
  UserCheck,
} from "lucide-react";
import { fetchMatchDetail } from "@/lib/data";
import { t } from "@/lib/i18n";
import {
  formatBkkDateTime,
  formatBkkTime,
  formatDateShort,
  formatDecimal,
  formatInt,
  formatPercent,
  isSafeExternalUrl,
} from "@/lib/format";
import { useAppStore } from "@/store/useAppStore";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import type {
  MatchDetailData,
  MatchLineupPlayer,
  MatchShotEvent,
  MatchStatComparison,
  PassNetworkNode,
  PassDistributionTeam,
  PassNetworkEdge,
} from "@/lib/types";

export interface MatchDetailModalProps {
  matchId: string | null;
  matchIds?: string[];
  onSelectMatch?: (matchId: string) => void;
  onClose: () => void;
  standalone?: boolean;
}

function MatchTeamHeading({
  team,
  name,
  side,
  onClose,
}: {
  team: MatchDetailData["home"];
  name: string;
  side: "home" | "away";
  onClose: () => void;
}) {
  const className = side === "home"
    ? "group flex flex-col items-end gap-1.5 text-right sm:flex-row sm:items-center sm:justify-end sm:gap-3"
    : "group flex flex-col items-start gap-1.5 text-left sm:flex-row-reverse sm:items-center sm:justify-end sm:gap-3";

  const content = (
    <>
      <div>
        <div className="font-display text-base font-bold text-white group-hover:text-[#ff9c97] sm:text-xl">
          {name}
        </div>
        {team.formation && <div className="text-[11px] text-white/60">{team.formation}</div>}
      </div>
      {team.logo && (
        <img
          src={team.logo}
          alt={name}
          width={44}
          height={44}
          className="h-10 w-10 shrink-0 object-contain sm:h-12 sm:w-12"
        />
      )}
    </>
  );

  return team.external
    ? <div className={className}>{content}</div>
    : <Link href={`/${team.slug}/`} onClick={onClose} className={className}>{content}</Link>;
}

type ModalTab =
  | "facts"
  | "lineups"
  | "passing"
  | "stats"
  | "shots"
  | "players"
  | "h2h";

type EventFilter = "all" | "goals" | "cards";
type TacticalOverlay = "passNetwork" | "defensive" | "territory";

interface ExtendedPlayerRow {
  team: "home" | "away";
  name: string;
  number?: number | null;
  position: string;
  minutes: number;
  goals: number;
  assists: number;
  pk?: number | null;
  pkAtt?: number | null;
  shots?: number | null;
  sot?: number | null;
  yellowCards?: number | null;
  redCards?: number | null;
  fouls?: number | null;
  fouled?: number | null;
  offsides?: number | null;
  crosses?: number | null;
  tacklesWon?: number | null;
  tackles?: number | null;
  interceptions?: number | null;
  ownGoals?: number | null;
  pkWon?: number | null;
  pkCon?: number | null;
  xg?: number | null;
  xa?: number | null;
  keyPasses?: number | null;
  passes?: number | null;
  passPct?: number | null;
  rating?: number | null;
}

function getFormationCoords(
  players: MatchLineupPlayer[],
  formation: string | null | undefined,
  side: "home" | "away"
): Array<MatchLineupPlayer & { px: number; py: number }> {
  if (!players || players.length === 0) return [];

  // Extract clean numeric formation pattern even if FBref includes symbols like "4-4-2◆" or "4-2-3-1 (1)"
  const matchedFormation = (formation || "").match(/\d+(?:-\d+)+/)?.[0] || "4-3-3";
  const rows = matchedFormation
    .split("-")
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  const lines = rows.length > 0 ? [1, ...rows] : [1, 4, 3, 3];

  // When explicit (x, y) coords are missing (e.g. FBref lineups), ensure GK occupies slot 0
  const hasExplicitCoords = players.some(
    (p) => typeof p.x === "number" && Number.isFinite(p.x) && typeof p.y === "number" && Number.isFinite(p.y)
  );
  const ordered = [...players];
  if (!hasExplicitCoords) {
    const gkIdx = ordered.findIndex((p) => (p.position || "").toUpperCase().includes("GK"));
    if (gkIdx > 0) {
      const [gk] = ordered.splice(gkIdx, 1);
      ordered.unshift(gk);
    }
  }

  const placed: Array<MatchLineupPlayer & { px: number; py: number }> = [];
  let idx = 0;

  for (let lineIdx = 0; lineIdx < lines.length && idx < ordered.length; lineIdx += 1) {
    const count = lines[lineIdx];
    const lineProgress = lines.length > 1 ? lineIdx / (lines.length - 1) : 0;
    // Home occupies left half (x: 8 -> 45), Away occupies right half (x: 92 -> 55)
    const defaultX =
      side === "home" ? 8 + lineProgress * 37 : 92 - lineProgress * 37;

    for (let slot = 0; slot < count && idx < ordered.length; slot += 1) {
      const p = ordered[idx];
      idx += 1;
      const defaultY = ((slot + 1) / (count + 1)) * 84 + 8;

      const px =
        typeof p.x === "number" && Number.isFinite(p.x)
          ? side === "home"
            ? Math.min(47, Math.max(5, p.x * 0.48))
            : Math.min(95, Math.max(53, 100 - p.x * 0.48))
          : defaultX;
      const py =
        typeof p.y === "number" && Number.isFinite(p.y)
          ? Math.min(92, Math.max(8, p.y))
          : defaultY;

      placed.push({ ...p, px, py });
    }
  }

  // Remaining players if formation count < lineup length
  while (idx < ordered.length) {
    const p = ordered[idx];
    idx += 1;
    placed.push({
      ...p,
      px: side === "home" ? 36 : 64,
      py: 18 + (idx % 5) * 16,
    });
  }

  return placed;
}

function formatStatValue(
  val: number | null | undefined,
  fmt?: "int" | "decimal" | "percent"
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (fmt === "percent") return formatPercent(val);
  if (fmt === "decimal") return formatDecimal(val);
  if (fmt === "int") return formatInt(val);
  // Heuristic: integers stay integers, floats strictly 2 decimals
  return Number.isInteger(val) ? formatInt(val) : formatDecimal(val);
}

function categorizeStat(stat: MatchStatComparison): "top" | "shots" | "defence" | "discipline" {
  const k = `${stat.key} ${stat.labelEn}`.toLowerCase();
  if (
    k.includes("shot") ||
    k.includes("sot") ||
    k.includes("big chance") ||
    k.includes("woodwork") ||
    k.includes("box")
  ) {
    return "shots";
  }
  if (
    k.includes("tackle") ||
    k.includes("intercept") ||
    k.includes("clear") ||
    k.includes("save") ||
    k.includes("aerial") ||
    k.includes("duel") ||
    k.includes("block") ||
    k.includes("ppda")
  ) {
    return "defence";
  }
  if (
    k.includes("foul") ||
    k.includes("card") ||
    k.includes("yellow") ||
    k.includes("red") ||
    k.includes("offside")
  ) {
    return "discipline";
  }
  return "top";
}

function shortSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return parts[parts.length - 1];
}

function SplitStatBar({
  label,
  homeVal,
  awayVal,
  format,
  homeColor,
  awayColor,
}: {
  label: string;
  homeVal: number | null;
  awayVal: number | null;
  format?: "int" | "decimal" | "percent";
  homeColor: string;
  awayColor: string;
}) {
  const h = typeof homeVal === "number" && Number.isFinite(homeVal) ? Math.max(0, homeVal) : 0;
  const a = typeof awayVal === "number" && Number.isFinite(awayVal) ? Math.max(0, awayVal) : 0;
  const total = h + a;
  const homePct = total > 0 ? (h / total) * 100 : 50;
  const awayPct = total > 0 ? (a / total) * 100 : 50;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold tabular-nums text-[var(--text)]">
          {formatStatValue(homeVal, format)}
        </span>
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="font-semibold tabular-nums text-[var(--text)]">
          {formatStatValue(awayVal, format)}
        </span>
      </div>
      <div
        className="flex h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${homePct}%`, backgroundColor: homeColor }}
        />
        <div className="w-[2px] shrink-0 bg-[var(--surface)]" />
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${awayPct}%`, backgroundColor: awayColor }}
        />
      </div>
    </div>
  );
}

export function getTacticalSourceLabel(
  source: string | null | undefined,
  lang: "en" | "th"
): string | null {
  if (!source) return null;
  const s = source.toLowerCase();
  if (s === "sofascore") return "Sofascore";
  if (s === "whoscored+fotmob") return "WhoScored + FotMob";
  if (s === "whoscored") return "WhoScored";
  if (s === "fotmob") return "FotMob";
  if (s.includes("model")) return lang === "th" ? "โมเดลแท็กติก" : "Tactical Model";
  return source;
}

function TacticalSourcePill({
  source,
  lang,
}: {
  source: string | null | undefined;
  lang: "en" | "th";
}) {
  const label = getTacticalSourceLabel(source, lang);
  if (!label) return null;
  const isModel = (source || "").toLowerCase() === "model";
  return (
    <span
      title={
        isModel
          ? lang === "th"
            ? "ข้อมูลจำลองเชิงโครงสร้างจากสกอร์ ไลน์อัพ และเหตุการณ์จริงของแมตช์"
            : "Structured model derived from real match score, lineups and events"
          : lang === "th"
            ? "ข้อมูลจากผู้ให้บริการภายนอก"
            : "Live external tracking feed"
      }
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border)",
        color: "var(--text-secondary)",
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: isModel ? "var(--chart-neutral)" : "var(--info)" }}
      />
      {lang === "th" ? "แหล่งข้อมูล: " : "Source: "}
      {label}
    </span>
  );
}

function PassDistributionTable({
  name,
  team,
  lang,
}: {
  name: string;
  team: PassDistributionTeam;
  lang: "en" | "th";
}) {
  const counts = new Map(team.edges.map(({ from, to, count }) => [`${from}:${to}`, count]));
  const maxCount = Math.max(1, ...team.edges.map(({ count }) => count));
  const scrollLabel = t(lang, "match.passingDistribution", { team: name });

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-[var(--border)]">
      <h4 className="px-3 py-2 font-semibold text-[var(--text)]">{name}</h4>
      <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={scrollLabel}>
        <table className="w-full border-collapse whitespace-nowrap text-xs tabular-nums">
          <thead className="bg-[var(--bg-secondary)] text-[var(--text)]">
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-[var(--bg-secondary)] px-3 py-1.5 text-left">
                {t(lang, "match.passingFromTo")}
              </th>
              {team.nodes.map(({ id, number, name: player }) => (
                <th key={id} scope="col" title={player} className="min-w-8 px-1.5 py-1.5 text-center">
                  <span className="sr-only">{player} </span>{formatInt(number)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {team.nodes.map((from) => (
              <tr key={from.id} className="border-t border-[var(--border-light)]">
                <th scope="row" className="sticky left-0 z-10 bg-[var(--surface)] px-3 py-1 text-left font-medium">
                  {formatInt(from.number)} {from.name}
                </th>
                {team.nodes.map((to) => {
                  const count = counts.get(`${from.id}:${to.id}`) ?? 0;
                  return (
                    <td
                      key={to.id}
                      className="px-1.5 py-1 text-center"
                      style={{
                        backgroundColor: count ? `color-mix(in srgb, var(--info) ${(count / maxCount) * 28 + 5}%, transparent)` : undefined,
                        color: count ? "var(--text)" : "var(--text-muted)",
                      }}
                    >
                      {from.id === to.id ? "—" : formatInt(count)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {team.unpairedPasses > 0 && (
        <p className="border-t border-[var(--border-light)] px-3 py-2 text-xs text-[var(--text-muted)]">
          {t(lang, "match.passingUnpaired", { count: formatInt(team.unpairedPasses) })}
        </p>
      )}
    </section>
  );
}

function PassNetworkPitch({
  teamName,
  color,
  nodes,
  edges,
  overlay,
  lang,
  territoryZones,
  defensiveZones,
  flip = false,
}: {
  teamName: string;
  color: string;
  nodes: PassNetworkNode[];
  edges: PassNetworkEdge[];
  overlay: TacticalOverlay;
  lang: "en" | "th";
  territoryZones?: number[] | null;
  defensiveZones?: number[] | null;
  flip?: boolean;
}) {
  const nodeMap = useMemo(() => {
    const map = new Map<string, PassNetworkNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const maxPasses = Math.max(1, ...nodes.map((n) => n.passes || 1));
  const maxEdge = Math.max(1, ...edges.map((e) => e.count || 1));

  // Real Phase 3 zones (rows = left/center/right flank, cols = def/mid/att third, from team perspective)
  // mapped onto screen grid; falls back to node-derived pass density when zones are unavailable.
  const zoneGrid = useMemo((): Array<{ intensity: number; pct: number | null }> => {
    const realZones =
      overlay === "territory"
        ? territoryZones
        : overlay === "defensive"
          ? defensiveZones
          : null;

    if (Array.isArray(realZones) && realZones.length === 9) {
      const screen: Array<{ intensity: number; pct: number | null }> = Array.from(
        { length: 9 },
        () => ({ intensity: 0, pct: null })
      );
      const peak = Math.max(0.01, ...realZones.map((v) => (Number.isFinite(v) ? v : 0)));
      for (let flank = 0; flank < 3; flank += 1) {
        for (let third = 0; third < 3; third += 1) {
          const val = realZones[flank * 3 + third];
          const safe = Number.isFinite(val) ? val : 0;
          // Home attacks left->right: left flank = top row. Away (flip) attacks right->left: left flank = bottom row.
          const screenRow = flip ? 2 - flank : flank;
          const screenCol = flip ? 2 - third : third;
          screen[screenRow * 3 + screenCol] = { intensity: safe / peak, pct: safe };
        }
      }
      return screen;
    }

    const grid = Array.from({ length: 9 }, () => 0);
    for (const n of nodes) {
      const col = Math.min(2, Math.max(0, Math.floor((n.x / 100) * 3)));
      const row = Math.min(2, Math.max(0, Math.floor((n.y / 100) * 3)));
      grid[row * 3 + col] += n.passes || 1;
    }
    const peak = Math.max(1, ...grid);
    return grid.map((v) => ({ intensity: v / peak, pct: null }));
  }, [defensiveZones, flip, nodes, overlay, territoryZones]);

  return (
    <div
      className="rounded-xl border p-3"
      style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
    >
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--text)]">{teamName}</span>
        <span className="text-[11px] text-[var(--text-muted)]">
          {lang === "th" ? "นาที 0'–90'" : "0'–90' window"}
        </span>
      </div>
      <svg
        viewBox="0 0 105 68"
        className="w-full rounded-lg border"
        style={{ backgroundColor: "#143524", borderColor: "rgba(255,255,255,0.12)" }}
      >
        {/* Pitch markings */}
        <rect x="2" y="2" width="101" height="64" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" />
        <line x1="52.5" y1="2" x2="52.5" y2="66" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" />
        <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" />
        <rect x="2" y="14" width="16" height="40" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" />
        <rect x="87" y="14" width="16" height="40" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.4" />

        {/* Optional Territory / Defensive heatmap overlay */}
        {overlay !== "passNetwork" &&
          zoneGrid.map((cell, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const fill = overlay === "defensive" ? "#f59e0b" : color;
            const x = 2 + col * 33.66;
            const y = 2 + row * 21.33;
            return (
              <g key={idx}>
                <rect
                  x={x}
                  y={y}
                  width={33.66}
                  height={21.33}
                  fill={fill}
                  fillOpacity={0.08 + cell.intensity * 0.5}
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="0.25"
                />
                {cell.pct !== null && (
                  <text
                    x={x + 16.83}
                    y={y + 11.8}
                    textAnchor="middle"
                    fill="#ffffff"
                    fillOpacity={0.92}
                    fontSize="3"
                    fontWeight="700"
                  >
                    {formatPercent(cell.pct)}
                  </text>
                )}
              </g>
            );
          })}

        {/* Pass edges */}
        {overlay === "passNetwork" &&
          edges.map((edge, idx) => {
            const a = nodeMap.get(edge.from);
            const b = nodeMap.get(edge.to);
            if (!a || !b) return null;
            const ax = 4 + (a.x / 100) * 97;
            const ay = 4 + (a.y / 100) * 60;
            const bx = 4 + (b.x / 100) * 97;
            const by = 4 + (b.y / 100) * 60;
            const width = 0.4 + (edge.count / maxEdge) * 2.2;
            const opacity = 0.25 + (edge.count / maxEdge) * 0.6;
            return (
              <line
                key={`${edge.from}-${edge.to}-${idx}`}
                x1={ax}
                y1={ay}
                x2={bx}
                y2={by}
                stroke="rgba(255,255,255,0.9)"
                strokeOpacity={opacity}
                strokeWidth={width}
                strokeLinecap="round"
              />
            );
          })}

        {/* Player nodes */}
        {nodes.map((node) => {
          const cx = 4 + (node.x / 100) * 97;
          const cy = 4 + (node.y / 100) * 60;
          const r = 1.9 + (node.passes / maxPasses) * 2.3;
          return (
            <g key={node.id}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={overlay === "defensive" ? "#f59e0b" : color}
                stroke="#ffffff"
                strokeWidth="0.55"
              />
              {node.number !== undefined && (
                <text
                  x={cx}
                  y={cy + 0.9}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="2.3"
                  fontWeight="700"
                >
                  {node.number}
                </text>
              )}
              <text
                x={cx}
                y={cy + r + 2.5}
                textAnchor="middle"
                fill="rgba(255,255,255,0.92)"
                fontSize="2.1"
                fontWeight="600"
              >
                {shortSurname(node.name)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MatchDetailModal({
  matchId,
  matchIds,
  onSelectMatch,
  onClose,
  standalone = false,
}: MatchDetailModalProps) {
  const lang = useAppStore((s) => s.lang);
  const [data, setData] = useState<MatchDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ModalTab>("facts");
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [tacticalOverlay, setTacticalOverlay] = useState<TacticalOverlay>("passNetwork");
  const [playerTeamTab, setPlayerTeamTab] = useState<"home" | "away">("home");
  const [hoveredShot, setHoveredShot] = useState<MatchShotEvent | null>(null);
  const [copied, setCopied] = useState(false);

  const currentIdx = useMemo(() => {
    if (!matchId || !matchIds || matchIds.length === 0) return -1;
    return matchIds.indexOf(matchId);
  }, [matchId, matchIds]);

  const prevMatchId =
    currentIdx > 0 && matchIds ? matchIds[currentIdx - 1] : null;
  const nextMatchId =
    currentIdx >= 0 && matchIds && currentIdx < matchIds.length - 1
      ? matchIds[currentIdx + 1]
      : null;

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setHoveredShot(null);

    fetchMatchDetail(matchId)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err instanceof Error ? err.message : "Failed to load match");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const dialogRef = useDialogA11y<HTMLDivElement>({
    open: Boolean(matchId),
    onClose,
  });

  useEffect(() => {
    if (!matchId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable ||
        target?.getAttribute("role") === "tab"
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && prevMatchId && onSelectMatch) {
        onSelectMatch(prevMatchId);
      }
      if (e.key === "ArrowRight" && nextMatchId && onSelectMatch) {
        onSelectMatch(nextMatchId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [matchId, prevMatchId, nextMatchId, onSelectMatch]);

  if (!matchId) return null;

  const homeColor = data?.home.color || "#ff4b44";
  const awayColor = data?.away.color || "#2563eb";
  const homeName = data
    ? lang === "th" && data.home.nameTh
      ? data.home.nameTh
      : data.home.name
    : "";
  const awayName = data
    ? lang === "th" && data.away.nameTh
      ? data.away.nameTh
      : data.away.name
    : "";

  const tabs: Array<{ id: ModalTab; labelEn: string; labelTh: string; icon: React.ReactNode }> = [
    { id: "facts", labelEn: "Facts", labelTh: "สรุปเหตุการณ์", icon: <ListChecks size={13} /> },
    { id: "lineups", labelEn: "Lineups", labelTh: "รายชื่อผู้เล่น", icon: <UserCheck size={13} /> },
    { id: "passing", labelEn: "Passing map", labelTh: "โครงข่ายจ่ายบอล", icon: <GitBranch size={13} /> },
    { id: "stats", labelEn: "Stats", labelTh: "สถิติ", icon: <BarChart3 size={13} /> },
    { id: "shots", labelEn: "Shot map", labelTh: "แผนที่ลูกยิง", icon: <Target size={13} /> },
    { id: "players", labelEn: "Players", labelTh: "นักเตะ", icon: <Users size={13} /> },
    { id: "h2h", labelEn: "H2H", labelTh: "สถิติพบกัน", icon: <History size={13} /> },
  ];

  const events = data?.events || [];
  const filteredEvents = events.filter((ev) => {
    if (eventFilter === "goals") {
      return ev.type === "goal" || ev.type === "penalty" || ev.type === "own_goal";
    }
    if (eventFilter === "cards") {
      return ev.type === "yellow" || ev.type === "red";
    }
    return true;
  });

  const goalEvents = events.filter(
    (ev) => ev.type === "goal" || ev.type === "penalty" || ev.type === "own_goal"
  );

  const groupedStats = {
    top: (data?.stats || []).filter((s) => categorizeStat(s) === "top"),
    shots: (data?.stats || []).filter((s) => categorizeStat(s) === "shots"),
    defence: (data?.stats || []).filter((s) => categorizeStat(s) === "defence"),
    discipline: (data?.stats || []).filter((s) => categorizeStat(s) === "discipline"),
  };

  const extendedPlayers = ((data?.players || []) as unknown as ExtendedPlayerRow[]);
  const homePlayers = extendedPlayers.filter((p) => p.team === "home");
  const awayPlayers = extendedPlayers.filter((p) => p.team === "away");
  const visiblePlayers = playerTeamTab === "home" ? homePlayers : awayPlayers;

  const tactical = data?.tactical || null;
  const shots = tactical?.shots || [];
  const xgFlow = tactical?.xgFlow || [];
  const momentum = tactical?.momentum || [];
  const shotCounts = {
    home: { shots: 0, ownGoals: 0 },
    away: { shots: 0, ownGoals: 0 },
  };
  for (const shot of shots) {
    if (shot.team === "home" || shot.team === "away") {
      if (shot.ownGoal) shotCounts[shot.team].ownGoals += 1;
      else shotCounts[shot.team].shots += 1;
    }
  }
  const shotCountLabel = (team: "home" | "away") =>
    `${shotCounts[team].shots}${shotCounts[team].ownGoals > 0 ? ` + ${shotCounts[team].ownGoals} OG` : ""}`;

  const topXgPlayers = [...extendedPlayers]
    .filter((p) => typeof p.xg === "number")
    .sort((a, b) => (b.xg || 0) - (a.xg || 0))
    .slice(0, 3);
  const topKeyPassPlayers = [...extendedPlayers]
    .filter((p) => typeof p.keyPasses === "number" || typeof p.xa === "number")
    .sort((a, b) => (b.xa ?? b.keyPasses ?? 0) - (a.xa ?? a.keyPasses ?? 0))
    .slice(0, 3);
  const topDefPlayers = [...extendedPlayers]
    .filter((p) => typeof p.tackles === "number" || typeof p.interceptions === "number")
    .sort(
      (a, b) =>
        (b.tackles || 0) + (b.interceptions || 0) - ((a.tackles || 0) + (a.interceptions || 0))
    )
    .slice(0, 3);

  const homePitchLineup = getFormationCoords(
    data?.home.lineup || [],
    data?.home.formation,
    "home"
  );
  const awayPitchLineup = getFormationCoords(
    data?.away.lineup || [],
    data?.away.formation,
    "away"
  );

  const sourceLinks = data?.sources
    ? [
        { url: data.sources.uefaMatchCentre, label: lang === "th" ? "รายงานแมตช์ UEFA" : "UEFA match report" },
        { url: data.sources.attendanceContext, label: t(lang, "match.rcCeltaReport") },
        { url: data.sources.opta, label: t(lang, "match.optaCrosses") },
        { url: data.sources.fotmob, label: lang === "th" ? "สถิติ FotMob" : "FotMob statistics" },
        { url: data.sources.fbref, label: lang === "th" ? "รายงานแมตช์ FBref" : "FBref match report" },
      ]
    : [
        {
          url: "https://fbref.com/en/comps/12/schedule/La-Liga-Scores-and-Fixtures",
          label: lang === "th" ? "โปรแกรมแข่ง FBref" : "FBref fixture list",
        },
      ];

  const handleCopyLink = () => {
    if (!matchId || typeof window === "undefined") return;
    const currentUrl = new URL(window.location.href);
    const hasMatchParam =
      currentUrl.searchParams.has("match") ||
      (currentUrl.pathname.startsWith("/match") && currentUrl.searchParams.has("id"));
    const shareUrl = hasMatchParam
      ? currentUrl.toString()
      : `${window.location.origin}/match/?id=${encodeURIComponent(matchId)}`;

    const finish = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).then(finish).catch(() => {
        try {
          const el = document.createElement("textarea");
          el.value = shareUrl;
          el.style.position = "fixed";
          el.style.opacity = "0";
          document.body.appendChild(el);
          el.select();
          document.execCommand("copy");
          document.body.removeChild(el);
          finish();
        } catch {
          // ignore
        }
      });
    }
  };

  const dataTimeUtc = (data as (MatchDetailData & { timeUtc?: string | null }) | null)?.timeUtc;

  const modalCard = (
      <div
        className={`flex w-full max-w-[1060px] flex-col overflow-hidden rounded-2xl border ${
          standalone ? "mx-auto" : "max-h-[92dvh]"
        }`}
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: standalone ? "var(--shadow-md)" : "var(--shadow-lg)",
        }}
      >
        {/* Dark Navy / Brand Banner Header */}
        <div
          className="relative px-4 py-4 text-white sm:px-6 sm:py-5"
          style={{
            background:
              "linear-gradient(135deg, #12101d 0%, #24131c 58%, #3c1719 100%)",
          }}
        >
          {/* Top bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {standalone && (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90 hover:bg-white/20"
                >
                  <ArrowLeft size={12} />
                  <span>{t(lang, "match.backHome")}</span>
                </Link>
              )}
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: "rgba(255, 75, 68, 0.28)", color: "#ffd2cf" }}
              >
                {data?.competition || "La Liga"}
              </span>
              {data?.season && (
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/85">
                  {data.season}
                </span>
              )}
              {data?.matchweek !== null && data?.matchweek !== undefined && (
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/85">
                  {lang === "th"
                    ? `สัปดาห์ที่ ${data.matchweek}${data.totalMatchweeks ? `/${data.totalMatchweeks}` : ""}`
                    : `Matchweek ${data.matchweek}${data.totalMatchweeks ? `/${data.totalMatchweeks}` : ""}`}
                </span>
              )}
              {data?.date && (
                <span className="text-[11px] text-white/80">
                  {formatBkkDateTime(data.date, lang, dataTimeUtc, data.timeBkk)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 cursor-pointer"
                title={t(lang, "match.copyLink")}
              >
                {copied ? <Check size={13} className="text-emerald-300" /> : <Link2 size={13} />}
                <span>{copied ? t(lang, "match.linkCopied") : t(lang, "match.copyLink")}</span>
              </button>
              {matchIds && matchIds.length > 1 && onSelectMatch && (
                <>
                  <button
                    type="button"
                    disabled={!prevMatchId}
                    onClick={() => prevMatchId && onSelectMatch(prevMatchId)}
                    aria-label="Previous match"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={!nextMatchId}
                    onClick={() => nextMatchId && onSelectMatch(nextMatchId)}
                    aria-label="Next match"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight size={16} />
                  </button>
                </>
              )}
              {!standalone && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close modal"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Scoreboard Center */}
          {loading ? (
            <div className="flex items-center justify-center py-8 text-sm text-white/75">
              {lang === "th" ? "กำลังโหลดข้อมูลแมตช์..." : "Loading match report..."}
            </div>
          ) : error || !data ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <div className="font-display text-lg font-bold text-white">
                {t(lang, "match.notFoundTitle")}
              </div>
              <p className="max-w-md text-xs text-white/75">
                {t(lang, "match.notFoundDesc")}
              </p>
              {standalone ? (
                <Link
                  href="/"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
                >
                  <ArrowLeft size={13} />
                  <span>{t(lang, "match.backHome")}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
                >
                  {lang === "th" ? "ปิดหน้าต่าง" : "Close"}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
                <MatchTeamHeading team={data.home} name={homeName} side="home" onClose={onClose} />

                {/* Score / Kickoff */}
                <div className="flex flex-col items-center text-center">
                  {data.status === "played" &&
                  data.home.goals !== null &&
                  data.away.goals !== null ? (
                    <>
                      <div className="font-display text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                        {formatInt(data.home.goals)} – {formatInt(data.away.goals)}
                      </div>
                      <span className="mt-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-white/90">
                        FT
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="font-display text-2xl font-bold tabular-nums text-white/90 sm:text-3xl">
                        {data.timeBkk ? formatBkkTime(data.timeBkk) : "vs"}
                      </div>
                      <span className="mt-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-white/80">
                        {lang === "th" ? "เวลาไทย ICT" : "BKK (UTC+7)"}
                      </span>
                    </>
                  )}
                  {(data.home.xg !== null && data.home.xg !== undefined) ||
                  (data.away.xg !== null && data.away.xg !== undefined) ? (
                    <div className="mt-1 text-[11px] tabular-nums text-white/85">
                      xG {formatDecimal(data.home.xg)} – {formatDecimal(data.away.xg)}
                    </div>
                  ) : null}
                </div>

                <MatchTeamHeading team={data.away} name={awayName} side="away" onClose={onClose} />
              </div>

              {/* Venue / Attendance / Referee strip */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11px] text-white/85">
                {data.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} /> {data.venue}
                  </span>
                )}
                {data.attendance !== null && data.attendance !== undefined && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users size={12} /> {formatInt(data.attendance)}
                  </span>
                )}
                {data.behindClosedDoors && (
                  <span className="inline-flex items-center gap-1">
                    <Users size={12} /> {t(lang, "match.behindClosedDoors")}
                  </span>
                )}
                {data.referee && (
                  <span className="inline-flex items-center gap-1">
                    <Shield size={12} /> {data.referee}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* 7 Tabs Navigation with right-edge scroll fade cue */}
        {data && (
          <div
            className="relative border-b"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <div
              role="tablist"
              aria-label={lang === "th" ? "แท็บข้อมูลแมตช์" : "Match detail tabs"}
              className="flex items-center gap-1 overflow-x-auto px-4 py-2 pr-10 sm:px-6 sm:pr-6"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  {tab.icon}
                  <span>{lang === "th" ? tab.labelTh : tab.labelEn}</span>
                </button>
              );
            })}
          </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:hidden"
              style={{
                background: "linear-gradient(to left, var(--bg-secondary) 20%, transparent)",
              }}
            />
          </div>
        )}

        {/* Tab Content Scroll Body */}
        {data && !loading && (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <>
              {/* 1. FACTS TAB */}
              {activeTab === "facts" && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
                  {/* Events Timeline */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display text-base font-bold text-[var(--text)]">
                        {lang === "th" ? "ไทม์ไลน์เหตุการณ์" : "Match Events"}
                      </h4>
                      <div
                        className="inline-flex rounded-full border p-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border)",
                        }}
                      >
                        {(
                          [
                            ["all", lang === "th" ? "ทั้งหมด" : "All"],
                            ["goals", lang === "th" ? "ประตู" : "Goals"],
                            ["cards", lang === "th" ? "ใบเหลือง/แดง" : "Cards"],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setEventFilter(id)}
                            className="rounded-full px-2.5 py-1 transition-colors cursor-pointer"
                            style={
                              eventFilter === id
                                ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                                : { color: "var(--text-muted)" }
                            }
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredEvents.length === 0 ? (
                      <div
                        className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--text-muted)]"
                        style={{ borderColor: "var(--border)" }}
                      >
                        {lang === "th"
                          ? "ไม่มีเหตุการณ์ในหมวดหมู่นี้"
                          : "No recorded match events for this filter."}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredEvents.map((ev, idx) => {
                          const isHome = ev.team === "home";
                          const badge =
                            ev.type === "goal"
                              ? "⚽"
                              : ev.type === "penalty"
                                ? "⚽ (P)"
                                : ev.type === "own_goal"
                                  ? "⚽ (OG)"
                                  : ev.type === "penalty_saved"
                                    ? t(lang, "match.penaltySaved")
                                    : ev.type === "yellow"
                                      ? "🟨"
                                      : ev.type === "red"
                                        ? "🟥"
                                        : "⇄";
                          const minStr = ev.extraMinute
                            ? `${ev.minute}+${ev.extraMinute}'`
                            : `${ev.minute}'`;

                          return (
                            <div
                              key={`${ev.minute}-${ev.player}-${idx}`}
                              className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border px-3 py-2 text-xs"
                              style={{
                                backgroundColor: "var(--bg)",
                                borderColor: "var(--border-light)",
                              }}
                            >
                              <div className="text-right">
                                {isHome && (
                                  <div>
                                    <span className="font-semibold text-[var(--text)]">
                                      {ev.player}
                                    </span>{" "}
                                    <span>{badge}</span>
                                    {ev.assistOrSub && (
                                      <div className="text-[11px] text-[var(--text-muted)]">
                                        {ev.type === "sub" ? "↓ " : "Ast: "}
                                        {ev.assistOrSub}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                              <span
                                className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
                                style={{
                                  backgroundColor: "var(--surface)",
                                  border: "1px solid var(--border)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                {minStr}
                              </span>
                              <div className="text-left">
                                {!isHome && (
                                  <div>
                                    <span>{badge}</span>{" "}
                                    <span className="font-semibold text-[var(--text)]">
                                      {ev.player}
                                    </span>
                                    {ev.assistOrSub && (
                                      <div className="text-[11px] text-[var(--text-muted)]">
                                        {ev.type === "sub" ? "↓ " : "Ast: "}
                                        {ev.assistOrSub}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right column: Goalscorers + At a glance bars */}
                  <div className="space-y-5">
                    {/* Goalscorers summary */}
                    <div
                      className="rounded-xl border p-4"
                      style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                    >
                      <h4 className="mb-3 font-display text-sm font-bold text-[var(--text)]">
                        {lang === "th" ? "ผู้ทำประตู" : "Goalscorers"}
                      </h4>
                      {goalEvents.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {events.length === 0 &&
                          ((data.home.goals ?? 0) + (data.away.goals ?? 0) > 0)
                            ? lang === "th"
                              ? "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้"
                              : "Detailed match data not available yet"
                            : lang === "th"
                              ? "ไม่มีประตูในแมตช์นี้"
                              : "No goals recorded."}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                              {homeName}
                            </div>
                            {goalEvents
                              .filter((g) => g.team === "home")
                              .map((g, i) => (
                                <div key={i} className="font-medium text-[var(--text)]">
                                  ⚽ {g.player}{" "}
                                  <span className="tabular-nums text-[var(--text-muted)]">
                                    {g.minute}&apos;
                                    {g.type === "penalty" ? " (P)" : ""}
                                    {g.type === "own_goal" ? " (OG)" : ""}
                                  </span>
                                </div>
                              ))}
                          </div>
                          <div className="space-y-1 text-right">
                            <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                              {awayName}
                            </div>
                            {goalEvents
                              .filter((g) => g.team === "away")
                              .map((g, i) => (
                                <div key={i} className="font-medium text-[var(--text)]">
                                  <span className="tabular-nums text-[var(--text-muted)]">
                                    {g.minute}&apos;
                                    {g.type === "penalty" ? " (P)" : ""}
                                    {g.type === "own_goal" ? " (OG)" : ""}
                                  </span>{" "}
                                  {g.player} ⚽
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* At a glance stats */}
                    <div
                      className="rounded-xl border p-4"
                      style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                    >
                      <h4 className="mb-3 font-display text-sm font-bold text-[var(--text)]">
                        {lang === "th" ? "ภาพรวมสถิติสำคัญ" : "At a Glance"}
                      </h4>
                      <div className="space-y-3">
                        {(data.stats || []).slice(0, 6).map((stat) => (
                          <SplitStatBar
                            key={stat.key}
                            label={lang === "th" ? stat.labelTh || stat.labelEn : stat.labelEn}
                            homeVal={stat.home}
                            awayVal={stat.away}
                            format={stat.format}
                            homeColor={homeColor}
                            awayColor={awayColor}
                          />
                        ))}
                        {(!data.stats || data.stats.length === 0) && (
                          <p className="text-xs text-[var(--text-muted)]">
                            {lang === "th"
                              ? "ยังไม่มีสถิติแมตช์"
                              : "Match summary stats not yet available."}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. LINEUPS TAB */}
              {activeTab === "lineups" && (
                (data.home.lineup?.length || 0) === 0 && (data.away.lineup?.length || 0) === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <UserCheck size={28} className="mb-2.5 text-[var(--text-muted)]" />
                    <p className="text-xs font-semibold text-[var(--text)]">
                      {lang === "th"
                        ? "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้"
                        : "Detailed match data not available yet"}
                    </p>
                  </div>
                ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: homeColor }}
                      />
                      <span className="font-bold text-[var(--text)]">{homeName}</span>
                      {data.home.formation && (
                        <span className="rounded-full bg-[var(--bg-secondary)] px-2 py-0.5 font-semibold text-[var(--text-secondary)]">
                          {data.home.formation}
                        </span>
                      )}
                      {data.home.manager && (
                        <span className="text-[var(--text-muted)]">
                          · {lang === "th" ? "โค้ช:" : "Mgr:"} {data.home.manager}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {data.away.manager && (
                        <span className="text-[var(--text-muted)]">
                          {lang === "th" ? "โค้ช:" : "Mgr:"} {data.away.manager} ·
                        </span>
                      )}
                      {data.away.formation && (
                        <span className="rounded-full bg-[var(--bg-secondary)] px-2 py-0.5 font-semibold text-[var(--text-secondary)]">
                          {data.away.formation}
                        </span>
                      )}
                      <span className="font-bold text-[var(--text)]">{awayName}</span>
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: awayColor }}
                      />
                    </div>
                  </div>

                  {/* Dual Formation SVG Pitch */}
                  <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border)" }}>
                    <svg
                      viewBox="0 0 100 62"
                      className="w-full"
                      style={{ backgroundColor: "#14532d" }}
                    >
                      {/* Turf stripes */}
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                        <rect
                          key={i}
                          x={i * 10}
                          y={0}
                          width={10}
                          height={62}
                          fill={i % 2 === 0 ? "rgba(255,255,255,0.03)" : "transparent"}
                        />
                      ))}
                      {/* Lines */}
                      <rect x="2" y="2" width="96" height="58" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.35" />
                      <line x1="50" y1="2" x2="50" y2="60" stroke="rgba(255,255,255,0.4)" strokeWidth="0.35" />
                      <circle cx="50" cy="31" r="7.5" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.35" />
                      <rect x="2" y="13" width="13" height="36" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.35" />
                      <rect x="85" y="13" width="13" height="36" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.35" />

                      {/* Home XI */}
                      {homePitchLineup.map((p, i) => {
                        const cy = (p.py / 100) * 58 + 2;
                        return (
                          <g key={`h-${p.name}-${i}`}>
                            <circle
                              cx={p.px}
                              cy={cy}
                              r="2.4"
                              fill={homeColor}
                              stroke="#ffffff"
                              strokeWidth="0.45"
                            />
                            <text
                              x={p.px}
                              y={cy + 0.85}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="2.1"
                              fontWeight="700"
                            >
                              {p.number ?? i + 1}
                            </text>
                            <text
                              x={p.px}
                              y={cy + 4.4}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="1.95"
                              fontWeight="600"
                            >
                              {shortSurname(p.name)}
                            </text>
                            {(p.goals ?? 0) > 0 && (
                              <circle cx={p.px + 2.1} cy={cy - 1.8} r="1.1" fill="#22c55e" stroke="#fff" strokeWidth="0.25" />
                            )}
                            {p.yellowCard && (
                              <rect x={p.px - 2.9} y={cy - 2.5} width="1.2" height="1.7" rx="0.2" fill="#facc15" />
                            )}
                            {p.subbedOutMin && (
                              <circle cx={p.px - 2.1} cy={cy + 1.9} r="0.9" fill="#ef4444" />
                            )}
                          </g>
                        );
                      })}

                      {/* Away XI */}
                      {awayPitchLineup.map((p, i) => {
                        const cy = (p.py / 100) * 58 + 2;
                        return (
                          <g key={`a-${p.name}-${i}`}>
                            <circle
                              cx={p.px}
                              cy={cy}
                              r="2.4"
                              fill={awayColor}
                              stroke="#ffffff"
                              strokeWidth="0.45"
                            />
                            <text
                              x={p.px}
                              y={cy + 0.85}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="2.1"
                              fontWeight="700"
                            >
                              {p.number ?? i + 1}
                            </text>
                            <text
                              x={p.px}
                              y={cy + 4.4}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="1.95"
                              fontWeight="600"
                            >
                              {shortSurname(p.name)}
                            </text>
                            {(p.goals ?? 0) > 0 && (
                              <circle cx={p.px + 2.1} cy={cy - 1.8} r="1.1" fill="#22c55e" stroke="#fff" strokeWidth="0.25" />
                            )}
                            {p.yellowCard && (
                              <rect x={p.px - 2.9} y={cy - 2.5} width="1.2" height="1.7" rx="0.2" fill="#facc15" />
                            )}
                            {p.subbedOutMin && (
                              <circle cx={p.px - 2.1} cy={cy + 1.9} r="0.9" fill="#ef4444" />
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Bench & Starting XI Lists */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {[
                      {
                        name: homeName,
                        xi: data.home.lineup || [],
                        bench: data.home.bench || [],
                        color: homeColor,
                      },
                      {
                        name: awayName,
                        xi: data.away.lineup || [],
                        bench: data.away.bench || [],
                        color: awayColor,
                      },
                    ].map((side) => (
                      <div
                        key={side.name}
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                      >
                        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[var(--text)]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: side.color }}
                          />
                          {side.name} — {lang === "th" ? "ตัวจริง & สำรอง" : "XI & Substitutes"}
                        </div>
                        {side.xi.length === 0 && side.bench.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            {lang === "th" ? "ยังไม่มีรายชื่อผู้เล่น" : "Lineup details unavailable."}
                          </p>
                        ) : (
                          <div className="space-y-3 text-xs">
                            <div className="grid grid-cols-1 gap-1">
                              {side.xi.map((p, idx) => (
                                <div
                                  key={`xi-${p.name}-${idx}`}
                                  className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-[var(--bg-secondary)]"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 text-right font-mono text-[11px] text-[var(--text-muted)]">
                                      {p.number ?? "—"}
                                    </span>
                                    <span className="font-medium text-[var(--text)]">{p.name}</span>
                                    <span className="text-[10px] uppercase text-[var(--text-muted)]">
                                      {p.position}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px]">
                                    {(p.goals ?? 0) > 0 && <span>⚽{p.goals}</span>}
                                    {p.yellowCard && <span>🟨</span>}
                                    {p.redCard && <span>🟥</span>}
                                    {p.subbedOutMin && (
                                      <span className="text-[var(--danger-text)]">↓{p.subbedOutMin}&apos;</span>
                                    )}
                                    {typeof p.rating === "number" && (
                                      <span
                                        className="rounded px-1.5 py-0.5 font-semibold tabular-nums"
                                        style={{
                                          backgroundColor: "var(--surface)",
                                          border: "1px solid var(--border)",
                                        }}
                                      >
                                        {formatDecimal(p.rating)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>

                            {side.bench.length > 0 && (
                              <div className="border-t pt-2" style={{ borderColor: "var(--border)" }}>
                                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                                  {lang === "th" ? "ตัวสำรอง" : "Bench"}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {side.bench.map((b, idx) => (
                                    <span
                                      key={`b-${b.name}-${idx}`}
                                      className="rounded-full border px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
                                      style={{
                                        backgroundColor: "var(--surface)",
                                        borderColor: "var(--border)",
                                      }}
                                    >
                                      {b.number ? `#${b.number} ` : ""}
                                      {b.name}
                                      {b.subbedInMin ? ` ↑${b.subbedInMin}'` : ""}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                )
              )}

              {/* 3. PASSING MAP & TACTICAL TAB */}
              {activeTab === "passing" && (() => {
                const hasPassNetwork = Boolean(
                  tactical?.passNetwork &&
                    ((tactical.passNetwork.home?.nodes?.length || 0) > 0 ||
                      (tactical.passNetwork.away?.nodes?.length || 0) > 0)
                );
                const possStat = (data.stats || []).find((s) =>
                  s.key.toLowerCase().includes("poss")
                );
                const tiltStat = (data.stats || []).find(
                  (s) =>
                    s.key.toLowerCase().includes("tilt") ||
                    s.labelEn.toLowerCase().includes("field tilt")
                );
                const passAccStat = (data.stats || []).find((s) =>
                  s.key.toLowerCase().includes("passpct")
                );
                const tacticalBars: Array<{
                  key: string;
                  label: string;
                  homeVal: number;
                  awayVal: number;
                  format: "int" | "decimal" | "percent";
                }> = [];

                if (typeof possStat?.home === "number" && typeof possStat?.away === "number") {
                  tacticalBars.push({
                    key: "possession",
                    label: lang === "th" ? "การครองบอล" : "Possession",
                    homeVal: possStat.home,
                    awayVal: possStat.away,
                    format: "percent",
                  });
                }
                const ftH = tactical?.fieldTilt?.home ?? tiltStat?.home;
                const ftA = tactical?.fieldTilt?.away ?? tiltStat?.away;
                if (typeof ftH === "number" && typeof ftA === "number") {
                  tacticalBars.push({
                    key: "fieldTilt",
                    label: lang === "th" ? "ความกดดันแดนบน (Field Tilt)" : "Field Tilt",
                    homeVal: ftH,
                    awayVal: ftA,
                    format: "percent",
                  });
                }
                const paH = tactical?.passAcc?.home ?? passAccStat?.home;
                const paA = tactical?.passAcc?.away ?? passAccStat?.away;
                if (typeof paH === "number" && typeof paA === "number") {
                  tacticalBars.push({
                    key: "passAcc",
                    label: lang === "th" ? "ความแม่นยำการจ่ายบอล" : "Pass Accuracy",
                    homeVal: paH,
                    awayVal: paA,
                    format: "percent",
                  });
                }
                if (
                  typeof tactical?.boxTouches?.home === "number" &&
                  typeof tactical?.boxTouches?.away === "number"
                ) {
                  tacticalBars.push({
                    key: "boxTouches",
                    label: lang === "th" ? "สัมผัสบอลในกรอบเขตโทษ" : "Touches in Box",
                    homeVal: tactical.boxTouches.home,
                    awayVal: tactical.boxTouches.away,
                    format: "int",
                  });
                }
                if (
                  typeof tactical?.duelsWon?.home === "number" &&
                  typeof tactical?.duelsWon?.away === "number"
                ) {
                  tacticalBars.push({
                    key: "duelsWon",
                    label: lang === "th" ? "ชนะการดวล" : "Duels Won",
                    homeVal: tactical.duelsWon.home,
                    awayVal: tactical.duelsWon.away,
                    format: "int",
                  });
                }
                if (
                  typeof tactical?.dribbles?.home === "number" &&
                  typeof tactical?.dribbles?.away === "number"
                ) {
                  tacticalBars.push({
                    key: "dribbles",
                    label: lang === "th" ? "เลี้ยงผ่านสำเร็จ" : "Successful Dribbles",
                    homeVal: tactical.dribbles.home,
                    awayVal: tactical.dribbles.away,
                    format: "int",
                  });
                }
                if (
                  typeof tactical?.defensiveActions?.home?.ppda === "number" &&
                  typeof tactical?.defensiveActions?.away?.ppda === "number"
                ) {
                  tacticalBars.push({
                    key: "ppda",
                    label: lang === "th" ? "ความเข้มข้นเพรสซิ่ง (PPDA)" : "PPDA",
                    homeVal: tactical.defensiveActions.home.ppda,
                    awayVal: tactical.defensiveActions.away.ppda,
                    format: "decimal",
                  });
                }

                const hasTopCards =
                  topXgPlayers.length > 0 ||
                  topKeyPassPlayers.length > 0 ||
                  topDefPlayers.length > 0;
                const hasAnyTacticalContent =
                  hasPassNetwork || momentum.length > 0 || tacticalBars.length > 0;

                if (!tactical || !hasAnyTacticalContent) {
                  return (
                    <div
                      className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center"
                      style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                    >
                      <Activity size={32} className="mb-3 text-[var(--text-muted)]" />
                      <h4 className="font-display text-base font-bold text-[var(--text)]">
                        {lang === "th"
                          ? "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้"
                          : "Detailed match data not available yet"}
                      </h4>
                    </div>
                  );
                }

                return (
                  <div className="space-y-5">
                    {tactical.passNetwork?.layout === "distribution" ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-display font-bold text-[var(--text)]">
                            {t(lang, "match.passNetwork")}
                          </h3>
                          {isSafeExternalUrl(tactical.passNetwork.sourceUrl) && (
                            <a
                              className="text-xs font-semibold text-[var(--info-text)] underline underline-offset-2"
                              href={tactical.passNetwork.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t(lang, tactical.passNetwork.source === "opta" ? "match.passingOptaSource" : "match.passingUefaSource")}
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {t(lang, "match.passingDistributionHelp")}
                        </p>
                        <PassDistributionTable name={homeName} team={tactical.passNetwork.home} lang={lang} />
                        <PassDistributionTable name={awayName} team={tactical.passNetwork.away} lang={lang} />
                      </div>
                    ) : hasPassNetwork && tactical.passNetwork ? (
                      <>
                        {/* Overlay Mode Switcher — shown ONLY when pass network data exists */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span>
                              {lang === "th"
                                ? "ขนาดโหนดแปรผันตามจำนวนการจ่ายบอล · ความหนาเส้นแปรผันตามคู่ส่งสำเร็จ"
                                : "Node size ∝ pass volume · Edge thickness ∝ completed pass combinations"}
                            </span>
                            <TacticalSourcePill source={tactical.source} lang={lang} />
                          </div>
                          <div
                            className="inline-flex rounded-full border p-0.5 text-xs font-semibold"
                            style={{
                              backgroundColor: "var(--bg-secondary)",
                              borderColor: "var(--border)",
                            }}
                          >
                            {(
                              [
                                ["passNetwork", lang === "th" ? "โครงข่ายจ่ายบอล" : "Pass Network"],
                                ["defensive", lang === "th" ? "เกมรับ" : "Defensive Actions"],
                                ["territory", lang === "th" ? "พื้นที่ครองบอล" : "Territory Heatmap"],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setTacticalOverlay(mode)}
                                className="rounded-full px-3 py-1 transition-colors cursor-pointer"
                                style={
                                  tacticalOverlay === mode
                                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                                    : { color: "var(--text-muted)" }
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Dual Pass Networks */}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <PassNetworkPitch
                            teamName={homeName}
                            color={homeColor}
                            nodes={tactical.passNetwork.home.nodes}
                            edges={tactical.passNetwork.home.edges}
                            overlay={tacticalOverlay}
                            lang={lang}
                            territoryZones={tactical.territory?.home?.zones}
                            defensiveZones={tactical.defensiveActions?.home?.zones}
                            flip={false}
                          />
                          <PassNetworkPitch
                            teamName={awayName}
                            color={awayColor}
                            nodes={tactical.passNetwork.away.nodes}
                            edges={tactical.passNetwork.away.edges}
                            overlay={tacticalOverlay}
                            lang={lang}
                            territoryZones={tactical.territory?.away?.zones}
                            defensiveZones={tactical.defensiveActions?.away?.zones}
                            flip={true}
                          />
                        </div>
                      </>
                    ) : (
                      <div
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-4"
                        style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                      >
                        <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
                          <GitBranch size={16} className="shrink-0" />
                          <span>
                            {lang === "th"
                              ? "ยังไม่มีข้อมูลเครือข่ายการจ่ายบอล"
                              : "Pass network data not available yet"}
                          </span>
                        </div>
                        <TacticalSourcePill source={tactical.source} lang={lang} />
                      </div>
                    )}

                    {/* Top 3 xG / xA / Defensive Actions — shown only when player leaders exist */}
                    {hasTopCards && (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        {[
                          {
                            title: lang === "th" ? "ท็อป 3 xG" : "Top 3 xG",
                            rows: topXgPlayers.map((p) => ({
                              name: p.name,
                              team: p.team,
                              val: formatDecimal(p.xg),
                            })),
                          },
                          {
                            title: lang === "th" ? "ท็อป 3 สร้างโอกาส / xA" : "Top 3 Key Passes / xA",
                            rows: topKeyPassPlayers.map((p) => ({
                              name: p.name,
                              team: p.team,
                              val:
                                typeof p.xa === "number"
                                  ? formatDecimal(p.xa)
                                  : formatInt(p.keyPasses),
                            })),
                          },
                          {
                            title: lang === "th" ? "ท็อป 3 เกมรับ" : "Top 3 Defensive Actions",
                            rows: topDefPlayers.map((p) => ({
                              name: p.name,
                              team: p.team,
                              val: formatInt((p.tackles || 0) + (p.interceptions || 0)),
                            })),
                          },
                        ].map((card) => (
                          <div
                            key={card.title}
                            className="rounded-xl border p-3.5"
                            style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                          >
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                              {card.title}
                            </div>
                            {card.rows.length === 0 ? (
                              <div className="text-xs text-[var(--text-muted)]">—</div>
                            ) : (
                              <div className="space-y-1.5 text-xs">
                                {card.rows.map((r, i) => (
                                  <div key={i} className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-1.5 truncate font-medium text-[var(--text)]">
                                      <span
                                        className="h-2 w-2 shrink-0 rounded-full"
                                        style={{
                                          backgroundColor: r.team === "home" ? homeColor : awayColor,
                                        }}
                                      />
                                      <span className="truncate">{r.name}</span>
                                    </span>
                                    <span className="font-bold tabular-nums text-[var(--text)]">
                                      {r.val}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Match Momentum SVG Bar Chart */}
                    {momentum.length > 0 && (
                      <div
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                      >
                        <div className="mb-2 flex items-center justify-between text-xs">
                          <span className="font-display font-bold text-[var(--text)]">
                            {lang === "th" ? "โมเมนตัมเกม (0'–90'+)" : "Match Momentum (0'–90'+)"}
                          </span>
                          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: homeColor }}
                              />
                              {homeName}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: awayColor }}
                              />
                              {awayName}
                            </span>
                          </div>
                        </div>
                        <svg viewBox="0 0 950 140" className="h-32 w-full">
                          <line
                            x1="0"
                            y1="70"
                            x2="950"
                            y2="70"
                            stroke="var(--border)"
                            strokeWidth="1.5"
                          />
                          <line
                            x1="450"
                            y1="10"
                            x2="450"
                            y2="130"
                            stroke="var(--border)"
                            strokeDasharray="4 4"
                          />
                          {momentum.map((m, idx) => {
                            const x = Math.min(935, Math.max(5, (m.minute / 95) * 940));
                            const mag = Math.min(58, Math.abs(m.value) * 0.65);
                            const isHome = m.value >= 0;
                            return (
                              <rect
                                key={`${m.minute}-${idx}`}
                                x={x}
                                y={isHome ? 70 - mag : 70}
                                width={6.5}
                                height={Math.max(2, mag)}
                                rx={1.5}
                                fill={isHome ? homeColor : awayColor}
                                fillOpacity={0.88}
                              />
                            );
                          })}
                          <text x="6" y="135" fill="var(--text-muted)" fontSize="11">
                            0&apos;
                          </text>
                          <text x="442" y="135" fill="var(--text-muted)" fontSize="11">
                            HT
                          </text>
                          <text x="915" y="135" fill="var(--text-muted)" fontSize="11">
                            90&apos;+
                          </text>
                        </svg>
                      </div>
                    )}

                    {/* Real Tactical Split Bars (no placeholder 50/50 fallbacks) */}
                    {tacticalBars.length > 0 && (
                      <div
                        className="grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-2"
                        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                      >
                        {tacticalBars.map((bar) => (
                          <SplitStatBar
                            key={bar.key}
                            label={bar.label}
                            homeVal={bar.homeVal}
                            awayVal={bar.awayVal}
                            format={bar.format}
                            homeColor={homeColor}
                            awayColor={awayColor}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 4. STATS TAB */}
              {activeTab === "stats" && (
                (!data.stats || data.stats.length === 0) ? (
                  <div
                    className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <BarChart3 size={28} className="mb-2.5 text-[var(--text-muted)]" />
                    <p className="text-xs font-semibold text-[var(--text)]">
                      {lang === "th"
                        ? "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้"
                        : "Detailed match data not available yet"}
                    </p>
                  </div>
                ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(
                    [
                      ["top", lang === "th" ? "สถิติหลัก" : "Top stats", groupedStats.top],
                      ["shots", lang === "th" ? "การยิงประตู" : "Shots", groupedStats.shots],
                      ["defence", lang === "th" ? "เกมรับ" : "Defence", groupedStats.defence],
                      ["discipline", lang === "th" ? "วินัยและฟาวล์" : "Discipline", groupedStats.discipline],
                    ] as const
                  ).map(([key, heading, rows]) => (
                    <div
                      key={key}
                      className="rounded-xl border p-4"
                      style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                    >
                      <h4 className="mb-3 font-display text-sm font-bold text-[var(--text)]">
                        {heading}
                      </h4>
                      {rows.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {lang === "th" ? "ไม่มีข้อมูลในหมวดนี้" : "No stats in this category."}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {rows.map((stat) => (
                            <SplitStatBar
                              key={stat.key}
                              label={lang === "th" ? stat.labelTh || stat.labelEn : stat.labelEn}
                              homeVal={stat.home}
                              awayVal={stat.away}
                              format={stat.format}
                              homeColor={homeColor}
                              awayColor={awayColor}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                )
              )}

              {/* 5. SHOT MAP & XG FLOW TAB */}
              {activeTab === "shots" && (
                <div className="space-y-5">
                  {shots.length === 0 && xgFlow.length === 0 ? (
                    <div
                      className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center"
                      style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                    >
                      <Target size={28} className="mb-2.5 text-[var(--text-muted)]" />
                      <p className="text-xs font-semibold text-[var(--text)]">
                        {lang === "th"
                          ? "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้"
                          : "Detailed match data not available yet"}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Dual/Full SVG Shot Map */}
                      {shots.length > 0 && (
                      <div
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-bold text-[var(--text)]">
                              {lang === "th"
                                ? "แผนที่ลูกยิง (ทึบ = ประตู · โปร่ง = ไม่เข้า · ขนาด ∝ xG · จำนวนลูกยิงไม่รวม OG)"
                                : "Shot Map (Filled = Goal · Hollow = Non-goal · Size ∝ xG · shot counts exclude OG)"}
                            </span>
                            <TacticalSourcePill source={tactical?.source} lang={lang} />
                          </div>
                          <div className="flex items-center gap-4 text-[11px]">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: homeColor }}
                              />
                              {homeName} ({shotCountLabel("home")})
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: awayColor }}
                              />
                              {awayName} ({shotCountLabel("away")})
                            </span>
                          </div>
                        </div>

                        <svg
                          viewBox="0 0 105 68"
                          className="w-full rounded-lg border"
                          style={{ backgroundColor: "#143524", borderColor: "rgba(255,255,255,0.12)" }}
                        >
                          <rect x="2" y="2" width="101" height="64" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                          <line x1="52.5" y1="2" x2="52.5" y2="66" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                          <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                          <rect x="2" y="14" width="16.5" height="40" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                          <rect x="86.5" y="14" width="16.5" height="40" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                          <rect x="2" y="24" width="5.5" height="20" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />
                          <rect x="97.5" y="24" width="5.5" height="20" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.4" />

                          {shots.map((shot, idx) => {
                            // Home attacks right (x -> 2..103), Away attacks left (100-x)
                            const rawX = Math.min(100, Math.max(0, shot.x));
                            const rawY = Math.min(100, Math.max(0, shot.y));
                            const cx =
                              shot.team === "home"
                                ? 2 + (rawX / 100) * 101
                                : 103 - (rawX / 100) * 101;
                            const cy = 2 + (rawY / 100) * 64;
                            const color = shot.team === "home" ? homeColor : awayColor;
                            const isGoal = shot.outcome === "goal";
                            const r = 1.25 + Math.sqrt(Math.max(0.02, shot.xg || 0.05)) * 3.1;

                            return (
                              <g
                                key={`${shot.minute}-${shot.player}-${idx}`}
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredShot(shot)}
                                onClick={() => setHoveredShot(shot)}
                              >
                                {isGoal && (
                                  <circle
                                    cx={cx}
                                    cy={cy}
                                    r={r + 1.1}
                                    fill="none"
                                    stroke="#ffffff"
                                    strokeWidth="0.45"
                                    strokeOpacity="0.85"
                                  />
                                )}
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={r}
                                  fill={isGoal ? color : "transparent"}
                                  fillOpacity={isGoal ? 0.92 : 0}
                                  stroke={isGoal ? "#ffffff" : color}
                                  strokeWidth={isGoal ? 0.55 : 0.75}
                                />
                              </g>
                            );
                          })}
                        </svg>

                        {hoveredShot && (
                          <div
                            className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                            style={{
                              backgroundColor: "var(--surface)",
                              borderColor: "var(--border)",
                            }}
                          >
                            <span className="font-semibold text-[var(--text)]">
                              {hoveredShot.minute}&apos; · {hoveredShot.player} (
                              {hoveredShot.team === "home" ? homeName : awayName})
                            </span>
                            <span className="tabular-nums text-[var(--text-secondary)]">
                              xG: <strong>{formatDecimal(hoveredShot.xg)}</strong> ·{" "}
                              <span className="capitalize">{hoveredShot.outcome}</span>
                              {hoveredShot.bodyPart ? ` · ${hoveredShot.bodyPart}` : ""}
                            </span>
                          </div>
                        )}
                      </div>
                      )}

                      {/* Cumulative xG Flow SVG Step Chart */}
                      {xgFlow.length > 0 && (
                        <div
                          className="rounded-xl border p-4"
                          style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                        >
                          <div className="mb-2 flex items-center justify-between text-xs">
                            <span className="font-display font-bold text-[var(--text)]">
                              {lang === "th" ? "กราฟ xG สะสม (xG Flow)" : "Cumulative xG Flow"}
                            </span>
                            <span className="tabular-nums text-[var(--text-muted)]">
                              {homeName}:{" "}
                              <strong className="text-[var(--text)]">
                                {formatDecimal(xgFlow[xgFlow.length - 1]?.homeXg)}
                              </strong>{" "}
                              · {awayName}:{" "}
                              <strong className="text-[var(--text)]">
                                {formatDecimal(xgFlow[xgFlow.length - 1]?.awayXg)}
                              </strong>
                            </span>
                          </div>
                          {(() => {
                            const maxXg = Math.max(
                              1.5,
                              ...xgFlow.map((p) => Math.max(p.homeXg, p.awayXg))
                            );
                            const buildStepPath = (key: "homeXg" | "awayXg") => {
                              const pts: string[] = [];
                              let prevY = 140;
                              for (let i = 0; i < xgFlow.length; i += 1) {
                                const pt = xgFlow[i];
                                const x = 35 + (Math.min(95, pt.minute) / 95) * 585;
                                const y = 140 - (pt[key] / maxXg) * 120;
                                if (i === 0) {
                                  pts.push(`M 35 140 L ${x} 140 L ${x} ${y}`);
                                } else {
                                  pts.push(`L ${x} ${prevY} L ${x} ${y}`);
                                }
                                prevY = y;
                              }
                              pts.push(`L 620 ${prevY}`);
                              return pts.join(" ");
                            };
                            return (
                              <svg viewBox="0 0 640 165" className="h-44 w-full">
                                {[0, 0.25, 0.5, 0.75, 1].map((tRatio) => {
                                  const y = 140 - tRatio * 120;
                                  return (
                                    <g key={tRatio}>
                                      <line
                                        x1="35"
                                        y1={y}
                                        x2="620"
                                        y2={y}
                                        stroke="var(--border)"
                                        strokeDasharray="3 3"
                                      />
                                      <text
                                        x="30"
                                        y={y + 3}
                                        textAnchor="end"
                                        fill="var(--text-muted)"
                                        fontSize="10"
                                      >
                                        {formatDecimal(tRatio * maxXg)}
                                      </text>
                                    </g>
                                  );
                                })}
                                <path
                                  d={buildStepPath("homeXg")}
                                  fill="none"
                                  stroke={homeColor}
                                  strokeWidth="2.5"
                                />
                                <path
                                  d={buildStepPath("awayXg")}
                                  fill="none"
                                  stroke={awayColor}
                                  strokeWidth="2.5"
                                />
                                {[0, 15, 30, 45, 60, 75, 90].map((min) => {
                                  const x = 35 + (min / 95) * 585;
                                  return (
                                    <text
                                      key={min}
                                      x={x}
                                      y="157"
                                      textAnchor="middle"
                                      fill="var(--text-muted)"
                                      fontSize="10"
                                    >
                                      {min}&apos;
                                    </text>
                                  );
                                })}
                              </svg>
                            );
                          })()}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* 6. PLAYERS 21-COLUMN TABLE TAB */}
              {activeTab === "players" && (
                extendedPlayers.length === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <Users size={28} className="mb-2.5 text-[var(--text-muted)]" />
                    <p className="text-xs font-semibold text-[var(--text)]">
                      {lang === "th"
                        ? "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้"
                        : "Detailed match data not available yet"}
                    </p>
                  </div>
                ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="inline-flex rounded-full border p-0.5 text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setPlayerTeamTab("home")}
                        className="rounded-full px-3.5 py-1 transition-colors cursor-pointer"
                        style={
                          playerTeamTab === "home"
                            ? { backgroundColor: homeColor, color: "#ffffff" }
                            : { color: "var(--text-secondary)" }
                        }
                      >
                        {homeName} ({homePlayers.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayerTeamTab("away")}
                        className="rounded-full px-3.5 py-1 transition-colors cursor-pointer"
                        style={
                          playerTeamTab === "away"
                            ? { backgroundColor: awayColor, color: "#ffffff" }
                            : { color: "var(--text-secondary)" }
                        }
                      >
                        {awayName} ({awayPlayers.length})
                      </button>
                    </div>
                  </div>

                  {visiblePlayers.length === 0 ? (
                    <div
                      className="rounded-xl border border-dashed p-8 text-center text-xs text-[var(--text-muted)]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      {lang === "th"
                        ? "ยังไม่มีสถิตินักเตะรายบุคคลสำหรับแมตช์นี้"
                        : "Individual player match stats are not yet available."}
                    </div>
                  ) : (
                    <div
                      className="overflow-x-auto rounded-xl border"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <table className="w-full min-w-[920px] border-collapse text-xs">
                        <thead>
                          <tr
                            className="border-b text-[11px] font-semibold text-[var(--text-muted)]"
                            style={{
                              backgroundColor: "var(--bg-secondary)",
                              borderColor: "var(--border)",
                            }}
                          >
                            {[
                              "Player",
                              "#",
                              "Pos",
                              "Min",
                              "Gls",
                              "Ast",
                              "PK",
                              "PKatt",
                              "Sh",
                              "SoT",
                              "CrdY",
                              "CrdR",
                              "Fls",
                              "Fld",
                              "Off",
                              "Crs",
                              "TklW",
                              "Int",
                              "OG",
                              "PKwon",
                              "PKcon",
                            ].map((col, idx) => (
                              <th
                                key={col}
                                className={`px-2 py-2.5 ${
                                  idx === 0
                                    ? "sticky left-0 z-10 text-left"
                                    : "text-right"
                                }`}
                                style={
                                  idx === 0
                                    ? { backgroundColor: "var(--bg-secondary)" }
                                    : undefined
                                }
                              >
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-light)] tabular-nums">
                          {visiblePlayers.map((p, idx) => (
                            <tr
                              key={`${p.name}-${idx}`}
                              className="hover:bg-[var(--bg-secondary)]/60"
                            >
                              <td
                                className="sticky left-0 z-10 whitespace-nowrap px-2.5 py-2 font-semibold text-[var(--text)]"
                                style={{ backgroundColor: "var(--surface)" }}
                              >
                                {p.name}
                              </td>
                              <td className="px-2 py-2 text-right text-[var(--text-muted)]">
                                {formatInt(p.number)}
                              </td>
                              <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                                {p.position || "—"}
                              </td>
                              <td className="px-2 py-2 text-right">{formatInt(p.minutes)}</td>
                              <td className="px-2 py-2 text-right font-semibold">
                                {formatInt(p.goals)}
                              </td>
                              <td className="px-2 py-2 text-right">{formatInt(p.assists)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.pk)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.pkAtt)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.shots)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.sot)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.yellowCards)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.redCards)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.fouls)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.fouled)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.offsides)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.crosses)}</td>
                              <td className="px-2 py-2 text-right">
                                {formatInt(p.tacklesWon ?? p.tackles)}
                              </td>
                              <td className="px-2 py-2 text-right">{formatInt(p.interceptions)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.ownGoals)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.pkWon)}</td>
                              <td className="px-2 py-2 text-right">{formatInt(p.pkCon)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                )
              )}

              {/* 7. H2H TAB */}
              {activeTab === "h2h" && (
                <div className="space-y-4">
                  {!data.h2h ? (
                    <div
                      className="rounded-xl border border-dashed p-8 text-center text-xs text-[var(--text-muted)]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      {lang === "th"
                        ? "ยังไม่มีประวัติการพบกันของคู่นี้"
                        : "Head-to-head history unavailable."}
                    </div>
                  ) : (
                    <>
                      {/* W-D-L Summary */}
                      <div
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                      >
                        <div className="mb-3 grid grid-cols-3 text-center">
                          <div>
                            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text)]">
                              {formatInt(data.h2h.homeWins)}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">{homeName}</div>
                          </div>
                          <div>
                            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-secondary)]">
                              {formatInt(data.h2h.draws)}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {lang === "th" ? "เสมอ" : "Draws"}
                            </div>
                          </div>
                          <div>
                            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text)]">
                              {formatInt(data.h2h.awayWins)}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">{awayName}</div>
                          </div>
                        </div>
                        <div className="flex h-2.5 overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                          {(() => {
                            const tot = Math.max(
                              1,
                              data.h2h.homeWins + data.h2h.draws + data.h2h.awayWins
                            );
                            return (
                              <>
                                <div
                                  style={{
                                    width: `${(data.h2h.homeWins / tot) * 100}%`,
                                    backgroundColor: homeColor,
                                  }}
                                />
                                <div
                                  style={{
                                    width: `${(data.h2h.draws / tot) * 100}%`,
                                    backgroundColor: "var(--chart-neutral)",
                                  }}
                                />
                                <div
                                  style={{
                                    width: `${(data.h2h.awayWins / tot) * 100}%`,
                                    backgroundColor: awayColor,
                                  }}
                                />
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Last 5 Meetings */}
                      <div className="space-y-2">
                        <h4 className="font-display text-sm font-bold text-[var(--text)]">
                          {lang === "th" ? "5 นัดล่าสุดที่พบกัน" : "Last 5 Meetings"}
                        </h4>
                        {(data.h2h.recent || []).slice(0, 5).map((m, idx) => {
                          const mHomeIsHome = m.homeSlug === data.home.slug;
                          const leftLabel = mHomeIsHome ? homeName : awayName;
                          const rightLabel = mHomeIsHome ? awayName : homeName;
                          return (
                            <div
                              key={`${m.date}-${idx}`}
                              className="flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs"
                              style={{
                                backgroundColor: "var(--bg)",
                                borderColor: "var(--border-light)",
                              }}
                            >
                              <span className="w-24 shrink-0 text-[11px] text-[var(--text-muted)]">
                                {formatDateShort(m.date, lang)}
                              </span>
                              <div className="flex flex-1 items-center justify-center gap-2 font-semibold text-[var(--text)]">
                                <span className="truncate text-right">{leftLabel}</span>
                                <span
                                  className="rounded-md px-2 py-0.5 font-display text-sm font-bold tabular-nums"
                                  style={{
                                    backgroundColor: "var(--surface)",
                                    border: "1px solid var(--border)",
                                  }}
                                >
                                  {formatInt(m.homeGoals)} – {formatInt(m.awayGoals)}
                                </span>
                                <span className="truncate text-left">{rightLabel}</span>
                              </div>
                              <span className="hidden w-16 text-right text-[11px] text-[var(--text-muted)] sm:inline">
                                {m.season}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          </div>
        )}

        {/* Match sources */}
        {data && (
          <div
            className="flex items-center justify-between border-t px-4 py-3 text-xs sm:px-6"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {sourceLinks.map(({ url, label }) => isSafeExternalUrl(url) && (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-text)] hover:underline"
                >
                  <span>{label}</span>
                  <ExternalLink size={13} />
                </a>
              ))}
            </div>
            {standalone ? (
              <Link
                href="/"
                className="rounded-full border px-3.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                {t(lang, "match.backHome")}
              </Link>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border px-3.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--brand-text)] cursor-pointer"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                {lang === "th" ? "ปิดหน้าต่าง" : "Close"}
              </button>
            )}
          </div>
        )}
      </div>
  );

  if (standalone) {
    return modalCard;
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={lang === "th" ? "รายละเอียดแมตช์" : "Match Details"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2.5 backdrop-blur-xs sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {modalCard}
    </div>
  );
}
