"use client";

import React, { useMemo, useState } from "react";
import { ChartFrame } from "@/components/ChartFrame";
import {
  formatDecimal,
  formatInt,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import type {
  ClubCompareEntry,
  ClubDefenseMetrics,
  ClubDossierData,
  ClubSeasonRow,
} from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface ClubCompareChartsProps {
  lang: Lang;
  selectedClubs: ClubCompareEntry[];
  perMatch: boolean;
  /** Seasons in ascending order (oldest → newest). */
  seasons: string[];
  /** Lazily loaded club dossiers keyed by slug (real per-season La Liga rows). */
  dossiers: Record<string, ClubDossierData | undefined>;
}

type XgMetric = "xg" | "xga" | "xgd";

interface SeasonPoint {
  mp: number;
  rank: number | null;
  pts: number;
  ppg: number;
  gf: number | null;
  ga: number | null;
  gd: number | null;
  sot: number | null;
  sota: number | null;
  xg: number | null;
  xga: number | null;
}

interface ChartConfig {
  id: string;
  titleEn: string;
  titleTh: string;
  subtitleEn: string;
  subtitleTh: string;
  invertY?: boolean;
  isInteger?: boolean;
  isSigned?: boolean;
  getValue: (p: SeasonPoint) => number | null;
}

function shortSeason(s: string): string {
  const parts = s.split("-");
  if (parts.length === 2 && parts[0].length === 4 && parts[1].length === 4) {
    return `${parts[0].slice(2)}/${parts[1].slice(2)}`;
  }
  return s;
}

function pickDefense(
  defense: ClubDossierData["defense"] | undefined,
  season: string
): ClubDefenseMetrics | undefined {
  if (!defense) return undefined;
  if (Array.isArray(defense)) return defense.find((d) => d.season === season);
  return defense[season];
}

/** Build real per-season La Liga points for one club (null where the club was not in the top flight). */
function buildSeasonPoints(
  club: ClubCompareEntry,
  dossier: ClubDossierData | undefined,
  seasons: string[],
  latestSeason: string
): Record<string, SeasonPoint | null> {
  const out: Record<string, SeasonPoint | null> = {};
  const laligaRows = new Map<string, ClubSeasonRow>();
  for (const row of dossier?.seasons ?? []) {
    if (row.compGroup === "laliga") laligaRows.set(row.season, row);
  }

  for (const s of seasons) {
    const row = laligaRows.get(s);
    const hist = club.seasonHistory?.find((h) => h.season === s);

    if (row) {
      const mp = Math.max(row.mp, 0);
      const def = pickDefense(dossier?.defense, s);
      out[s] = {
        mp,
        rank: row.rank,
        pts: row.pts,
        ppg: row.ppg,
        gf: row.gf,
        ga: row.ga,
        gd: row.gd,
        sot: row.sotPer90 != null ? Math.round(row.sotPer90 * mp) : null,
        sota:
          def?.sotAgainstPer90 != null ? Math.round(def.sotAgainstPer90 * mp) : null,
        xg: row.xg ?? null,
        xga: row.xga ?? null,
      };
    } else if (hist) {
      // Dossier not loaded yet (or missing): only real rank/pts/ppg are known.
      const mp = hist.ppg > 0 ? Math.round(hist.pts / hist.ppg) : 0;
      out[s] = {
        mp,
        rank: hist.rank,
        pts: hist.pts,
        ppg: hist.ppg,
        gf: null,
        ga: null,
        gd: null,
        sot: null,
        sota: null,
        xg: null,
        xga: null,
      };
    } else if (s === latestSeason) {
      out[s] = {
        mp: club.mp,
        rank: club.rank,
        pts: club.pts,
        ppg: club.ppg,
        gf: club.gf,
        ga: club.ga,
        gd: club.gd,
        sot: null,
        sota: null,
        xg: club.xg ?? null,
        xga: club.xga ?? null,
      };
    } else {
      // Not in La Liga this season (Segunda / not yet promoted) → gap in the line
      out[s] = null;
    }
  }
  return out;
}

export function ClubCompareCharts({
  lang,
  selectedClubs,
  perMatch,
  seasons,
  dossiers,
}: ClubCompareChartsProps) {
  const [showLabels, setShowLabels] = useState(false);
  const [xgMode, setXgMode] = useState<XgMetric>("xg");

  const activeSeasons = useMemo(() => {
    const sorted = [...seasons].sort();
    return sorted.length > 0 ? sorted : ["2026-2027"];
  }, [seasons]);
  const latestSeason = activeSeasons[activeSeasons.length - 1];

  const pointsByClub = useMemo(() => {
    const map: Record<string, Record<string, SeasonPoint | null>> = {};
    for (const club of selectedClubs) {
      map[club.slug] = buildSeasonPoints(
        club,
        dossiers[club.slug],
        activeSeasons,
        latestSeason
      );
    }
    return map;
  }, [selectedClubs, dossiers, activeSeasons, latestSeason]);

  const chartConfigs: ChartConfig[] = useMemo(() => {
    const per = (val: number | null, mp: number) =>
      val == null ? null : perMatch ? val / Math.max(mp, 1) : val;

    return [
      {
        id: "rank",
        titleEn: "League Rank",
        titleTh: "อันดับในตาราง",
        subtitleEn: "La Liga finishing position (#1 at top · gaps = not in top flight)",
        subtitleTh: "อันดับจบฤดูกาลลาลีกา (อันดับ 1 อยู่บน · ช่องว่าง = ไม่ได้อยู่ลีกสูงสุด)",
        invertY: true,
        isInteger: true,
        getValue: (p) => p.rank,
      },
      {
        id: "pts",
        titleEn: perMatch ? "Points / Match (PPG)" : "Points",
        titleTh: perMatch ? "คะแนนต่อนัด (PPG)" : "คะแนนสะสม",
        subtitleEn: perMatch ? "Points per match by season" : "Total league points by season",
        subtitleTh: perMatch ? "แต้มเฉลี่ยต่อนัดรายฤดูกาล" : "คะแนนรวมรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (p) => (perMatch ? p.ppg : p.pts),
      },
      {
        id: "gf",
        titleEn: perMatch ? "Goals Scored / Match" : "Goals Scored (GF)",
        titleTh: perMatch ? "ประตูได้ต่อนัด" : "ประตูได้ (GF)",
        subtitleEn: "Attacking output by season",
        subtitleTh: "การทำประตูรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (p) => per(p.gf, p.mp),
      },
      {
        id: "ga",
        titleEn: perMatch ? "Goals Conceded / Match" : "Goals Conceded (GA)",
        titleTh: perMatch ? "ประตูเสียต่อนัด" : "ประตูเสีย (GA)",
        subtitleEn: "Defensive concession by season",
        subtitleTh: "การเสียประตูรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (p) => per(p.ga, p.mp),
      },
      {
        id: "sot",
        titleEn: perMatch ? "Shots on Target / Match" : "Shots on Target (SoT)",
        titleTh: perMatch ? "ยิงเข้ากรอบต่อนัด" : "ยิงเข้ากรอบ (SoT)",
        subtitleEn: "On-target shot volume by season",
        subtitleTh: "ปริมาณการยิงตรงกรอบรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (p) => per(p.sot, p.mp),
      },
      {
        id: "sota",
        titleEn: perMatch ? "SoT Against / Match" : "SoT Faced (SoTA)",
        titleTh: perMatch ? "โดนยิงเข้ากรอบต่อนัด" : "โดนยิงเข้ากรอบ (SoTA)",
        subtitleEn: "On-target shots conceded by season",
        subtitleTh: "ลูกยิงตรงกรอบที่เสียให้คู่แข่งรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (p) => per(p.sota, p.mp),
      },
      {
        id: "gd",
        titleEn: perMatch ? "Goal Difference / Match" : "Goal Difference (GD)",
        titleTh: perMatch ? "ผลต่างประตูต่อนัด" : "ผลต่างประตู (GD)",
        subtitleEn: "Net scoring margin by season",
        subtitleTh: "ส่วนต่างประตูได้-เสียรายฤดูกาล",
        isInteger: !perMatch,
        isSigned: true,
        getValue: (p) => per(p.gd, p.mp),
      },
      {
        id: "xg",
        titleEn:
          xgMode === "xg"
            ? perMatch ? "xG / Match" : "Expected Goals (xG)"
            : xgMode === "xga"
              ? perMatch ? "xGA / Match" : "Expected Conceded (xGA)"
              : perMatch ? "xGD / Match" : "Expected Goal Diff (xGD)",
        titleTh:
          xgMode === "xg"
            ? perMatch ? "xG ต่อนัด" : "ประตูคาดหวัง (xG)"
            : xgMode === "xga"
              ? perMatch ? "xGA ต่อนัด" : "ประตูเสียคาดหวัง (xGA)"
              : perMatch ? "xGD ต่อนัด" : "ผลต่าง xGD",
        subtitleEn: "Expected goals chance quality ('—' where unavailable)",
        subtitleTh: "คุณภาพโอกาสทำประตู xG (แสดง '—' หากไม่มีข้อมูล)",
        isSigned: xgMode === "xgd",
        getValue: (p) => {
          if (xgMode === "xg") return per(p.xg, p.mp);
          if (xgMode === "xga") return per(p.xga, p.mp);
          if (p.xg == null || p.xga == null) return null;
          return per(p.xg - p.xga, p.mp);
        },
      },
    ];
  }, [perMatch, xgMode]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            {lang === "th"
              ? `แนวโน้ม 8 ตัวชี้วัดหลายฤดูกาล (${shortSeason(activeSeasons[0])}–${shortSeason(latestSeason)})`
              : `8 Multi-Season Trajectories (${shortSeason(activeSeasons[0])}–${shortSeason(latestSeason)})`}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "เส้นจะขาดในฤดูกาลที่สโมสรไม่ได้อยู่ลาลีกา (ตกชั้นไปเซกุนดา)"
              : "Lines break in seasons a club was outside La Liga (Segunda spells)"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
          style={
            showLabels
              ? {
                  backgroundColor: "var(--brand-soft)",
                  borderColor: "var(--brand)",
                  color: "var(--brand-text)",
                }
              : {
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--text-secondary)",
                }
          }
        >
          <span>123</span>
          <span>{lang === "th" ? "แสดงตัวเลขบนกราฟ" : "Data Labels"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {chartConfigs.map((cfg) => {
          const allValues: number[] = [];
          const seriesData = selectedClubs.map((club) => {
            const pts = activeSeasons.map((s) => {
              const sp = pointsByClub[club.slug]?.[s];
              const val = sp ? cfg.getValue(sp) : null;
              return { season: s, val: val != null && Number.isFinite(val) ? val : null };
            });
            for (const p of pts) if (p.val != null) allValues.push(p.val);
            return { club, pts };
          });

          const hasData = allValues.length > 0;
          const rawMin = hasData ? Math.min(...allValues) : 0;
          const rawMax = hasData ? Math.max(...allValues) : 10;
          const pad = Math.max((rawMax - rawMin) * 0.12, cfg.isInteger ? 1 : 0.1);
          const minV = cfg.invertY ? 1 : rawMin - pad;
          const maxV = cfg.invertY ? 20 : rawMax + pad;
          const span = Math.max(maxV - minV, 0.01);

          const W = 520;
          const H = 230;
          const PAD = { top: 18, right: 20, bottom: 32, left: 44 };
          const pW = W - PAD.left - PAD.right;
          const pH = H - PAD.top - PAD.bottom;

          const toX = (idx: number) =>
            PAD.left + (idx / Math.max(activeSeasons.length - 1, 1)) * pW;
          const toY = (v: number) => {
            const norm = (v - minV) / span;
            return cfg.invertY ? PAD.top + norm * pH : PAD.top + pH - norm * pH;
          };

          const fmt = (v: number) => {
            if (cfg.isInteger) return cfg.isSigned ? formatSignedInt(v) : formatInt(v);
            return cfg.isSigned ? formatSignedDecimal(v) : formatDecimal(v);
          };

          const ticks = cfg.invertY
            ? [1, 5, 10, 15, 20]
            : [minV, minV + span / 3, minV + (2 * span) / 3, maxV];

          const labelStep = activeSeasons.length > 8 ? 2 : 1;

          return (
            <ChartFrame
              key={cfg.id}
              title={lang === "th" ? cfg.titleTh : cfg.titleEn}
              subtitle={lang === "th" ? cfg.subtitleTh : cfg.subtitleEn}
              exportName={`laliga-compare-${cfg.id}`}
              minHeight={240}
              fitHeight={210}
              actions={
                cfg.id === "xg" ? (
                  <div
                    className="inline-flex rounded-lg border p-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border)",
                    }}
                  >
                    {(["xg", "xga", "xgd"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setXgMode(m)}
                        className="rounded-md px-2 py-0.5 uppercase cursor-pointer"
                        style={
                          xgMode === m
                            ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                            : { color: "var(--text-muted)" }
                        }
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                ) : undefined
              }
            >
              <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
                <rect
                  x={PAD.left}
                  y={PAD.top}
                  width={pW}
                  height={pH}
                  fill="none"
                  stroke="var(--border)"
                />
                {hasData &&
                  ticks.map((tk, i) => {
                    const y = toY(tk);
                    return (
                      <g key={i}>
                        <line
                          x1={PAD.left}
                          x2={PAD.left + pW}
                          y1={y}
                          y2={y}
                          stroke="var(--border-light)"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={PAD.left - 6}
                          y={y + 3}
                          textAnchor="end"
                          fontSize={9}
                          fill="var(--text-muted)"
                        >
                          {cfg.isInteger ? formatInt(tk) : formatDecimal(tk)}
                        </text>
                      </g>
                    );
                  })}

                {activeSeasons.map((s, idx) =>
                  idx % labelStep === 0 || idx === activeSeasons.length - 1 ? (
                    <text
                      key={s}
                      x={toX(idx)}
                      y={H - 10}
                      textAnchor="middle"
                      fontSize={9.5}
                      fill="var(--text-muted)"
                    >
                      {shortSeason(s)}
                    </text>
                  ) : null
                )}

                {!hasData && (
                  <text
                    x={PAD.left + pW / 2}
                    y={PAD.top + pH / 2}
                    textAnchor="middle"
                    fontSize={11}
                    fill="var(--text-muted)"
                  >
                    {lang === "th"
                      ? "— ยังไม่มีข้อมูลสำหรับตัวชี้วัดนี้"
                      : "— No data available for this metric yet"}
                  </text>
                )}

                {seriesData.map(({ club, pts }) => {
                  const stroke = club.color || "var(--brand)";
                  // Split into contiguous segments so Segunda gaps break the line cleanly
                  const segments: Array<Array<{ x: number; y: number; val: number }>> = [];
                  let current: Array<{ x: number; y: number; val: number }> = [];
                  pts.forEach((p, idx) => {
                    if (p.val == null) {
                      if (current.length) segments.push(current);
                      current = [];
                    } else {
                      current.push({ x: toX(idx), y: toY(p.val), val: p.val });
                    }
                  });
                  if (current.length) segments.push(current);
                  if (segments.length === 0) return null;

                  return (
                    <g key={club.slug}>
                      {segments.map((seg, si) =>
                        seg.length > 1 ? (
                          <polyline
                            key={`l-${si}`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={2.4}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={seg.map((p) => `${p.x},${p.y}`).join(" ")}
                          />
                        ) : null
                      )}
                      {segments.flat().map((p, i) => (
                        <g key={i}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={3.5}
                            fill="var(--surface)"
                            stroke={stroke}
                            strokeWidth={2}
                          />
                          {showLabels && (
                            <text
                              x={p.x}
                              y={p.y - 7}
                              textAnchor="middle"
                              fontSize={8.5}
                              fontWeight={700}
                              fill={stroke}
                            >
                              {fmt(p.val)}
                            </text>
                          )}
                        </g>
                      ))}
                    </g>
                  );
                })}
              </svg>
            </ChartFrame>
          );
        })}
      </div>
    </div>
  );
}
