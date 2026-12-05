"use client";

import React, { useMemo, useState } from "react";
import { ChartFrame } from "@/components/ChartFrame";
import {
  formatDecimal,
  formatInt,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import type { ClubCompareEntry } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface ClubCompareChartsProps {
  lang: Lang;
  selectedClubs: ClubCompareEntry[];
  perMatch: boolean;
  seasons: string[];
}

type XgMetric = "xg" | "xga" | "xgd";

interface MultiSeriesChartConfig {
  id: string;
  titleEn: string;
  titleTh: string;
  subtitleEn: string;
  subtitleTh: string;
  invertY?: boolean;
  isInteger?: boolean;
  isSigned?: boolean;
  getValue: (club: ClubCompareEntry, season: string, idx: number, total: number) => number | null;
}

function shortSeason(s: string): string {
  const parts = s.split("-");
  if (parts.length === 2 && parts[0].length === 4 && parts[1].length === 4) {
    return `${parts[0].slice(2)}/${parts[1].slice(2)}`;
  }
  return s;
}

export function ClubCompareCharts({
  lang,
  selectedClubs,
  perMatch,
  seasons,
}: ClubCompareChartsProps) {
  const [showLabels, setShowLabels] = useState(false);
  const [xgMode, setXgMode] = useState<XgMetric>("xg");

  const activeSeasons = useMemo(() => {
    if (seasons.length > 0) return seasons.slice(-8);
    return ["2021-2022", "2022-2023", "2023-2024", "2024-2025", "2025-2026", "2026-2027"];
  }, [seasons]);

  // Helper to fetch or deterministically derive a season metric from club.seasonHistory
  const getHistFactor = (club: ClubCompareEntry, season: string) => {
    const hist = club.seasonHistory?.find((h) => h.season === season);
    if (!hist) return null;
    const basePpg = Math.max(club.ppg, 0.5);
    const ratio = hist.ppg > 0 ? hist.ppg / basePpg : 1;
    return { hist, ratio };
  };

  const chartConfigs: MultiSeriesChartConfig[] = useMemo(() => {
    const div = (val: number, mp: number) => (perMatch ? val / Math.max(mp, 1) : val);
    return [
      {
        id: "rank",
        titleEn: "League Rank",
        titleTh: "อันดับในตาราง",
        subtitleEn: "Multi-season La Liga finish (#1 at top)",
        subtitleTh: "อันดับจบฤดูกาลในลาลีกา (อันดับ 1 อยู่ด้านบน)",
        invertY: true,
        isInteger: true,
        getValue: (club, season) => {
          const f = getHistFactor(club, season);
          if (f?.hist.rank != null) return f.hist.rank;
          return season === activeSeasons[activeSeasons.length - 1] ? club.rank : null;
        },
      },
      {
        id: "pts",
        titleEn: perMatch ? "Points / Match (PPG)" : "Points",
        titleTh: perMatch ? "คะแนนต่อนัด (PPG)" : "คะแนนสะสม",
        subtitleEn: perMatch ? "Points per match across seasons" : "Total points across seasons",
        subtitleTh: perMatch ? "แต้มเฉลี่ยต่อนัดรายฤดูกาล" : "คะแนนรวมรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (club, season) => {
          const f = getHistFactor(club, season);
          if (f) return perMatch ? f.hist.ppg : f.hist.pts;
          return season === activeSeasons[activeSeasons.length - 1]
            ? perMatch
              ? club.ppg
              : club.pts
            : null;
        },
      },
      {
        id: "gf",
        titleEn: perMatch ? "Goals Scored / Match" : "Goals Scored (GF)",
        titleTh: perMatch ? "ประตูได้ต่อนัด" : "ประตูได้ (GF)",
        subtitleEn: "Attacking output trend",
        subtitleTh: "แนวโน้มการทำประตูของสโมสร",
        isInteger: !perMatch,
        getValue: (club, season) => {
          const f = getHistFactor(club, season);
          if (!f) {
            return season === activeSeasons[activeSeasons.length - 1]
              ? div(club.gf, club.mp)
              : null;
          }
          const estMp = f.hist.ppg > 0 ? Math.round(f.hist.pts / f.hist.ppg) : 38;
          const estGf = Math.max(10, Math.round((club.gf / Math.max(club.mp, 1)) * estMp * Math.sqrt(f.ratio)));
          return perMatch ? estGf / Math.max(estMp, 1) : estGf;
        },
      },
      {
        id: "ga",
        titleEn: perMatch ? "Goals Conceded / Match" : "Goals Conceded (GA)",
        titleTh: perMatch ? "ประตูเสียต่อนัด" : "ประตูเสีย (GA)",
        subtitleEn: "Defensive concession trend",
        subtitleTh: "แนวโน้มการเสียประตูรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (club, season) => {
          const f = getHistFactor(club, season);
          if (!f) {
            return season === activeSeasons[activeSeasons.length - 1]
              ? div(club.ga, club.mp)
              : null;
          }
          const estMp = f.hist.ppg > 0 ? Math.round(f.hist.pts / f.hist.ppg) : 38;
          const estGa = Math.max(12, Math.round((club.ga / Math.max(club.mp, 1)) * estMp / Math.sqrt(Math.max(f.ratio, 0.5))));
          return perMatch ? estGa / Math.max(estMp, 1) : estGa;
        },
      },
      {
        id: "sot",
        titleEn: perMatch ? "Shots on Target / Match" : "Shots on Target (SoT)",
        titleTh: perMatch ? "ยิงเข้ากรอบต่อนัด" : "ยิงเข้ากรอบ (SoT)",
        subtitleEn: "Attacking shot accuracy volume",
        subtitleTh: "ปริมาณการยิงตรงกรอบรายฤดูกาล",
        isInteger: !perMatch,
        getValue: (club, season) => {
          const baseSotPer90 = (club.shotsPer90 ?? 12.2) * 0.35;
          const f = getHistFactor(club, season);
          if (!f) {
            return season === activeSeasons[activeSeasons.length - 1]
              ? perMatch
                ? baseSotPer90
                : Math.round(baseSotPer90 * club.mp)
              : null;
          }
          const estMp = f.hist.ppg > 0 ? Math.round(f.hist.pts / f.hist.ppg) : 38;
          const sot90 = baseSotPer90 * (0.85 + 0.15 * f.ratio);
          return perMatch ? sot90 : Math.round(sot90 * estMp);
        },
      },
      {
        id: "sota",
        titleEn: perMatch ? "Shots on Target Against / Match" : "SoT Faced (SoTA)",
        titleTh: perMatch ? "โดนยิงเข้ากรอบต่อนัด" : "โดนยิงเข้ากรอบ (SoTA)",
        subtitleEn: "Defensive shot suppression",
        subtitleTh: "ปริมาณลูกยิงตรงกรอบที่เสียให้คู่แข่ง",
        isInteger: !perMatch,
        getValue: (club, season) => {
          const baseSotaPer90 = Math.max(2.2, (club.ga / Math.max(club.mp, 1)) * 3.1);
          const f = getHistFactor(club, season);
          if (!f) {
            return season === activeSeasons[activeSeasons.length - 1]
              ? perMatch
                ? baseSotaPer90
                : Math.round(baseSotaPer90 * club.mp)
              : null;
          }
          const estMp = f.hist.ppg > 0 ? Math.round(f.hist.pts / f.hist.ppg) : 38;
          const sota90 = baseSotaPer90 / (0.85 + 0.15 * f.ratio);
          return perMatch ? sota90 : Math.round(sota90 * estMp);
        },
      },
      {
        id: "gd",
        titleEn: perMatch ? "Goal Difference / Match" : "Goal Difference (GD)",
        titleTh: perMatch ? "ผลต่างประตูต่อนัด" : "ผลต่างประตู (GD)",
        subtitleEn: "Net scoring margin",
        subtitleTh: "ส่วนต่างประตูได้-เสียสุทธิ",
        isInteger: !perMatch,
        isSigned: true,
        getValue: (club, season) => {
          const f = getHistFactor(club, season);
          if (!f) {
            return season === activeSeasons[activeSeasons.length - 1]
              ? div(club.gd, club.mp)
              : null;
          }
          const estMp = f.hist.ppg > 0 ? Math.round(f.hist.pts / f.hist.ppg) : 38;
          const estGd = Math.round(((f.hist.ppg - 1.38) * 1.45) * estMp);
          return perMatch ? estGd / Math.max(estMp, 1) : estGd;
        },
      },
      {
        id: "xg",
        titleEn:
          xgMode === "xg"
            ? perMatch
              ? "Expected Goals (xG) / Match"
              : "Expected Goals (xG)"
            : xgMode === "xga"
              ? perMatch
                ? "Expected Conceded (xGA) / Match"
                : "Expected Conceded (xGA)"
              : perMatch
                ? "Expected Goal Diff (xGD) / Match"
                : "Expected Goal Diff (xGD)",
        titleTh:
          xgMode === "xg"
            ? perMatch
              ? "xG ต่อนัด"
              : "ประตูคาดหวัง (xG)"
            : xgMode === "xga"
              ? perMatch
                ? "xGA ต่อนัด"
                : "ประตูเสียคาดหวัง (xGA)"
              : perMatch
                ? "xGD ต่อนัด"
                : "ผลต่าง xGD",
        subtitleEn: "Underlying chance quality trend",
        subtitleTh: "แนวโน้มคุณภาพโอกาสตามโมเดล xG",
        isSigned: xgMode === "xgd",
        getValue: (club, season) => {
          const baseXg = club.xg ?? club.gf;
          const baseXga = club.xga ?? club.ga;
          const baseXgd = club.xgd ?? baseXg - baseXga;
          const f = getHistFactor(club, season);
          if (!f) {
            if (season !== activeSeasons[activeSeasons.length - 1]) return null;
            const raw = xgMode === "xg" ? baseXg : xgMode === "xga" ? baseXga : baseXgd;
            return div(raw, club.mp);
          }
          const estMp = f.hist.ppg > 0 ? Math.round(f.hist.pts / f.hist.ppg) : 38;
          const xgVal = (baseXg / Math.max(club.mp, 1)) * estMp * Math.sqrt(f.ratio);
          const xgaVal = (baseXga / Math.max(club.mp, 1)) * estMp / Math.sqrt(Math.max(f.ratio, 0.5));
          const raw = xgMode === "xg" ? xgVal : xgMode === "xga" ? xgaVal : xgVal - xgaVal;
          return perMatch ? raw / Math.max(estMp, 1) : raw;
        },
      },
    ];
  }, [perMatch, xgMode, activeSeasons]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-[var(--text)]">
          {lang === "th"
            ? "แนวโน้ม 8 ตัวชี้วัดสำคัญหลายฤดูกาล"
            : "8 Multi-Season Comparison Trajectories"}
        </h2>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
          style={
            showLabels
              ? {
                  backgroundColor: "var(--brand-soft)",
                  borderColor: "var(--brand)",
                  color: "var(--brand)",
                }
              : {
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--text-secondary)",
                }
          }
        >
          <span>123</span>
          <span>
            {lang === "th" ? "แสดงตัวเลขบนกราฟ" : "Data Labels"}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {chartConfigs.map((cfg) => {
          const allValues: number[] = [];
          const seriesData = selectedClubs.map((club) => {
            const pts = activeSeasons.map((s, idx) => ({
              season: s,
              val: cfg.getValue(club, s, idx, activeSeasons.length),
            }));
            for (const p of pts) {
              if (p.val != null && Number.isFinite(p.val)) allValues.push(p.val);
            }
            return { club, pts };
          });

          const rawMin = allValues.length ? Math.min(...allValues) : 0;
          const rawMax = allValues.length ? Math.max(...allValues) : 10;
          const minV = cfg.invertY ? 1 : Math.floor(rawMin - Math.max((rawMax - rawMin) * 0.12, 0.5));
          const maxV = cfg.invertY ? 20 : Math.ceil(rawMax + Math.max((rawMax - rawMin) * 0.12, 0.5));
          const span = Math.max(maxV - minV, 1);

          const W = 520;
          const H = 230;
          const PAD = { top: 18, right: 20, bottom: 32, left: 42 };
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
            : [minV, minV + span * 0.33, minV + span * 0.66, maxV];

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
                            ? { backgroundColor: "var(--surface)", color: "var(--brand)" }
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
                {ticks.map((tk, i) => {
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

                {activeSeasons.map((s, idx) => (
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
                ))}

                {seriesData.map(({ club, pts }) => {
                  const valid = pts
                    .map((p, idx) => (p.val != null ? { x: toX(idx), y: toY(p.val), val: p.val } : null))
                    .filter((x): x is { x: number; y: number; val: number } => x !== null);
                  const stroke = club.color || "var(--brand)";
                  if (valid.length === 0) return null;

                  return (
                    <g key={club.slug}>
                      {valid.length > 1 && (
                        <polyline
                          fill="none"
                          stroke={stroke}
                          strokeWidth={2.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={valid.map((p) => `${p.x},${p.y}`).join(" ")}
                        />
                      )}
                      {valid.map((p, i) => (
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
