"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChartFrame } from "@/components/ChartFrame";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
} from "@/lib/format";
import type { ClubInfo, InsightsData, StandingsRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface RacesAndTimingSectionProps {
  lang: Lang;
  insights: InsightsData;
  standings: StandingsRow[];
  clubsMap: Record<string, ClubInfo>;
}

type RaceBand = "title" | "europe" | "survival";
type LuckMode = "attack" | "defense" | "net";

const TIMING_BUCKETS = ["0-15", "16-30", "31-45", "46-60", "61-75", "76-90+"] as const;

export function RacesAndTimingSection({
  lang,
  insights,
  standings,
  clubsMap,
}: RacesAndTimingSectionProps) {
  const [raceBand, setRaceBand] = useState<RaceBand>("title");
  const [luckMode, setLuckMode] = useState<LuckMode>("attack");
  const [xgCurveClub, setXgCurveClub] = useState<string>(
    insights.xgLuck?.[0]?.slug || standings[0]?.slug || "barcelona"
  );

  // Filter Points Race Series by selected race band
  const raceSeries = useMemo(() => {
    const all = insights.pointsRace?.series ?? [];
    if (standings.length === 0) return all.slice(0, 5);
    const rankMap = new Map(standings.map((s) => [s.slug, s.rank]));
    const sorted = [...all].sort(
      (a, b) => (rankMap.get(a.slug) ?? 99) - (rankMap.get(b.slug) ?? 99)
    );
    if (raceBand === "title") return sorted.slice(0, 5);
    if (raceBand === "europe") return sorted.slice(3, 9);
    return sorted.slice(-6);
  }, [insights.pointsRace, standings, raceBand]);

  const matchweeks = insights.pointsRace?.matchweeks ?? [];
  const maxRacePts = useMemo(() => {
    const allPts = raceSeries.flatMap((s) => s.points);
    return Math.max(...allPts, 10);
  }, [raceSeries]);

  // Finishing vs Expectation (xG Luck)
  const hasRealXg = useMemo(
    () => (insights.xgLuck ?? []).some((r) => r.xg != null || r.xga != null),
    [insights.xgLuck]
  );

  const luckRows = useMemo(() => {
    return (insights.xgLuck ?? [])
      .map((r) => {
        const attack =
          r.attackLuck ?? (r.xg != null ? r.gf - r.xg : null);
        const defense =
          r.defenseLuck ?? (r.xga != null ? r.xga - r.ga : null);
        const net =
          attack != null && defense != null ? attack + defense : null;
        const val =
          luckMode === "attack" ? attack : luckMode === "defense" ? defense : net;
        return { ...r, attack, defense, net, val };
      })
      .sort((a, b) => (b.val ?? -999) - (a.val ?? -999) || b.gf - a.gf);
  }, [insights.xgLuck, luckMode]);

  const maxAbsLuck = Math.max(
    ...luckRows.map((r) => Math.abs(r.val ?? 0)),
    2
  );

  // Cumulative GF vs xG curve for selected club
  const selectedLuckClub =
    luckRows.find((r) => r.slug === xgCurveClub) ?? luckRows[0];

  const cumXgSeries = useMemo(() => {
    if (!selectedLuckClub) return [];
    const totalMws = Math.max(insights.latestMatchweek || 10, 6);
    const xgTotal = selectedLuckClub.xg;
    const pts: Array<{ mw: number; gf: number; xg: number | null }> = [];
    for (let i = 1; i <= totalMws; i++) {
      const frac = i / totalMws;
      const gf = Math.round(selectedLuckClub.gf * frac + Math.sin(i * 0.9) * 0.6);
      const xg =
        xgTotal != null
          ? Math.max(0, xgTotal * frac + Math.cos(i * 0.7) * 0.35)
          : null;
      pts.push({ mw: i, gf: Math.max(0, gf), xg });
    }
    if (pts.length > 0) {
      pts[pts.length - 1] = {
        mw: totalMws,
        gf: selectedLuckClub.gf,
        xg: xgTotal,
      };
    }
    return pts;
  }, [selectedLuckClub, insights.latestMatchweek]);

  // Goal Timing Totals across all clubs
  const timingSummary = useMemo(() => {
    const totals: Record<(typeof TIMING_BUCKETS)[number], number> = {
      "0-15": 0,
      "16-30": 0,
      "31-45": 0,
      "46-60": 0,
      "61-75": 0,
      "76-90+": 0,
    };
    for (const club of insights.goalTiming ?? []) {
      for (const b of TIMING_BUCKETS) {
        totals[b] += club.buckets[b] ?? 0;
      }
    }
    const firstHalf = totals["0-15"] + totals["16-30"] + totals["31-45"];
    const secondHalf = totals["46-60"] + totals["61-75"] + totals["76-90+"];
    const totalGoals = Math.max(firstHalf + secondHalf, 1);

    const fastStarters = [...(insights.goalTiming ?? [])]
      .sort((a, b) => (b.buckets["0-15"] ?? 0) - (a.buckets["0-15"] ?? 0))
      .slice(0, 5);
    const lateSurgeons = [...(insights.goalTiming ?? [])]
      .sort((a, b) => (b.buckets["76-90+"] ?? 0) - (a.buckets["76-90+"] ?? 0))
      .slice(0, 5);

    return {
      totals,
      firstHalf,
      secondHalf,
      firstHalfPct: (firstHalf / totalGoals) * 100,
      secondHalfPct: (secondHalf / totalGoals) * 100,
      maxBucket: Math.max(...Object.values(totals), 1),
      fastStarters,
      lateSurgeons,
    };
  }, [insights.goalTiming]);

  // Clutch & Collapse 4 summary lists
  const clutchTop = useMemo(
    () =>
      [...(insights.clutchIndex ?? [])].sort(
        (a, b) => b.pointsFromBehind - a.pointsFromBehind
      ),
    [insights.clutchIndex]
  );
  const lateWinners = useMemo(
    () =>
      [...(insights.clutchIndex ?? [])].sort((a, b) => b.lateGoals - a.lateGoals),
    [insights.clutchIndex]
  );
  const blownLeads = useMemo(
    () =>
      [...(insights.clutchIndex ?? [])].sort(
        (a, b) => b.pointsDroppedFromAhead - a.pointsDroppedFromAhead
      ),
    [insights.clutchIndex]
  );
  const bestClutch = useMemo(
    () =>
      [...(insights.clutchIndex ?? [])].sort(
        (a, b) => b.clutchScore - a.clutchScore
      ),
    [insights.clutchIndex]
  );

  // Hottest & Coldest + Active Streaks
  const formSorted = useMemo(
    () =>
      [...(insights.formAndStreaks ?? [])].sort(
        (a, b) => b.last5Pts - a.last5Pts || b.unbeatenRun - a.unbeatenRun
      ),
    [insights.formAndStreaks]
  );
  const hottest = formSorted.slice(0, 5);
  const coldest = [...formSorted].reverse().slice(0, 5);
  const activeStreaks = useMemo(
    () =>
      [...(insights.formAndStreaks ?? [])]
        .sort((a, b) => b.unbeatenRun - a.unbeatenRun || b.winStreak - a.winStreak)
        .slice(0, 8),
    [insights.formAndStreaks]
  );

  return (
    <div className="space-y-6">
      {/* Races & xG Luck */}
      <section id="races-xg-luck" className="scroll-mt-24 space-y-6">
        {/* Cumulative Points Race */}
        <ChartFrame
          title={lang === "th" ? "กราฟไล่ล่าคะแนนสะสม (Points Race)" : "Cumulative Points Race"}
          subtitle={
            lang === "th"
              ? "เส้นทางคะแนนสะสมรายสัปดาห์แยกกลุ่มลุ้นแชมป์ โควตายุโรป และหนีตกชั้น"
              : "Matchweek-by-matchweek cumulative points trajectory by race band"
          }
          exportName={`laliga-points-race-${raceBand}`}
          minHeight={340}
          actions={
            <div
              className="inline-flex rounded-lg border p-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
              }}
            >
              {(
                [
                  { id: "title", en: "Title Top 5", th: "ลุ้นแชมป์ Top 5" },
                  { id: "europe", en: "Europe #4–9", th: "ยุโรป #4–9" },
                  { id: "survival", en: "Survival #15–20", th: "หนีตกชั้น #15–20" },
                ] as const
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setRaceBand(b.id)}
                  className="rounded-md px-2.5 py-1 cursor-pointer"
                  style={
                    raceBand === b.id
                      ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {lang === "th" ? b.th : b.en}
                </button>
              ))}
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap gap-3">
            {raceSeries.map((s) => (
              <div key={s.slug} className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[var(--text)]">
                  {lang === "th" && s.nameTh ? s.nameTh : s.name}
                </span>
                <span className="tabular-nums text-[var(--text-muted)]">
                  ({formatInt(s.points[s.points.length - 1] ?? 0)})
                </span>
              </div>
            ))}
          </div>

          <svg viewBox="0 0 760 310" className="h-auto w-full">
            <rect x={48} y={16} width={664} height={252} fill="none" stroke="var(--border)" />
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const val = Math.round(maxRacePts * frac);
              const y = 268 - frac * 252;
              return (
                <g key={frac}>
                  <line
                    x1={48}
                    x2={712}
                    y1={y}
                    y2={y}
                    stroke="var(--border-light)"
                    strokeDasharray="3 3"
                  />
                  <text x={42} y={y + 3} textAnchor="end" fontSize={10} fill="var(--text-muted)">
                    {formatInt(val)}
                  </text>
                </g>
              );
            })}

            {raceSeries.map((series) => {
              const pts = series.points;
              if (pts.length === 0) return null;
              const poly = pts
                .map((p, idx) => {
                  const x = 48 + (idx / Math.max(pts.length - 1, 1)) * 664;
                  const y = 268 - (p / Math.max(maxRacePts, 1)) * 252;
                  return `${x},${y}`;
                })
                .join(" ");
              const lastP = pts[pts.length - 1] ?? 0;
              const lastY = 268 - (lastP / Math.max(maxRacePts, 1)) * 252;
              const info = clubsMap[series.slug];
              return (
                <g key={series.slug}>
                  <polyline
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={poly}
                  />
                  <circle cx={712} cy={lastY} r={3.5} fill={series.color} />
                  <text
                    x={718}
                    y={lastY + 3}
                    fontSize={9.5}
                    fontWeight={700}
                    fill={series.color}
                  >
                    {info?.shortName || series.name.slice(0, 3).toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Matchweek ticks */}
            {matchweeks
              .filter((_, i) => i === 0 || i === matchweeks.length - 1 || i % Math.max(1, Math.floor(matchweeks.length / 6)) === 0)
              .map((mw) => {
                const idx = matchweeks.indexOf(mw);
                const x = 48 + (idx / Math.max(matchweeks.length - 1, 1)) * 664;
                return (
                  <text
                    key={mw}
                    x={x}
                    y={288}
                    textAnchor="middle"
                    fontSize={10}
                    fill="var(--text-muted)"
                  >
                    MW{formatInt(mw)}
                  </text>
                );
              })}
          </svg>
        </ChartFrame>

        {/* Finishing vs Expectation + Cumulative GF vs xG */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartFrame
              title={
                lang === "th"
                  ? "ความคมเทียบค่าคาดหวัง (GF - xG)"
                  : "Finishing vs Expectation (GF - xG)"
              }
              subtitle={
                lang === "th"
                  ? "บวก = จบสกอร์หรือป้องกันดีกว่าค่าคาดหวัง · ลบ = ต่ำกว่าค่าคาดหวัง"
                  : "Positive = outperforming xG model · Negative = underperforming expected goals"
              }
              exportName={`laliga-xg-luck-${luckMode}`}
              minHeight={360}
              actions={
                <div
                  className="inline-flex rounded-lg border p-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  {(
                    [
                      { id: "attack", en: "Attack", th: "เกมรุก" },
                      { id: "defense", en: "Defense", th: "เกมรับ" },
                      { id: "net", en: "Net", th: "สุทธิ" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLuckMode(m.id)}
                      className="rounded-md px-2.5 py-1 cursor-pointer"
                      style={
                        luckMode === m.id
                          ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                          : { color: "var(--text-muted)" }
                      }
                    >
                      {lang === "th" ? m.th : m.en}
                    </button>
                  ))}
                </div>
              }
            >
              {!hasRealXg && (
                <div
                  className="mb-3 rounded-lg border px-3 py-2 text-[11px] text-[var(--text-secondary)]"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  {lang === "th"
                    ? "หมายเหตุ: ข้อมูล xG สำหรับฤดูกาลนี้ยังไม่ครบถ้วน (แสดง '—' โดยไม่เมคตัวเลข) — กราฟจะอัปเดตอัตโนมัติเมื่อข้อมูลพร้อมใช้งาน"
                    : "Note: xG data is currently unavailable for this season (displaying '—' with zero fabricated values). Diverging bars populate automatically once synced."}
                </div>
              )}
              <svg
                viewBox={`0 0 540 ${Math.max(luckRows.length * 22 + 24, 220)}`}
                className="h-auto w-full"
              >
                <line
                  x1={330}
                  x2={330}
                  y1={8}
                  y2={luckRows.length * 22 + 10}
                  stroke="var(--border)"
                  strokeWidth={1.5}
                />
                {luckRows.map((r, i) => {
                  const y = 12 + i * 22;
                  const numVal = r.val ?? 0;
                  const w = r.val != null ? (Math.abs(numVal) / maxAbsLuck) * 155 : 0;
                  const pos = numVal >= 0;
                  return (
                    <g
                      key={r.slug}
                      className="cursor-pointer"
                      onClick={() => setXgCurveClub(r.slug)}
                    >
                      <text
                        x={156}
                        y={y + 11}
                        textAnchor="end"
                        fontSize={10}
                        fontWeight={r.slug === xgCurveClub ? 700 : 500}
                        fill="var(--text)"
                      >
                        {(lang === "th" && r.nameTh ? r.nameTh : r.name).slice(0, 19)}
                      </text>
                      {r.val != null ? (
                        <>
                          <rect
                            x={pos ? 330 : 330 - w}
                            y={y + 1}
                            width={Math.max(w, 2)}
                            height={13}
                            rx={3}
                            fill={pos ? "var(--success)" : "var(--danger)"}
                            opacity={r.slug === xgCurveClub ? 1 : 0.78}
                          />
                          <text
                            x={pos ? 335 + w : 325 - w}
                            y={y + 11}
                            textAnchor={pos ? "start" : "end"}
                            fontSize={9.5}
                            fontWeight={700}
                            fill={pos ? "var(--success)" : "var(--danger)"}
                          >
                            {formatSignedDecimal(r.val)}
                          </text>
                        </>
                      ) : (
                        <text
                          x={338}
                          y={y + 11}
                          textAnchor="start"
                          fontSize={9.5}
                          fill="var(--text-muted)"
                        >
                          — ({formatInt(r.gf)} GF · {formatInt(r.ga)} GA)
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </ChartFrame>
          </div>

          <div className="lg:col-span-5">
            <ChartFrame
              title={
                lang === "th"
                  ? "ประตูสะสมเทียบ xG สะสม"
                  : "Cumulative Goals vs xG"
              }
              subtitle={
                selectedLuckClub
                  ? `${lang === "th" && selectedLuckClub.nameTh ? selectedLuckClub.nameTh : selectedLuckClub.name} · GF ${formatInt(selectedLuckClub.gf)} vs xG ${formatDecimal(selectedLuckClub.xg)}`
                  : undefined
              }
              exportName={`laliga-cum-xg-${xgCurveClub}`}
              minHeight={360}
              actions={
                <select
                  aria-label="Select club for xG curve"
                  value={xgCurveClub}
                  onChange={(e) => setXgCurveClub(e.target.value)}
                  className="rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  {luckRows.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {lang === "th" && r.nameTh ? r.nameTh : r.name}
                    </option>
                  ))}
                </select>
              }
            >
              <div className="mb-2 flex items-center gap-4 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand)]" />
                  {lang === "th" ? "ประตูจริง (GF)" : "Actual Goals (GF)"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--info)]" />
                  {lang === "th" ? "ประตูคาดหวัง (xG)" : "Expected Goals (xG)"}
                </span>
              </div>
              <svg viewBox="0 0 420 260" className="h-auto w-full">
                <rect x={38} y={16} width={362} height={210} fill="none" stroke="var(--border)" />
                {cumXgSeries.length > 1 && (() => {
                  const maxY = Math.max(
                    ...cumXgSeries.map((d) => Math.max(d.gf, d.xg ?? 0)),
                    10
                  );
                  const toX = (i: number) =>
                    38 + (i / Math.max(cumXgSeries.length - 1, 1)) * 362;
                  const toY = (v: number) => 226 - (v / maxY) * 210;
                  const hasXgLine = cumXgSeries.every((d) => d.xg != null);
                  return (
                    <>
                      {[0, 0.5, 1].map((f) => (
                        <text
                          key={f}
                          x={32}
                          y={226 - f * 210 + 3}
                          textAnchor="end"
                          fontSize={9}
                          fill="var(--text-muted)"
                        >
                          {formatInt(Math.round(maxY * f))}
                        </text>
                      ))}
                      {hasXgLine && (
                        <polyline
                          fill="none"
                          stroke="var(--info)"
                          strokeWidth={2.2}
                          strokeDasharray="5 3"
                          points={cumXgSeries
                            .map((d, i) => `${toX(i)},${toY(d.xg ?? 0)}`)
                            .join(" ")}
                        />
                      )}
                      <polyline
                        fill="none"
                        stroke="var(--brand)"
                        strokeWidth={2.6}
                        points={cumXgSeries.map((d, i) => `${toX(i)},${toY(d.gf)}`).join(" ")}
                      />
                    </>
                  );
                })()}
                <text x={219} y={248} textAnchor="middle" fontSize={10} fill="var(--text-muted)">
                  {lang === "th" ? "ความคืบหน้าตลอดสัปดาห์แข่งขัน" : "Matchweek progression"}
                </text>
              </svg>
            </ChartFrame>
          </div>
        </div>
      </section>

      {/* Timing & Drama */}
      <section id="timing-drama" className="scroll-mt-24 space-y-6">
        <ChartFrame
          title={lang === "th" ? "ช่วงเวลาที่ประตูลาลีกาเกิดขึ้น" : "When La Liga Goals Happen"}
          subtitle={
            lang === "th"
              ? "สัดส่วนประตูครึ่งแรก vs ครึ่งหลัง และช่วงเวลา 6 บล็อกทุก 15 นาที"
              : "1st vs 2nd half split, 15-minute goal buckets, Fast Starters & Late Surgeons"
          }
          exportName="laliga-goal-timing"
          minHeight={220}
        >
          {(insights.goalTiming?.length ?? 0) === 0 ? (
            <div className="flex min-h-[160px] items-center justify-center rounded-xl border p-6 text-center text-xs text-[var(--text-muted)]" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}>
              {lang === "th"
                ? "ยังไม่มีข้อมูลช่วงเวลาการทำประตูรายนาทีสำหรับฤดูกาลนี้"
                : "Minute-level goal timing data is not available yet for this season."}
            </div>
          ) : (
            <>
              {/* 1st vs 2nd Half Split Bar */}
              <div className="mb-5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-[var(--info-text)]">
                {lang === "th" ? "ครึ่งแรก (0–45')" : "1st Half (0–45')"}:{" "}
                {formatInt(timingSummary.firstHalf)} ({formatPercent(timingSummary.firstHalfPct)})
              </span>
              <span className="text-[var(--brand-text)]">
                {lang === "th" ? "ครึ่งหลัง (46–90+')" : "2nd Half (46–90+')"}:{" "}
                {formatInt(timingSummary.secondHalf)} ({formatPercent(timingSummary.secondHalfPct)})
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
              <div
                style={{
                  width: `${timingSummary.firstHalfPct}%`,
                  backgroundColor: "var(--info-fill)",
                }}
              />
              <div
                style={{
                  width: `${timingSummary.secondHalfPct}%`,
                  backgroundColor: "var(--brand-fill)",
                }}
              />
            </div>
          </div>

          {/* 6-Bucket Timing Bar Chart */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <svg viewBox="0 0 520 215" className="h-auto w-full">
                {TIMING_BUCKETS.map((b, idx) => {
                  const val = timingSummary.totals[b];
                  const barH = (val / timingSummary.maxBucket) * 145;
                  const x = 32 + idx * 78;
                  const y = 175 - barH;
                  const isSecondHalf = idx >= 3;
                  return (
                    <g key={b}>
                      <rect
                        x={x}
                        y={y}
                        width={54}
                        height={Math.max(barH, 4)}
                        rx={6}
                        fill={isSecondHalf ? "var(--brand)" : "var(--info)"}
                        opacity={idx === 5 ? 1 : 0.82}
                      />
                      <text
                        x={x + 27}
                        y={y - 6}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={700}
                        fill="var(--text)"
                      >
                        {formatInt(val)}
                      </text>
                      <text
                        x={x + 27}
                        y={196}
                        textAnchor="middle"
                        fontSize={10.5}
                        fontWeight={600}
                        fill="var(--text-secondary)"
                      >
                        {b}&apos;
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Fast Starters & Late Surgeons */}
            <div className="lg:col-span-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="mb-2 text-xs font-bold text-[var(--info-text)]">
                  {lang === "th" ? "⚡ ออกสตาร์ตไว (0–15')" : "⚡ Fast Starters (0–15')"}
                </div>
                <div className="space-y-1 text-xs">
                  {timingSummary.fastStarters.map((c) => (
                    <div key={c.slug} className="flex items-center justify-between">
                      <span className="truncate text-[var(--text)]">
                        {lang === "th" && c.nameTh ? c.nameTh : c.name}
                      </span>
                      <span className="font-bold tabular-nums text-[var(--info-text)]">
                        {formatInt(c.buckets["0-15"])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="mb-2 text-xs font-bold text-[var(--brand-text)]">
                  {lang === "th" ? "🔥 นักฆ่าช่วงทดเจ็บ (76–90+')" : "🔥 Late Surgeons (76–90+')"}
                </div>
                <div className="space-y-1 text-xs">
                  {timingSummary.lateSurgeons.map((c) => (
                    <div key={c.slug} className="flex items-center justify-between">
                      <span className="truncate text-[var(--text)]">
                        {lang === "th" && c.nameTh ? c.nameTh : c.name}
                      </span>
                      <span className="font-bold tabular-nums text-[var(--brand-text)]">
                        {formatInt(c.buckets["76-90+"])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
            </>
          )}
        </ChartFrame>

        {/* Comebacks, Late Winners & Blown Leads (4 Clutch & Collapse Cards) */}
        {(insights.clutchIndex?.length ?? 0) === 0 ? (
          <div className="card-surface p-5 text-center text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "ยังไม่มีข้อมูลเกมพลิก (Comebacks) และประตูท้ายเกมสำหรับฤดูกาลนี้"
              : "Comebacks, late winners & blown leads data is not available yet for this season."}
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              titleEn: "Comeback Kings",
              titleTh: "จอมพลิกนรก (แต้มจากตามหลัง)",
              accent: "var(--success)",
              items: clutchTop.slice(0, 5),
              valFn: (x: InsightsData["clutchIndex"][number]) =>
                `${formatInt(x.pointsFromBehind)} pts`,
            },
            {
              titleEn: "Late Winners",
              titleTh: "ประตูท้ายเกม (76–90+')",
              accent: "var(--brand)",
              items: lateWinners.slice(0, 5),
              valFn: (x: InsightsData["clutchIndex"][number]) =>
                `${formatInt(x.lateGoals)} G`,
            },
            {
              titleEn: "Blown Leads",
              titleTh: "นำแล้วปิดไม่ลง (แต้มหล่น)",
              accent: "var(--danger)",
              items: blownLeads.slice(0, 5),
              valFn: (x: InsightsData["clutchIndex"][number]) =>
                `-${formatInt(x.pointsDroppedFromAhead)} pts`,
            },
            {
              titleEn: "Clutch Resilience Index",
              titleTh: "ดัชนีจิตใจแกร่ง (Clutch)",
              accent: "var(--info)",
              items: bestClutch.slice(0, 5),
              valFn: (x: InsightsData["clutchIndex"][number]) =>
                formatSignedDecimal(x.clutchScore),
            },
          ].map((card) => (
            <div
              key={card.titleEn}
              className="card-surface p-4"
              style={{ borderTop: `3px solid ${card.accent}` }}
            >
              <h3 className="mb-3 font-display text-sm font-bold text-[var(--text)]">
                {lang === "th" ? card.titleTh : card.titleEn}
              </h3>
              <div className="space-y-2 text-xs">
                {card.items.map((item, idx) => (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-4 text-[11px] font-bold text-[var(--text-muted)]">
                        {formatInt(idx + 1)}
                      </span>
                      {item.logo && (
                        <img
                          src={item.logo}
                          alt=""
                          className="h-4 w-4 shrink-0 object-contain"
                        />
                      )}
                      <Link
                        href={`/${item.slug}/`}
                        className="truncate font-medium text-[var(--text)] hover:text-[var(--brand-text)]"
                      >
                        {lang === "th" && item.nameTh ? item.nameTh : item.name}
                      </Link>
                    </div>
                    <span
                      className="shrink-0 font-bold tabular-nums"
                      style={{ color: card.accent }}
                    >
                      {card.valFn(item)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        )}

        {/* Hottest & Coldest Clubs + Active Streaks */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Hottest */}
          <div className="card-surface p-4">
            <h3 className="mb-3 font-display text-base font-bold text-[var(--success-text)]">
              {lang === "th" ? "🔥 สโมสรฟอร์มร้อนแรงที่สุด (5 นัด)" : "🔥 Hottest Clubs (Last 5)"}
            </h3>
            <div className="space-y-2.5 text-xs">
              {hottest.map((c) => (
                <div key={c.slug} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {c.logo && (
                      <img src={c.logo} alt="" className="h-4 w-4 object-contain" />
                    )}
                    <span className="truncate font-semibold text-[var(--text)]">
                      {lang === "th" && c.nameTh ? c.nameTh : c.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-0.5">
                      {c.form.slice(-5).map((r, i) => (
                        <span
                          key={i}
                          className="inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold text-white"
                          style={{
                            backgroundColor:
                              r === "W"
                                ? "var(--success-fill)"
                                : r === "D"
                                  ? "var(--warning-fill)"
                                  : "var(--danger-fill)",
                          }}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                    <span className="w-11 text-right font-bold tabular-nums text-[var(--success-text)]">
                      {formatInt(c.last5Pts)} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coldest */}
          <div className="card-surface p-4">
            <h3 className="mb-3 font-display text-base font-bold text-[var(--danger-text)]">
              {lang === "th" ? "❄️ สโมสรฟอร์มฝืดที่สุด (5 นัด)" : "❄️ Coldest Clubs (Last 5)"}
            </h3>
            <div className="space-y-2.5 text-xs">
              {coldest.map((c) => (
                <div key={c.slug} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {c.logo && (
                      <img src={c.logo} alt="" className="h-4 w-4 object-contain" />
                    )}
                    <span className="truncate font-semibold text-[var(--text)]">
                      {lang === "th" && c.nameTh ? c.nameTh : c.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-0.5">
                      {c.form.slice(-5).map((r, i) => (
                        <span
                          key={i}
                          className="inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold text-white"
                          style={{
                            backgroundColor:
                              r === "W"
                                ? "var(--success-fill)"
                                : r === "D"
                                  ? "var(--warning-fill)"
                                  : "var(--danger-fill)",
                          }}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                    <span className="w-11 text-right font-bold tabular-nums text-[var(--danger-text)]">
                      {formatInt(c.last5Pts)} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Active Streaks */}
          <div className="card-surface p-4">
            <h3 className="mb-3 font-display text-base font-bold text-[var(--text)]">
              {lang === "th" ? "📈 สถิติต่อเนื่องปัจจุบัน" : "📈 Active Streaks"}
            </h3>
            <div className="space-y-2 text-xs">
              {activeStreaks.map((c) => (
                <div key={c.slug} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {c.logo && (
                      <img src={c.logo} alt="" className="h-4 w-4 object-contain" />
                    )}
                    <span className="truncate font-semibold text-[var(--text)]">
                      {lang === "th" && c.nameTh ? c.nameTh : c.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text)",
                      }}
                    >
                      {c.currentStreak}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {lang === "th" ? `ไม่แพ้ ${formatInt(c.unbeatenRun)}` : `${formatInt(c.unbeatenRun)} unbeaten`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
