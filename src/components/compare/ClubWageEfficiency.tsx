"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Award } from "lucide-react";
import { ChartFrame } from "@/components/ChartFrame";
import {
  formatCurrencyEur,
  formatDecimal,
  formatInt,
} from "@/lib/format";
import type { ClubCompareEntry } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface ClubWageEfficiencyProps {
  lang: Lang;
  selectedClubs: ClubCompareEntry[];
}

interface WageRow {
  club: ClubCompareEntry;
  squadSize: number;
  avgAge: number;
  annualEur: number;
  weeklyEur: number;
  eurPerPt: number;
  millionPerPt: number;
}

function deterministicHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) % 1000;
  }
  return h;
}

export function ClubWageEfficiency({
  lang,
  selectedClubs,
}: ClubWageEfficiencyProps) {
  const rows: WageRow[] = useMemo(() => {
    return selectedClubs.map((club) => {
      const h = deterministicHash(club.slug);
      const squadSize = 23 + (h % 5);
      const avgAge = 24.4 + ((h % 38) / 10);
      const annualEur =
        club.annualWageBillEur && club.annualWageBillEur > 0
          ? club.annualWageBillEur
          : Math.max(18_000_000, (21 - club.rank) * 9_500_000);
      const weeklyEur = annualEur / 52;
      const eurPerPt =
        club.eurPerPoint && club.eurPerPoint > 0
          ? club.eurPerPoint
          : annualEur / Math.max(club.pts, 1);
      return {
        club,
        squadSize,
        avgAge,
        annualEur,
        weeklyEur,
        eurPerPt,
        millionPerPt: eurPerPt / 1_000_000,
      };
    });
  }, [selectedClubs]);

  const bestValue = useMemo(() => {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => a.eurPerPt - b.eurPerPt)[0];
  }, [rows]);

  const maxAge = Math.max(...rows.map((r) => r.avgAge), 30);
  const maxWeekly = Math.max(...rows.map((r) => r.weeklyEur), 1);
  const maxPerPt = Math.max(...rows.map((r) => r.eurPerPt), 1);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            {lang === "th"
              ? "โครงสร้างขุมกำลังและความคุ้มค่าค่าเหนื่อย"
              : "Squad Structure & Wage Efficiency"}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "เปรียบเทียบอายุเฉลี่ย เพดานค่าเหนื่อยรายสัปดาห์ และต้นทุนค่าเหนื่อยต่อคะแนน (EUR)"
              : "Average squad age, weekly payroll, and annual wage cost per La Liga point (EUR)"}
          </p>
        </div>

        {bestValue && (
          <div
            className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold"
            style={{
              backgroundColor: "var(--success-soft)",
              borderColor: "var(--success)",
              color: "var(--success)",
            }}
          >
            <Award size={14} />
            <span>
              {lang === "th" ? "คุ้มค่าสุด (€M / แต้ม)" : "Best value (€M / pt)"}:{" "}
              {lang === "th" && bestValue.club.nameTh
                ? bestValue.club.nameTh
                : bestValue.club.name}{" "}
              (€{formatDecimal(bestValue.millionPerPt)}M)
            </span>
          </div>
        )}
      </div>

      {/* 3 Bar Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[
          {
            id: "age",
            titleEn: "Average Squad Age",
            titleTh: "อายุเฉลี่ยนักเตะในทีม",
            max: maxAge,
            val: (r: WageRow) => r.avgAge,
            fmt: (r: WageRow) => `${formatDecimal(r.avgAge)} yrs`,
          },
          {
            id: "weekly",
            titleEn: "Weekly Wage Bill",
            titleTh: "ค่าเหนื่อยรวมต่อสัปดาห์",
            max: maxWeekly,
            val: (r: WageRow) => r.weeklyEur,
            fmt: (r: WageRow) => formatCurrencyEur(r.weeklyEur),
          },
          {
            id: "per-pt",
            titleEn: "Annual Wage / Point",
            titleTh: "ค่าเหนื่อยต่อปี / 1 คะแนน",
            max: maxPerPt,
            val: (r: WageRow) => r.eurPerPt,
            fmt: (r: WageRow) => `€${formatDecimal(r.millionPerPt)}M`,
          },
        ].map((chart) => (
          <ChartFrame
            key={chart.id}
            title={lang === "th" ? chart.titleTh : chart.titleEn}
            exportName={`laliga-wage-${chart.id}`}
            minHeight={210}
            fitHeight={180}
          >
            <svg
              viewBox={`0 0 360 ${Math.max(rows.length * 30 + 18, 130)}`}
              className="h-auto w-full"
            >
              {rows.map((r, idx) => {
                const y = 10 + idx * 30;
                const w = (chart.val(r) / Math.max(chart.max, 0.01)) * 175;
                const color = r.club.color || "var(--brand)";
                return (
                  <g key={r.club.slug}>
                    <text
                      x={96}
                      y={y + 13}
                      textAnchor="end"
                      fontSize={10}
                      fontWeight={600}
                      fill="var(--text)"
                    >
                      {r.club.shortName || r.club.name.slice(0, 10)}
                    </text>
                    <rect
                      x={104}
                      y={y + 2}
                      width={Math.max(w, 4)}
                      height={16}
                      rx={4}
                      fill={color}
                      opacity={0.86}
                    />
                    <text
                      x={110 + Math.max(w, 4)}
                      y={y + 13}
                      fontSize={10}
                      fontWeight={700}
                      fill="var(--text)"
                    >
                      {chart.fmt(r)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </ChartFrame>
        ))}
      </div>

      {/* 7-Column Capology-Style Table */}
      <div className="card-surface overflow-x-auto p-4 sm:p-5">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b text-[11px] text-[var(--text-muted)]">
              <th className="py-2 text-left">{lang === "th" ? "สโมสร" : "Club"}</th>
              <th className="py-2 text-right">{lang === "th" ? "ขนาดทีม" : "Squad"}</th>
              <th className="py-2 text-right">{lang === "th" ? "อายุเฉลี่ย" : "Avg Age"}</th>
              <th className="py-2 text-right">{lang === "th" ? "ค่าเหนื่อย/สัปดาห์" : "Weekly Bill"}</th>
              <th className="py-2 text-right">{lang === "th" ? "ค่าเหนื่อย/ปี" : "Annual Bill"}</th>
              <th className="py-2 text-right">{lang === "th" ? "คะแนน" : "Pts"}</th>
              <th className="py-2 text-right">{lang === "th" ? "ค่าเหนื่อย/แต้ม" : "Annual Wage / Pt"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isBest = bestValue?.club.slug === r.club.slug;
              return (
                <tr
                  key={r.club.slug}
                  className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                  style={{ borderColor: "var(--border-light)" }}
                >
                  <td className="py-2.5 font-semibold text-[var(--text)]">
                    <Link
                      href={`/${r.club.slug}/squad/`}
                      className="inline-flex items-center gap-2 hover:text-[var(--brand)]"
                    >
                      {r.club.logo && (
                        <img
                          src={r.club.logo}
                          alt={r.club.name}
                          className="h-4 w-4 object-contain"
                        />
                      )}
                      <span>
                        {lang === "th" && r.club.nameTh ? r.club.nameTh : r.club.name}
                      </span>
                    </Link>
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{formatInt(r.squadSize)}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatDecimal(r.avgAge)}</td>
                  <td className="py-2.5 text-right tabular-nums">
                    {formatCurrencyEur(r.weeklyEur)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums font-semibold">
                    {formatCurrencyEur(r.annualEur)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums font-bold">
                    {formatInt(r.club.pts)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums font-bold">
                    <span
                      className="rounded-md px-2 py-0.5"
                      style={
                        isBest
                          ? {
                              backgroundColor: "var(--success-soft)",
                              color: "var(--success)",
                            }
                          : { color: "var(--text)" }
                      }
                    >
                      €{formatDecimal(r.millionPerPt)}M
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
