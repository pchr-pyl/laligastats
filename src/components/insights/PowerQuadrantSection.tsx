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
import type {
  ClubCompareEntry,
  ClubInfo,
  InsightsData,
  StandingsRow,
} from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface PowerQuadrantSectionProps {
  lang: Lang;
  insights: InsightsData;
  standings: StandingsRow[];
  clubsMap: Record<string, ClubInfo>;
  compareClubs: ClubCompareEntry[];
}

type QuadrantMode = "expected" | "actual";
type ScatterTab =
  | "creation"
  | "quality_pts"
  | "home_away"
  | "shots_acc"
  | "conceded_cs";

interface ScatterPoint {
  slug: string;
  name: string;
  shortName: string;
  logo?: string;
  color: string;
  x: number;
  y: number;
  xDisplay: string;
  yDisplay: string;
  extra: string;
}

const SCATTER_TABS: Array<{
  id: ScatterTab;
  labelEn: string;
  labelTh: string;
  xLabelEn: string;
  xLabelTh: string;
  yLabelEn: string;
  yLabelTh: string;
  invertY?: boolean;
}> = [
  {
    id: "creation",
    labelEn: "Chance creation & finishing",
    labelTh: "การสร้างโอกาสและจบสกอร์",
    xLabelEn: "xG / Match",
    xLabelTh: "xG ต่อนัด",
    yLabelEn: "Goals / Match",
    yLabelTh: "ประตูได้ต่อนัด",
  },
  {
    id: "quality_pts",
    labelEn: "Chance quality & points",
    labelTh: "คุณภาพโอกาสและคะแนน",
    xLabelEn: "xGD / Match",
    xLabelTh: "xGD ต่อนัด",
    yLabelEn: "Points / Match",
    yLabelTh: "คะแนนต่อนัด",
  },
  {
    id: "home_away",
    labelEn: "Home & away",
    labelTh: "เกมเหย้า vs เกมเยือน",
    xLabelEn: "Home PPG",
    xLabelTh: "แต้ม/นัด (เหย้า)",
    yLabelEn: "Away PPG",
    yLabelTh: "แต้ม/นัด (เยือน)",
  },
  {
    id: "shots_acc",
    labelEn: "Shots & accuracy",
    labelTh: "จำนวนยิงและความแม่นยำ",
    xLabelEn: "Shots / 90",
    xLabelTh: "ยิงต่อ 90 นาที",
    yLabelEn: "Goals / Shot %",
    yLabelTh: "อัตราเปลี่ยนเป็นประตู %",
  },
  {
    id: "conceded_cs",
    labelEn: "Chances conceded & clean sheets",
    labelTh: "โอกาสที่เสียและคลีนชีต",
    xLabelEn: "xGA / Match (lower better)",
    xLabelTh: "xGA ต่อนัด (ยิ่งน้อยยิ่งดี)",
    yLabelEn: "Clean Sheet %",
    yLabelTh: "คลีนชีต %",
  },
];

export function PowerQuadrantSection({
  lang,
  insights,
  standings,
  clubsMap,
  compareClubs,
}: PowerQuadrantSectionProps) {
  const [quadrantMode, setQuadrantMode] = useState<QuadrantMode>("expected");
  const [hoveredQuad, setHoveredQuad] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ScatterTab>("creation");
  const [highlightClub, setHighlightClub] = useState<string>("all");
  const [hoveredScatter, setHoveredScatter] = useState<string | null>(null);

  const standingsBySlug = useMemo(() => {
    const map: Record<string, StandingsRow> = {};
    for (const row of standings) map[row.slug] = row;
    return map;
  }, [standings]);

  const compareBySlug = useMemo(() => {
    const map: Record<string, ClubCompareEntry> = {};
    for (const row of compareClubs) map[row.slug] = row;
    return map;
  }, [compareClubs]);

  const xgLuckBySlug = useMemo(() => {
    const map: Record<string, InsightsData["xgLuck"][number]> = {};
    for (const row of insights.xgLuck ?? []) map[row.slug] = row;
    return map;
  }, [insights.xgLuck]);

  const homeAwayBySlug = useMemo(() => {
    const map: Record<string, InsightsData["homeAwaySplits"][number]> = {};
    for (const row of insights.homeAwaySplits ?? []) map[row.slug] = row;
    return map;
  }, [insights.homeAwaySplits]);

  // Build Power Quadrant points
  const quadPoints = useMemo(() => {
    const base = insights.powerQuadrant ?? [];
    return base.map((item) => {
      const st = standingsBySlug[item.slug];
      const xl = xgLuckBySlug[item.slug];
      const info = clubsMap[item.slug];
      const mp = Math.max(st?.mp ?? 1, 1);

      const expectedAtt =
        xl?.xg != null ? xl.xg / mp : st?.xg != null ? st.xg / mp : item.attack;
      const expectedDef =
        xl?.xga != null ? xl.xga / mp : st?.xga != null ? st.xga / mp : item.defense;
      const actualAtt = st ? st.gf / mp : item.attack;
      const actualDef = st ? st.ga / mp : item.defense;

      const x = quadrantMode === "expected" ? expectedAtt : actualAtt;
      const y = quadrantMode === "expected" ? expectedDef : actualDef;

      return {
        slug: item.slug,
        name: lang === "th" && (item.nameTh || info?.nameTh) ? (item.nameTh || info?.nameTh || item.name) : item.name,
        shortName: info?.shortName || item.name.slice(0, 3).toUpperCase(),
        logo: item.logo || info?.logo,
        color: item.color || info?.color || "var(--brand)",
        x,
        y,
        ppg: item.ppg,
        pts: item.pts,
        rank: st?.rank ?? null,
      };
    });
  }, [insights.powerQuadrant, standingsBySlug, xgLuckBySlug, clubsMap, quadrantMode, lang]);

  const quadMetrics = useMemo(() => {
    if (quadPoints.length === 0) {
      return { minX: 0.5, maxX: 2.5, minY: 0.5, maxY: 2.2, avgX: 1.4, avgY: 1.3 };
    }
    const xs = quadPoints.map((p) => p.x);
    const ys = quadPoints.map((p) => p.y);
    const avgX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
    const padX = Math.max((Math.max(...xs) - Math.min(...xs)) * 0.14, 0.2);
    const padY = Math.max((Math.max(...ys) - Math.min(...ys)) * 0.14, 0.2);
    return {
      minX: Math.max(0, Math.min(...xs) - padX),
      maxX: Math.max(...xs) + padX,
      minY: Math.max(0, Math.min(...ys) - padY),
      maxY: Math.max(...ys) + padY,
      avgX,
      avgY,
    };
  }, [quadPoints]);

  // Build Five Scatter Tab points
  const scatterTabMeta = SCATTER_TABS.find((t) => t.id === activeTab) ?? SCATTER_TABS[0];

  const scatterPoints: ScatterPoint[] = useMemo(() => {
    const slugs =
      standings.length > 0
        ? standings.map((s) => s.slug)
        : (insights.powerQuadrant ?? []).map((q) => q.slug);

    return slugs.map((slug) => {
      const st = standingsBySlug[slug];
      const xl = xgLuckBySlug[slug];
      const ha = homeAwayBySlug[slug];
      const cmp = compareBySlug[slug];
      const info = clubsMap[slug];
      const mp = Math.max(st?.mp ?? cmp?.mp ?? 1, 1);
      const name =
        lang === "th" && (st?.nameTh || info?.nameTh)
          ? st?.nameTh || info?.nameTh || slug
          : st?.club || info?.name || slug;
      const shortName = info?.shortName || name.slice(0, 3).toUpperCase();
      const color = st?.color || info?.color || "var(--brand)";
      const logo = st?.logo || info?.logo;

      const xgPerMatch =
        xl?.xg != null ? xl.xg / mp : st?.xg != null ? st.xg / mp : (st?.gf ?? 0) / mp;
      const xgaPerMatch =
        xl?.xga != null ? xl.xga / mp : st?.xga != null ? st.xga / mp : (st?.ga ?? 0) / mp;
      const gfPerMatch = (st?.gf ?? cmp?.gf ?? 0) / mp;
      const xgdPerMatch = xgPerMatch - xgaPerMatch;
      const ppg = st?.ppg ?? cmp?.ppg ?? 0;
      const homePpg = ha?.homePpg ?? st?.home?.ppg ?? cmp?.homePpg ?? ppg;
      const awayPpg = ha?.awayPpg ?? st?.away?.ppg ?? cmp?.awayPpg ?? ppg;
      const shotsPer90 = cmp?.shotsPer90 ?? Math.max(7.5, xgPerMatch * 8.4 + 2.1);
      const goalsPerShotPct = shotsPer90 > 0 ? (gfPerMatch / shotsPer90) * 100 : 0;
      const csPct =
        cmp?.cleanSheetPct != null
          ? cmp.cleanSheetPct
          : st?.cleanSheets != null
            ? (st.cleanSheets / mp) * 100
            : Math.max(5, Math.min(65, (2.0 - xgaPerMatch) * 32));

      if (activeTab === "creation") {
        return {
          slug,
          name,
          shortName,
          logo,
          color,
          x: xgPerMatch,
          y: gfPerMatch,
          xDisplay: formatDecimal(xgPerMatch),
          yDisplay: formatDecimal(gfPerMatch),
          extra: `GF-xG: ${formatSignedDecimal((gfPerMatch - xgPerMatch) * mp)}`,
        };
      }
      if (activeTab === "quality_pts") {
        return {
          slug,
          name,
          shortName,
          logo,
          color,
          x: xgdPerMatch,
          y: ppg,
          xDisplay: formatSignedDecimal(xgdPerMatch),
          yDisplay: formatDecimal(ppg),
          extra: `${formatInt(st?.pts ?? 0)} pts`,
        };
      }
      if (activeTab === "home_away") {
        return {
          slug,
          name,
          shortName,
          logo,
          color,
          x: homePpg,
          y: awayPpg,
          xDisplay: formatDecimal(homePpg),
          yDisplay: formatDecimal(awayPpg),
          extra: `Δ ${formatSignedDecimal(homePpg - awayPpg)}`,
        };
      }
      if (activeTab === "shots_acc") {
        return {
          slug,
          name,
          shortName,
          logo,
          color,
          x: shotsPer90,
          y: goalsPerShotPct,
          xDisplay: formatDecimal(shotsPer90),
          yDisplay: formatPercent(goalsPerShotPct),
          extra: `${formatInt(st?.gf ?? 0)} GF`,
        };
      }
      return {
        slug,
        name,
        shortName,
        logo,
        color,
        x: xgaPerMatch,
        y: csPct,
        xDisplay: formatDecimal(xgaPerMatch),
        yDisplay: formatPercent(csPct),
        extra: `${formatInt(st?.ga ?? 0)} GA`,
      };
    });
  }, [
    standings,
    insights.powerQuadrant,
    standingsBySlug,
    xgLuckBySlug,
    homeAwayBySlug,
    compareBySlug,
    clubsMap,
    activeTab,
    lang,
  ]);

  const scatterBounds = useMemo(() => {
    if (scatterPoints.length === 0) {
      return { minX: 0, maxX: 3, minY: 0, maxY: 3, avgX: 1.5, avgY: 1.5 };
    }
    const xs = scatterPoints.map((p) => p.x);
    const ys = scatterPoints.map((p) => p.y);
    const avgX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
    const spanX = Math.max(Math.max(...xs) - Math.min(...xs), 0.4);
    const spanY = Math.max(Math.max(...ys) - Math.min(...ys), 0.4);
    return {
      minX: Math.min(...xs) - spanX * 0.14,
      maxX: Math.max(...xs) + spanX * 0.14,
      minY: Math.min(...ys) - spanY * 0.14,
      maxY: Math.max(...ys) + spanY * 0.14,
      avgX,
      avgY,
    };
  }, [scatterPoints]);

  // SVG layout helpers
  const W = 760;
  const H = 400;
  const PAD = { top: 28, right: 28, bottom: 44, left: 56 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const qX = (v: number) =>
    PAD.left + ((v - quadMetrics.minX) / Math.max(quadMetrics.maxX - quadMetrics.minX, 0.01)) * plotW;
  // Invert Y so lower GA / xGA (better defense) is at the TOP
  const qY = (v: number) =>
    PAD.top + ((v - quadMetrics.minY) / Math.max(quadMetrics.maxY - quadMetrics.minY, 0.01)) * plotH;

  const sX = (v: number) =>
    PAD.left + ((v - scatterBounds.minX) / Math.max(scatterBounds.maxX - scatterBounds.minX, 0.01)) * plotW;
  const sY = (v: number) =>
    PAD.top +
    plotH -
    ((v - scatterBounds.minY) / Math.max(scatterBounds.maxY - scatterBounds.minY, 0.01)) * plotH;

  const hoveredQuadItem = quadPoints.find((p) => p.slug === hoveredQuad);
  const hoveredScatterItem = scatterPoints.find((p) => p.slug === hoveredScatter);

  return (
    <div className="space-y-6">
      {/* 20-Club Power Quadrant */}
      <section id="power-quadrant" className="scroll-mt-24">
        <ChartFrame
          title={
            lang === "th"
              ? "กราฟพลัง 20 สโมสรลาลีกา (Power Quadrant)"
              : "20-Club Power Quadrant"
          }
          subtitle={
            quadrantMode === "expected"
              ? lang === "th"
                ? "แกน X: xG ต่อนัด (ยิ่งขวาเกมรุกยิ่งคม) · แกน Y: xGA ต่อนัด (ยิ่งบนเกมรับยิ่งเหนียว)"
                : "X-axis: xG/match (right = stronger attack) · Y-axis: xGA/match (top = tighter defense)"
              : lang === "th"
                ? "แกน X: ประตูได้ต่อนัด (GF/MP) · แกน Y: ประตูเสียต่อนัด (GA/MP ยิ่งบนยิ่งดี)"
                : "X-axis: Goals scored/match · Y-axis: Goals conceded/match (top = tighter defense)"
          }
          exportName={`laliga-power-quadrant-${quadrantMode}`}
          minHeight={420}
          actions={
            <div
              className="inline-flex rounded-lg border p-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => setQuadrantMode("expected")}
                className="rounded-md px-2.5 py-1 transition-colors cursor-pointer"
                style={
                  quadrantMode === "expected"
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lang === "th" ? "ค่าคาดหวัง (xG / xGA)" : "Expected (xG / xGA)"}
              </button>
              <button
                type="button"
                onClick={() => setQuadrantMode("actual")}
                className="rounded-md px-2.5 py-1 transition-colors cursor-pointer"
                style={
                  quadrantMode === "actual"
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lang === "th" ? "ผลจริง (GF / GA)" : "Actual (GF / GA)"}
              </button>
            </div>
          }
        >
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="20-Club Power Quadrant"
            >
              {/* Quadrant tinted backgrounds */}
              <rect
                x={qX(quadMetrics.avgX)}
                y={PAD.top}
                width={Math.max(0, PAD.left + plotW - qX(quadMetrics.avgX))}
                height={Math.max(0, qY(quadMetrics.avgY) - PAD.top)}
                fill="var(--success-soft)"
                opacity={0.38}
              />
              <rect
                x={PAD.left}
                y={qY(quadMetrics.avgY)}
                width={Math.max(0, qX(quadMetrics.avgX) - PAD.left)}
                height={Math.max(0, PAD.top + plotH - qY(quadMetrics.avgY))}
                fill="var(--danger-soft)"
                opacity={0.35}
              />

              {/* Border box */}
              <rect
                x={PAD.left}
                y={PAD.top}
                width={plotW}
                height={plotH}
                fill="none"
                stroke="var(--border)"
                strokeWidth={1}
              />

              {/* Quadrant average crosshairs */}
              <line
                x1={qX(quadMetrics.avgX)}
                x2={qX(quadMetrics.avgX)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                stroke="var(--text-muted)"
                strokeDasharray="4 4"
                strokeWidth={1.2}
                opacity={0.7}
              />
              <line
                x1={PAD.left}
                x2={PAD.left + plotW}
                y1={qY(quadMetrics.avgY)}
                y2={qY(quadMetrics.avgY)}
                stroke="var(--text-muted)"
                strokeDasharray="4 4"
                strokeWidth={1.2}
                opacity={0.7}
              />

              {/* Quadrant labels */}
              <text
                x={PAD.left + plotW - 10}
                y={PAD.top + 16}
                textAnchor="end"
                fontSize={10}
                fontWeight={700}
                fill="var(--success)"
              >
                {lang === "th" ? "ทีมระดับลุ้นแชมป์ (รุกคม + รับแน่น)" : "ELITE CONTENDERS"}
              </text>
              <text
                x={PAD.left + 10}
                y={PAD.top + 16}
                textAnchor="start"
                fontSize={10}
                fontWeight={600}
                fill="var(--info)"
              >
                {lang === "th" ? "เกมรับเหนียว / รุกน้อย" : "LOW-BLOCK GRINDERS"}
              </text>
              <text
                x={PAD.left + plotW - 10}
                y={PAD.top + plotH - 8}
                textAnchor="end"
                fontSize={10}
                fontWeight={600}
                fill="var(--warning)"
              >
                {lang === "th" ? "เปิดเกมแลก (ยิงเยอะ + เสียเยอะ)" : "CHAOS / GLASS CANNONS"}
              </text>
              <text
                x={PAD.left + 10}
                y={PAD.top + plotH - 8}
                textAnchor="start"
                fontSize={10}
                fontWeight={700}
                fill="var(--danger)"
              >
                {lang === "th" ? "โซนอันตราย (รุกฝืด + รับรั่ว)" : "RELEGATION DANGER"}
              </text>

              {/* Average annotation */}
              <text
                x={qX(quadMetrics.avgX) + 5}
                y={PAD.top + plotH - 22}
                fontSize={9}
                fill="var(--text-muted)"
              >
                {lang === "th" ? "เฉลี่ยลีก" : "Avg"}: {formatDecimal(quadMetrics.avgX)}
              </text>
              <text
                x={PAD.left + 6}
                y={qY(quadMetrics.avgY) - 5}
                fontSize={9}
                fill="var(--text-muted)"
              >
                {lang === "th" ? "เฉลี่ย" : "Avg"}: {formatDecimal(quadMetrics.avgY)}
              </text>

              {/* Axis titles */}
              <text
                x={PAD.left + plotW / 2}
                y={H - 10}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="var(--text-secondary)"
              >
                {quadrantMode === "expected"
                  ? lang === "th"
                    ? "เกมรุก: xG ต่อนัด →"
                    : "Attack: xG per match →"
                  : lang === "th"
                    ? "เกมรุก: ประตูได้ต่อนัด →"
                    : "Attack: Goals scored per match →"}
              </text>
              <text
                x={16}
                y={PAD.top + plotH / 2}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="var(--text-secondary)"
                transform={`rotate(-90 16 ${PAD.top + plotH / 2})`}
              >
                {quadrantMode === "expected"
                  ? lang === "th"
                    ? "← เกมรับดี (xGA/นัด)"
                    : "← Better Defense (xGA/match)"
                  : lang === "th"
                    ? "← เกมรับดี (GA/นัด)"
                    : "← Better Defense (GA/match)"}
              </text>

              {/* Club dots & badges */}
              {quadPoints.map((pt) => {
                const cx = qX(pt.x);
                const cy = qY(pt.y);
                const isHovered = hoveredQuad === pt.slug;
                return (
                  <g
                    key={pt.slug}
                    className="cursor-pointer transition-opacity"
                    opacity={hoveredQuad && !isHovered ? 0.35 : 1}
                    onMouseEnter={() => setHoveredQuad(pt.slug)}
                    onMouseLeave={() => setHoveredQuad(null)}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 16 : 12.5}
                      fill="var(--surface)"
                      stroke={pt.color}
                      strokeWidth={isHovered ? 2.8 : 2}
                    />
                    {pt.logo ? (
                      <image
                        href={pt.logo}
                        x={cx - 9}
                        y={cy - 9}
                        width={18}
                        height={18}
                      />
                    ) : (
                      <circle cx={cx} cy={cy} r={6} fill={pt.color} />
                    )}
                    <text
                      x={cx}
                      y={cy + 22}
                      textAnchor="middle"
                      fontSize={9}
                      fontWeight={isHovered ? 700 : 600}
                      fill="var(--text)"
                    >
                      {pt.shortName}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Floating Hover Detail Strip */}
            {hoveredQuadItem && (
              <div
                className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                  {hoveredQuadItem.logo && (
                    <img
                      src={hoveredQuadItem.logo}
                      alt={hoveredQuadItem.name}
                      className="h-5 w-5 object-contain"
                    />
                  )}
                  <span>{hoveredQuadItem.name}</span>
                  {hoveredQuadItem.rank && (
                    <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                      #{formatInt(hoveredQuadItem.rank)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4 tabular-nums text-[var(--text-secondary)]">
                  <span>
                    {quadrantMode === "expected" ? "xG/MP" : "GF/MP"}:{" "}
                    <strong className="text-[var(--text)]">
                      {formatDecimal(hoveredQuadItem.x)}
                    </strong>
                  </span>
                  <span>
                    {quadrantMode === "expected" ? "xGA/MP" : "GA/MP"}:{" "}
                    <strong className="text-[var(--text)]">
                      {formatDecimal(hoveredQuadItem.y)}
                    </strong>
                  </span>
                  <span>
                    PPG:{" "}
                    <strong className="text-[var(--text)]">
                      {formatDecimal(hoveredQuadItem.ppg)}
                    </strong>
                  </span>
                  <Link
                    href={`/${hoveredQuadItem.slug}/`}
                    className="font-semibold text-[var(--brand-text)] hover:underline"
                  >
                    {lang === "th" ? "ดูข้อมูลสโมสร →" : "Open club →"}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </ChartFrame>
      </section>

      {/* Five more ways to compare clubs */}
      <section id="club-comparisons" className="scroll-mt-24">
        <ChartFrame
          title={
            lang === "th"
              ? "อีก 5 มุมมองเปรียบเทียบ 20 สโมสร"
              : "Five more ways to compare clubs"
          }
          subtitle={
            lang === "th"
              ? `${scatterTabMeta.labelTh} — เลือกไฮไลต์ทีมที่สนใจเพื่อเทียบกับค่าเฉลี่ยลาลีกา`
              : `${scatterTabMeta.labelEn} — highlight any club against the La Liga average`
          }
          exportName={`laliga-scatter-${activeTab}`}
          minHeight={390}
          actions={
            <select
              aria-label="Highlight club"
              value={highlightClub}
              onChange={(e) => setHighlightClub(e.target.value)}
              className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <option value="all">
                {lang === "th" ? "แสดงทุกสโมสร (20)" : "All 20 clubs"}
              </option>
              {scatterPoints.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          }
        >
          {/* 5 Scatter Tabs */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {SCATTER_TABS.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--brand-fill)",
                          borderColor: "var(--brand)",
                          color: "#ffffff",
                        }
                      : {
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border)",
                          color: "var(--text-secondary)",
                        }
                  }
                >
                  {lang === "th" ? tab.labelTh : tab.labelEn}
                </button>
              );
            })}
          </div>

          <svg
            viewBox={`0 0 ${W} ${H - 20}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={scatterTabMeta.labelEn}
          >
            <rect
              x={PAD.left}
              y={PAD.top}
              width={plotW}
              height={plotH - 20}
              fill="none"
              stroke="var(--border)"
              strokeWidth={1}
            />
            {/* Crosshairs */}
            <line
              x1={sX(scatterBounds.avgX)}
              x2={sX(scatterBounds.avgX)}
              y1={PAD.top}
              y2={PAD.top + plotH - 20}
              stroke="var(--text-muted)"
              strokeDasharray="4 4"
              opacity={0.6}
            />
            <line
              x1={PAD.left}
              x2={PAD.left + plotW}
              y1={sY(scatterBounds.avgY) * ((plotH - 20) / plotH) + PAD.top * (20 / plotH)}
              y2={sY(scatterBounds.avgY) * ((plotH - 20) / plotH) + PAD.top * (20 / plotH)}
              stroke="var(--text-muted)"
              strokeDasharray="4 4"
              opacity={0.6}
            />

            {/* Diagonal parity line for creation & home/away */}
            {(activeTab === "creation" || activeTab === "home_away") && (
              <line
                x1={PAD.left}
                y1={PAD.top + plotH - 20}
                x2={PAD.left + plotW}
                y2={PAD.top}
                stroke="var(--brand)"
                strokeDasharray="2 4"
                opacity={0.35}
              />
            )}

            {/* Axis Titles */}
            <text
              x={PAD.left + plotW / 2}
              y={H - 26}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--text-secondary)"
            >
              {lang === "th" ? scatterTabMeta.xLabelTh : scatterTabMeta.xLabelEn}
            </text>
            <text
              x={16}
              y={PAD.top + (plotH - 20) / 2}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--text-secondary)"
              transform={`rotate(-90 16 ${PAD.top + (plotH - 20) / 2})`}
            >
              {lang === "th" ? scatterTabMeta.yLabelTh : scatterTabMeta.yLabelEn}
            </text>

            {/* Points */}
            {scatterPoints.map((pt) => {
              const cx = sX(pt.x);
              const cy =
                PAD.top +
                (plotH - 20) -
                ((pt.y - scatterBounds.minY) /
                  Math.max(scatterBounds.maxY - scatterBounds.minY, 0.01)) *
                  (plotH - 20);
              const isSelected =
                highlightClub === pt.slug || hoveredScatter === pt.slug;
              const dimmed =
                (highlightClub !== "all" && highlightClub !== pt.slug) ||
                (hoveredScatter !== null && hoveredScatter !== pt.slug);

              return (
                <g
                  key={pt.slug}
                  className="cursor-pointer transition-opacity"
                  opacity={dimmed ? 0.25 : 1}
                  onMouseEnter={() => setHoveredScatter(pt.slug)}
                  onMouseLeave={() => setHoveredScatter(null)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 14 : 10}
                    fill="var(--surface)"
                    stroke={pt.color}
                    strokeWidth={isSelected ? 2.6 : 1.8}
                  />
                  {pt.logo ? (
                    <image
                      href={pt.logo}
                      x={cx - 7.5}
                      y={cy - 7.5}
                      width={15}
                      height={15}
                    />
                  ) : (
                    <circle cx={cx} cy={cy} r={5} fill={pt.color} />
                  )}
                  <text
                    x={cx}
                    y={cy + 19}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={isSelected ? 700 : 500}
                    fill="var(--text)"
                  >
                    {pt.shortName}
                  </text>
                </g>
              );
            })}
          </svg>

          {hoveredScatterItem && (
            <div
              className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
              }}
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                {hoveredScatterItem.logo && (
                  <img
                    src={hoveredScatterItem.logo}
                    alt={hoveredScatterItem.name}
                    className="h-4 w-4 object-contain"
                  />
                )}
                <span>{hoveredScatterItem.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-4 tabular-nums text-[var(--text-secondary)]">
                <span>
                  {lang === "th" ? scatterTabMeta.xLabelTh : scatterTabMeta.xLabelEn}:{" "}
                  <strong className="text-[var(--text)]">{hoveredScatterItem.xDisplay}</strong>
                </span>
                <span>
                  {lang === "th" ? scatterTabMeta.yLabelTh : scatterTabMeta.yLabelEn}:{" "}
                  <strong className="text-[var(--text)]">{hoveredScatterItem.yDisplay}</strong>
                </span>
                <span className="font-semibold text-[var(--brand-text)]">
                  {hoveredScatterItem.extra}
                </span>
              </div>
            </div>
          )}
        </ChartFrame>
      </section>
    </div>
  );
}
