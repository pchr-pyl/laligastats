"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChartFrame } from "@/components/ChartFrame";
import { ManagerPortrait } from "@/components/ManagerPortrait";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import { fetchClubDossier } from "@/lib/data";
import type { ClubInfo, InsightsData, ManagerEra, StandingsRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface HeatmapAndHistorySectionProps {
  lang: Lang;
  insights: InsightsData;
  standings: StandingsRow[];
  clubsMap: Record<string, ClubInfo>;
}

function rankCellStyle(rank: number): React.CSSProperties {
  if (rank <= 4) {
    return { backgroundColor: "var(--success-soft)", color: "var(--success-text)" };
  }
  if (rank <= 7) {
    return { backgroundColor: "var(--info-soft)", color: "var(--info-text)" };
  }
  if (rank >= 18) {
    return { backgroundColor: "var(--danger-soft)", color: "var(--danger-text)" };
  }
  return { backgroundColor: "var(--bg-secondary)", color: "var(--text-secondary)" };
}

export function HeatmapAndHistorySection({
  lang,
  insights,
  standings,
  clubsMap,
}: HeatmapAndHistorySectionProps) {
  const [heatmapView, setHeatmapView] = useState<"club" | "matrix">("club");
  const defaultSlug = standings[0]?.slug || insights.startVsHistory?.[0]?.slug || "barcelona";
  const [selectedHeatmapClub, setSelectedHeatmapClub] = useState<string>(defaultSlug);
  const [selectedHistoryClub, setSelectedHistoryClub] = useState<string>(defaultSlug);
  const [selectedManagerClub, setSelectedManagerClub] = useState<string>(
    insights.managerTracker?.[0]?.clubSlug || defaultSlug
  );

  // Compute rank percentiles across metrics for "Club Card" Strengths / Weak spots
  const clubProfileMetrics = useMemo(() => {
    if (standings.length === 0) return [];
    const total = standings.length;
    const rankOf = (slug: string, getter: (r: StandingsRow) => number, asc = false) => {
      const sorted = [...standings].sort((a, b) =>
        asc ? getter(a) - getter(b) : getter(b) - getter(a)
      );
      const idx = sorted.findIndex((s) => s.slug === slug);
      return idx >= 0 ? idx + 1 : total;
    };

    const row = standings.find((s) => s.slug === selectedHeatmapClub) ?? standings[0];
    if (!row) return [];
    const mp = Math.max(row.mp, 1);

    const items = [
      {
        key: "pts",
        labelEn: "Points per Game",
        labelTh: "คะแนนต่อนัด (PPG)",
        value: formatDecimal(row.ppg),
        rank: rankOf(row.slug, (r) => r.ppg),
      },
      {
        key: "attack",
        labelEn: "Goals Scored / Match",
        labelTh: "ประตูได้ต่อนัด",
        value: formatDecimal(row.gf / mp),
        rank: rankOf(row.slug, (r) => r.gf / Math.max(r.mp, 1)),
      },
      {
        key: "defense",
        labelEn: "Goals Conceded / Match",
        labelTh: "ประตูเสียต่อนัด",
        value: formatDecimal(row.ga / mp),
        rank: rankOf(row.slug, (r) => r.ga / Math.max(r.mp, 1), true),
      },
      {
        key: "gd",
        labelEn: "Goal Difference",
        labelTh: "ผลต่างประตูได้-เสีย",
        value: formatSignedInt(row.gd),
        rank: rankOf(row.slug, (r) => r.gd),
      },
      {
        key: "xg",
        labelEn: "Expected Goals (xG)",
        labelTh: "ประตูที่คาดหวัง (xG)",
        value: formatDecimal(row.xg ?? null),
        rank: rankOf(row.slug, (r) => r.xg ?? r.gf),
      },
      {
        key: "xga",
        labelEn: "Expected Conceded (xGA)",
        labelTh: "ประตูเสียที่คาดหวัง (xGA)",
        value: formatDecimal(row.xga ?? null),
        rank: rankOf(row.slug, (r) => r.xga ?? r.ga, true),
      },
      {
        key: "home",
        labelEn: "Home PPG",
        labelTh: "แต้มต่อนัดเกมเหย้า",
        value: formatDecimal(row.home?.ppg ?? row.ppg),
        rank: rankOf(row.slug, (r) => r.home?.ppg ?? r.ppg),
      },
      {
        key: "away",
        labelEn: "Away PPG",
        labelTh: "แต้มต่อนัดเกมเยือน",
        value: formatDecimal(row.away?.ppg ?? row.ppg),
        rank: rankOf(row.slug, (r) => r.away?.ppg ?? r.ppg),
      },
      {
        key: "form",
        labelEn: "Last 5 Form PPG",
        labelTh: "ฟอร์ม 5 นัดล่าสุด (PPG)",
        value: formatDecimal(row.last5?.ppg ?? row.ppg),
        rank: rankOf(row.slug, (r) => r.last5?.ppg ?? r.ppg),
      },
      {
        key: "cs",
        labelEn: "Clean Sheets",
        labelTh: "คลีนชีต",
        value: formatInt(row.cleanSheets ?? 0),
        rank: rankOf(row.slug, (r) => r.cleanSheets ?? 0),
      },
    ];
    return items;
  }, [standings, selectedHeatmapClub]);

  const heatmapMws = useMemo(() => {
    const first = insights.rankHeatmap?.[0];
    if (!first || !first.ranks?.length) return [];
    const all = first.ranks.map((r) => r.mw);
    return all.slice(-14);
  }, [insights.rankHeatmap]);

  const startHistorySorted = useMemo(() => {
    return [...(insights.startVsHistory ?? [])].sort((a, b) => b.delta - a.delta);
  }, [insights.startVsHistory]);

  const maxAbsDelta = useMemo(() => {
    const vals = startHistorySorted.map((r) => Math.abs(r.delta));
    return Math.max(...vals, 5);
  }, [startHistorySorted]);

  const managerRows = useMemo(() => {
    return [...(insights.managerTracker ?? [])].sort((a, b) => b.ppg - a.ppg);
  }, [insights.managerTracker]);

  const activeManager =
    managerRows.find((m) => m.clubSlug === selectedManagerClub) ?? managerRows[0];

  // Published rolling 10-match PPG for the selected manager
  const [managerCurve, setManagerCurve] = useState<NonNullable<ManagerEra["rolling10Ppg"]>>([]);
  const curveClub = activeManager?.clubSlug;
  const curveManager = activeManager?.manager;
  useEffect(() => {
    if (!curveClub) return;
    let cancelled = false;
    setManagerCurve([]);
    fetchClubDossier(curveClub)
      .then((club) => {
        if (cancelled) return;
        const spell = club.managers?.find((m) => m.isCurrent && m.name === curveManager);
        setManagerCurve(spell?.rolling10Ppg ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [curveClub, curveManager]);

  const activeHistoryRow = startHistorySorted.find((r) => r.slug === selectedHistoryClub);

  return (
    <div className="space-y-6">
      {/* Rank Heatmap */}
      <section id="rank-heatmap" className="scroll-mt-24">
        <ChartFrame
          title={lang === "th" ? "แผนที่อันดับรายหมวดและรายสัปดาห์" : "Rank Heatmap"}
          subtitle={
            heatmapView === "club"
              ? lang === "th"
                ? "วิเคราะห์จุดแข็งและจุดอ่อนของสโมสรเทียบอันดับในลาลีกา 1–20"
                : "Strengths & weak spots ranked 1–20 across La Liga"
              : lang === "th"
                ? "เมทริกซ์อันดับของทั้ง 20 สโมสรในแต่ละสัปดาห์ (เขียว = UCL, ฟ้า = ยุโรป, แดง = ตกชั้น)"
                : "All 20 clubs matchweek-by-matchweek rank color matrix"
          }
          exportName={`laliga-rank-heatmap-${heatmapView}`}
          minHeight={300}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {heatmapView === "club" && standings.length > 0 && (
                <select
                  aria-label="Select club for rank card"
                  value={selectedHeatmapClub}
                  onChange={(e) => setSelectedHeatmapClub(e.target.value)}
                  className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  {standings.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      #{formatInt(s.rank)} {lang === "th" && s.nameTh ? s.nameTh : s.club}
                    </option>
                  ))}
                </select>
              )}
              <div
                className="inline-flex rounded-lg border p-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setHeatmapView("club")}
                  className="rounded-md px-2.5 py-1 cursor-pointer"
                  style={
                    heatmapView === "club"
                      ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {lang === "th" ? "การ์ดสโมสร" : "Club card"}
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapView("matrix")}
                  className="rounded-md px-2.5 py-1 cursor-pointer"
                  style={
                    heatmapView === "matrix"
                      ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {lang === "th" ? "ทั้ง 20 ทีม" : "All 20 clubs"}
                </button>
              </div>
            </div>
          }
        >
          {heatmapView === "club" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* Strengths */}
                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--success-text)]">
                    {lang === "th" ? "จุดแข็ง (Top 6 ในลีก)" : "Strengths (Top 6 in La Liga)"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {clubProfileMetrics
                      .filter((m) => m.rank <= 6)
                      .map((m) => (
                        <span
                          key={m.key}
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                          style={{
                            backgroundColor: "var(--success-soft)",
                            color: "var(--success-text)",
                          }}
                        >
                          <span>{lang === "th" ? m.labelTh : m.labelEn}</span>
                          <span className="tabular-nums">#{formatInt(m.rank)}</span>
                        </span>
                      ))}
                    {clubProfileMetrics.filter((m) => m.rank <= 6).length === 0 && (
                      <span className="text-xs text-[var(--text-muted)]">
                        {lang === "th" ? "ไม่มีหมวดที่ติด Top 6" : "No metrics in the league Top 6"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Weak spots */}
                <div
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--danger-text)]">
                    {lang === "th" ? "จุดอ่อน (Bottom 6 ในลีก)" : "Weak spots (Bottom 6 in La Liga)"}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {clubProfileMetrics
                      .filter((m) => m.rank >= 15)
                      .map((m) => (
                        <span
                          key={m.key}
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                          style={{
                            backgroundColor: "var(--danger-soft)",
                            color: "var(--danger-text)",
                          }}
                        >
                          <span>{lang === "th" ? m.labelTh : m.labelEn}</span>
                          <span className="tabular-nums">#{formatInt(m.rank)}</span>
                        </span>
                      ))}
                    {clubProfileMetrics.filter((m) => m.rank >= 15).length === 0 && (
                      <span className="text-xs text-[var(--text-muted)]">
                        {lang === "th" ? "ไม่มีหมวดที่อยู่ใน Bottom 6" : "No weak spots in the bottom 6"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 10 Metric Rank Tiles */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {clubProfileMetrics.map((m) => (
                  <div
                    key={m.key}
                    className="rounded-xl border p-3 transition-colors"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <div className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                      {lang === "th" ? m.labelTh : m.labelEn}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-bold tabular-nums text-[var(--text)]">
                        {m.value}
                      </span>
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
                        style={rankCellStyle(m.rank)}
                      >
                        #{formatInt(m.rank)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]">
                    <th className="sticky left-0 z-10 bg-[var(--surface)] px-2.5 py-2 text-left font-semibold">
                      {lang === "th" ? "สโมสร" : "Club"}
                    </th>
                    {heatmapMws.map((mw) => (
                      <th key={mw} className="px-1.5 py-2 text-center font-semibold tabular-nums">
                        MW{formatInt(mw)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(insights.rankHeatmap ?? []).map((row) => {
                    const rankByMw = new Map(row.ranks.map((r) => [r.mw, r.rank]));
                    const info = clubsMap[row.slug];
                    return (
                      <tr
                        key={row.slug}
                        className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                        style={{ borderColor: "var(--border-light)" }}
                      >
                        <td className="sticky left-0 z-10 bg-[var(--surface)] px-2.5 py-1.5 font-semibold text-[var(--text)] whitespace-nowrap">
                          <Link
                            href={`/${row.slug}/`}
                            className="inline-flex items-center gap-1.5 hover:text-[var(--brand-text)]"
                          >
                            {(row.logo || info?.logo) && (
                              <img
                                src={row.logo || info?.logo}
                                alt=""
                                className="h-4 w-4 object-contain"
                              />
                            )}
                            <span>{lang === "th" && row.nameTh ? row.nameTh : row.name}</span>
                          </Link>
                        </td>
                        {heatmapMws.map((mw) => {
                          const r = rankByMw.get(mw);
                          return (
                            <td key={mw} className="p-1 text-center">
                              {r != null ? (
                                <span
                                  className="inline-flex h-6 w-7 items-center justify-center rounded-md text-[11px] font-bold tabular-nums"
                                  style={rankCellStyle(r)}
                                >
                                  {formatInt(r)}
                                </span>
                              ) : (
                                <span className="text-[var(--text-disabled)]">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </ChartFrame>
      </section>

      {/* Season Start vs History */}
      <section id="start-vs-history" className="scroll-mt-24">
        <ChartFrame
          title={
            lang === "th"
              ? "ผลงานช่วงออกสตาร์ตเทียบค่าเฉลี่ยประวัติศาสตร์"
              : "Season Start vs History"
          }
          subtitle={
            lang === "th"
              ? `เปรียบเทียบคะแนนปัจจุบันกับค่าเฉลี่ยที่นัดเดียวกันตั้งแต่ฤดูกาล ${insights.coverageFrom}`
              : `Current points vs club historical average at the same matchweek since ${insights.coverageFrom}`
          }
          exportName="laliga-start-vs-history"
          minHeight={360}
          actions={
            <select
              aria-label="Select club history"
              value={selectedHistoryClub}
              onChange={(e) => setSelectedHistoryClub(e.target.value)}
              className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {startHistorySorted.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {lang === "th" && c.nameTh ? c.nameTh : c.name}
                </option>
              ))}
            </select>
          }
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Diverging Horizontal Bar SVG */}
            <div className="lg:col-span-7">
              {activeHistoryRow && (
                <div
                  className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <span className="font-bold text-[var(--text)]">
                    {lang === "th" && activeHistoryRow.nameTh
                      ? activeHistoryRow.nameTh
                      : activeHistoryRow.name}
                  </span>
                  <div className="flex flex-wrap gap-3 tabular-nums text-[var(--text-secondary)]">
                    <span>
                      {lang === "th" ? "ปัจจุบัน" : "Now"}:{" "}
                      <strong className="text-[var(--text)]">
                        {formatInt(activeHistoryRow.currentPts)}
                      </strong>
                    </span>
                    <span>
                      {lang === "th" ? "ค่าเฉลี่ย" : "Hist. Avg"}:{" "}
                      <strong className="text-[var(--text)]">
                        {formatDecimal(activeHistoryRow.historicalAvgPts)}
                      </strong>
                    </span>
                    <span
                      className="font-bold"
                      style={{
                        color:
                          activeHistoryRow.delta >= 0 ? "var(--success-text)" : "var(--danger-text)",
                      }}
                    >
                      {formatSignedDecimal(activeHistoryRow.delta)}
                    </span>
                  </div>
                </div>
              )}

              <svg
                viewBox={`0 0 560 ${Math.max(startHistorySorted.length * 24 + 32, 220)}`}
                className="h-auto w-full"
              >
                {/* Center Zero Line */}
                <line
                  x1={340}
                  x2={340}
                  y1={12}
                  y2={startHistorySorted.length * 24 + 12}
                  stroke="var(--border)"
                  strokeWidth={1.5}
                />
                {startHistorySorted.map((row, idx) => {
                  const y = 16 + idx * 24;
                  const barW = (Math.abs(row.delta) / maxAbsDelta) * 165;
                  const isPos = row.delta >= 0;
                  const isSel = row.slug === selectedHistoryClub;
                  return (
                    <g
                      key={row.slug}
                      className="cursor-pointer"
                      onClick={() => setSelectedHistoryClub(row.slug)}
                    >
                      {isSel && (
                        <rect
                          x={2}
                          y={y - 3}
                          width={556}
                          height={22}
                          rx={6}
                          fill="var(--brand-soft)"
                          opacity={0.5}
                        />
                      )}
                      <text
                        x={160}
                        y={y + 11}
                        textAnchor="end"
                        fontSize={10.5}
                        fontWeight={isSel ? 700 : 500}
                        fill="var(--text)"
                      >
                        {(lang === "th" && row.nameTh ? row.nameTh : row.name).slice(0, 20)}
                      </text>
                      <rect
                        x={isPos ? 340 : 340 - barW}
                        y={y + 1}
                        width={Math.max(barW, 2)}
                        height={14}
                        rx={3}
                        fill={isPos ? "var(--success-text)" : "var(--danger-text)"}
                        opacity={isSel ? 1 : 0.78}
                      />
                      <text
                        x={isPos ? 345 + barW : 335 - barW}
                        y={y + 11}
                        textAnchor={isPos ? "start" : "end"}
                        fontSize={10}
                        fontWeight={700}
                        fill={isPos ? "var(--success-text)" : "var(--danger-text)"}
                      >
                        {formatSignedDecimal(row.delta)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Summary Table with Best/Worst Flags */}
            <div className="lg:col-span-5 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]">
                    <th className="py-2 text-left">{lang === "th" ? "สโมสร" : "Club"}</th>
                    <th className="py-2 text-right">{lang === "th" ? "ปัจจุบัน" : "Now"}</th>
                    <th className="py-2 text-right">{lang === "th" ? "เฉลี่ย" : "Avg"}</th>
                    <th className="py-2 text-right">{lang === "th" ? "ส่วนต่าง" : "Delta"}</th>
                    <th className="py-2 text-right">{lang === "th" ? "สถิติ" : "Flag"}</th>
                  </tr>
                </thead>
                <tbody>
                  {startHistorySorted.map((row) => {
                    const isBest =
                      row.bestPts != null && row.currentPts >= row.bestPts;
                    const isWorst =
                      row.worstPts != null && row.currentPts <= row.worstPts;
                    return (
                      <tr
                        key={row.slug}
                        onClick={() => setSelectedHistoryClub(row.slug)}
                        className="cursor-pointer border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                        style={{
                          borderColor: "var(--border-light)",
                          backgroundColor:
                            row.slug === selectedHistoryClub
                              ? "var(--brand-soft)"
                              : undefined,
                        }}
                      >
                        <td className="py-1.5 font-semibold text-[var(--text)]">
                          {lang === "th" && row.nameTh ? row.nameTh : row.name}
                        </td>
                        <td className="py-1.5 text-right tabular-nums font-bold">
                          {formatInt(row.currentPts)}
                        </td>
                        <td className="py-1.5 text-right tabular-nums text-[var(--text-muted)]">
                          {formatDecimal(row.historicalAvgPts)}
                        </td>
                        <td
                          className="py-1.5 text-right tabular-nums font-bold"
                          style={{
                            color: row.delta >= 0 ? "var(--success-text)" : "var(--danger-text)",
                          }}
                        >
                          {formatSignedDecimal(row.delta)}
                        </td>
                        <td className="py-1.5 text-right">
                          {isBest ? (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: "var(--success-soft)",
                                color: "var(--success-text)",
                              }}
                            >
                              {lang === "th" ? "ดีสุด" : "BEST"}
                            </span>
                          ) : isWorst ? (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: "var(--danger-soft)",
                                color: "var(--danger-text)",
                              }}
                            >
                              {lang === "th" ? "แย่สุด" : "WORST"}
                            </span>
                          ) : (
                            <span className="text-[var(--text-disabled)]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </ChartFrame>
      </section>

      {/* Manager Tracker */}
      <section id="manager-tracker" className="scroll-mt-24">
        <ChartFrame
          title={lang === "th" ? "ติดตามผลงานผู้จัดการทีมลาลีกา" : "Manager Tracker"}
          subtitle={
            lang === "th"
              ? "กราฟ PPG สะสมและตารางผลงานกุนซือปัจจุบันทั้ง 20 สโมสร"
              : "Cumulative PPG trajectory and 6-column performance ledger for active La Liga managers"
          }
          exportName="laliga-manager-tracker"
          minHeight={340}
          actions={
            <select
              aria-label="Select manager club"
              value={selectedManagerClub}
              onChange={(e) => setSelectedManagerClub(e.target.value)}
              className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {managerRows.map((m) => (
                <option key={m.clubSlug} value={m.clubSlug}>
                  {m.manager} ({lang === "th" && m.clubNameTh ? m.clubNameTh : m.clubName})
                </option>
              ))}
            </select>
          }
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Cumulative PPG Curve */}
            <div className="lg:col-span-5 flex flex-col justify-between">
              {activeManager && (
                <div
                  className="mb-3 rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <ManagerPortrait name={activeManager.manager} lang={lang} />
                    <div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {lang === "th" && activeManager.clubNameTh
                          ? activeManager.clubNameTh
                          : activeManager.clubName}
                      </div>
                      <div className="font-display text-lg font-bold text-[var(--text)]">
                        {activeManager.manager}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-2xl font-bold tabular-nums text-[var(--brand-text)]">
                        {formatDecimal(activeManager.ppg)}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">PPG</div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>MP: {formatInt(activeManager.mp)}</span>
                    <span>Win%: {formatPercent(activeManager.winPct)}</span>
                    {activeManager.tenureDays != null && (
                      <span>
                        {lang === "th" ? "ระยะเวลา" : "Tenure"}:{" "}
                        {formatInt(activeManager.tenureDays)}
                        {lang === "th" ? " วัน" : "d"}
                      </span>
                    )}
                    <span>
                      {lang === "th" ? "เริ่มคุมทีม" : "Since"}: {activeManager.from}
                    </span>
                  </div>
                </div>
              )}

              <svg viewBox="0 0 420 210" className="h-auto w-full">
                <rect
                  x={40}
                  y={16}
                  width={362}
                  height={160}
                  fill="none"
                  stroke="var(--border)"
                />
                {[0.5, 1.0, 1.5, 2.0, 2.5].map((tick) => {
                  const y = 176 - (tick / 3.0) * 160;
                  return (
                    <g key={tick}>
                      <line
                        x1={40}
                        x2={402}
                        y1={y}
                        y2={y}
                        stroke="var(--border-light)"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={34}
                        y={y + 3}
                        textAnchor="end"
                        fontSize={9}
                        fill="var(--text-muted)"
                      >
                        {formatDecimal(tick)}
                      </text>
                    </g>
                  );
                })}
                {managerCurve.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="var(--brand)"
                      strokeWidth={2.5}
                      points={managerCurve
                        .map((pt, idx) => {
                          const x =
                            40 + (idx / Math.max(managerCurve.length - 1, 1)) * 362;
                          const y = 176 - (pt.ppg / 3.0) * 160;
                          return `${x},${y}`;
                        })
                        .join(" ")}
                    />
                    {managerCurve.length <= 40 && managerCurve.map((pt, idx) => {
                      const x =
                        40 + (idx / Math.max(managerCurve.length - 1, 1)) * 362;
                      const y = 176 - (pt.ppg / 3.0) * 160;
                      return (
                        <circle
                          key={idx}
                          cx={x}
                          cy={y}
                          r={3}
                          fill="var(--surface)"
                          stroke="var(--brand)"
                          strokeWidth={1.8}
                        />
                      );
                    })}
                  </>
                )}
                <text
                  x={220}
                  y={200}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--text-muted)"
                >
                  {lang === "th"
                    ? "ค่าเฉลี่ยคะแนน (PPG) ใน 10 นัดล่าสุดของแต่ละช่วงการคุมทีม"
                    : "Rolling 10-match PPG over matches managed"}
                </text>
              </svg>
            </div>

            {/* 6-Column Manager Table */}
            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]">
                    <th className="py-2 text-left">{lang === "th" ? "ผู้จัดการทีม" : "Manager"}</th>
                    <th className="py-2 text-left">{lang === "th" ? "สโมสร" : "Club"}</th>
                    <th className="py-2 text-right">{lang === "th" ? "แข่ง" : "MP"}</th>
                    <th className="py-2 text-right">PPG</th>
                    <th className="py-2 text-right">{lang === "th" ? "ชนะ %" : "Win %"}</th>
                    <th className="py-2 text-right">{lang === "th" ? "เริ่มงาน" : "Since"}</th>
                  </tr>
                </thead>
                <tbody>
                  {managerRows.map((m) => {
                    const isSel = m.clubSlug === selectedManagerClub;
                    return (
                      <tr
                        key={`${m.clubSlug}-${m.manager}`}
                        onClick={() => setSelectedManagerClub(m.clubSlug)}
                        className="cursor-pointer border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                        style={{
                          borderColor: "var(--border-light)",
                          backgroundColor: isSel ? "var(--brand-soft)" : undefined,
                        }}
                      >
                        <td className="py-2 font-semibold text-[var(--text)]">{m.manager}</td>
                        <td className="py-2 text-[var(--text-secondary)]">
                          <Link
                            href={`/${m.clubSlug}/managers/`}
                            className="inline-flex items-center gap-1.5 hover:text-[var(--brand-text)]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {m.clubLogo && (
                              <img
                                src={m.clubLogo}
                                alt=""
                                className="h-4 w-4 object-contain"
                              />
                            )}
                            <span>{lang === "th" && m.clubNameTh ? m.clubNameTh : m.clubName}</span>
                          </Link>
                        </td>
                        <td className="py-2 text-right tabular-nums">{formatInt(m.mp)}</td>
                        <td className="py-2 text-right tabular-nums font-bold text-[var(--brand-text)]">
                          {formatDecimal(m.ppg)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {formatPercent(m.winPct)}
                        </td>
                        <td className="py-2 text-right tabular-nums text-[var(--text-muted)]">
                          {m.from}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </ChartFrame>
      </section>
    </div>
  );
}
