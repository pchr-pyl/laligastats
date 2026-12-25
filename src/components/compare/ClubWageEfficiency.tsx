"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Award, Info } from "lucide-react";
import { ChartFrame } from "@/components/ChartFrame";
import {
  formatCurrencyEur,
  formatDecimal,
  formatInt,
} from "@/lib/format";
import type { ClubCompareEntry, ClubDossierData, SquadPlayerRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface ClubWageEfficiencyProps {
  lang: Lang;
  selectedClubs: ClubCompareEntry[];
  dossiers?: Record<string, ClubDossierData | undefined>;
}

interface WageRow {
  club: ClubCompareEntry;
  squadSize: number | null;
  avgAge: number | null;
  annualEur: number | null;
  weeklyEur: number | null;
  eurPerPt: number | null;
  millionPerPt: number | null;
}

function extractSquad(dossier: ClubDossierData | undefined): SquadPlayerRow[] {
  if (!dossier?.squad) return [];
  if (Array.isArray(dossier.squad)) return dossier.squad;
  const latest = dossier.latestSeason;
  if (latest && Array.isArray(dossier.squad[latest])) {
    return dossier.squad[latest];
  }
  const firstKey = Object.keys(dossier.squad)[0];
  return firstKey && Array.isArray(dossier.squad[firstKey])
    ? dossier.squad[firstKey]
    : [];
}

export function ClubWageEfficiency({
  lang,
  selectedClubs,
  dossiers = {},
}: ClubWageEfficiencyProps) {
  const rows: WageRow[] = useMemo(() => {
    return selectedClubs.map((club) => {
      const squad = extractSquad(dossiers[club.slug]);
      const squadSize = squad.length > 0 ? squad.length : null;
      const ages = squad
        .map((p) => p.age)
        .filter((a): a is number => typeof a === "number" && Number.isFinite(a) && a > 0);
      const avgAge =
        ages.length > 0
          ? ages.reduce((sum, a) => sum + a, 0) / ages.length
          : null;

      const annualEur =
        club.annualWageBillEur != null && club.annualWageBillEur > 0
          ? club.annualWageBillEur
          : null;
      const weeklyEur = annualEur != null ? annualEur / 52 : null;
      const eurPerPt =
        club.eurPerPoint != null && club.eurPerPoint > 0
          ? club.eurPerPoint
          : annualEur != null && club.pts > 0
            ? annualEur / club.pts
            : null;
      const millionPerPt = eurPerPt != null ? eurPerPt / 1_000_000 : null;

      return {
        club,
        squadSize,
        avgAge,
        annualEur,
        weeklyEur,
        eurPerPt,
        millionPerPt,
      };
    });
  }, [selectedClubs, dossiers]);

  const hasWageData = useMemo(
    () => rows.some((r) => r.annualEur != null && r.annualEur > 0),
    [rows]
  );

  const hasAgeData = useMemo(
    () => rows.some((r) => r.avgAge != null),
    [rows]
  );

  const bestValue = useMemo(() => {
    if (!hasWageData) return null;
    const valid = rows.filter(
      (r): r is WageRow & { eurPerPt: number; millionPerPt: number } =>
        r.eurPerPt != null && r.millionPerPt != null
    );
    if (valid.length === 0) return null;
    return [...valid].sort((a, b) => a.eurPerPt - b.eurPerPt)[0];
  }, [rows, hasWageData]);

  const maxAge = Math.max(...rows.map((r) => r.avgAge ?? 0), 30);
  const maxWeekly = Math.max(...rows.map((r) => r.weeklyEur ?? 0), 1);
  const maxPerPt = Math.max(...rows.map((r) => r.eurPerPt ?? 0), 1);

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
              ? "เปรียบเทียบขนาดทีม อายุเฉลี่ย เพดานค่าเหนื่อย และต้นทุนค่าเหนื่อยต่อคะแนน (EUR)"
              : "Squad size, average age, payroll, and annual wage cost per La Liga point (EUR)"}
          </p>
        </div>

        {hasWageData && bestValue && (
          <div
            className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold"
            style={{
              backgroundColor: "var(--success-soft)",
              borderColor: "var(--success)",
              color: "var(--success-text)",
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

      {/* Clean EN/TH notice when wage data is null (no fabricated estimates) */}
      {!hasWageData && (
        <div
          className="flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs text-[var(--text-secondary)]"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border)",
          }}
        >
          <Info size={15} className="shrink-0 text-[var(--text-muted)]" />
          <span>
            {lang === "th"
              ? "ยังไม่มีข้อมูลค่าเหนื่อย — ซ่อนกราฟความคุ้มค่าค่าเหนื่อยและแสดง '—' จนกว่าจะมีข้อมูลค่าเหนื่อยจริง"
              : "Wage data not available — wage-efficiency charts and best-value badges are hidden until verified wage data is available."}
          </span>
        </div>
      )}

      {/* Charts: show all 3 when wages exist; show only real Avg Squad Age if ages exist and wages are null */}
      {(hasWageData || hasAgeData) && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            hasWageData ? "lg:grid-cols-3" : "lg:grid-cols-1"
          }`}
        >
          {[
            ...(hasAgeData
              ? [
                  {
                    id: "age",
                    titleEn: "Average Squad Age",
                    titleTh: "อายุเฉลี่ยนักเตะในทีม",
                    max: maxAge,
                    val: (r: WageRow) => r.avgAge,
                    fmt: (r: WageRow) =>
                      r.avgAge != null ? `${formatDecimal(r.avgAge)} yrs` : "—",
                  },
                ]
              : []),
            ...(hasWageData
              ? [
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
                    fmt: (r: WageRow) =>
                      r.millionPerPt != null
                        ? `€${formatDecimal(r.millionPerPt)}M`
                        : "—",
                  },
                ]
              : []),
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
                  const v = chart.val(r);
                  const w =
                    v != null ? (v / Math.max(chart.max, 0.01)) * 175 : 0;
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
                      {v != null && (
                        <rect
                          x={104}
                          y={y + 2}
                          width={Math.max(w, 4)}
                          height={16}
                          rx={4}
                          fill={color}
                          opacity={0.86}
                        />
                      )}
                      <text
                        x={v != null ? 110 + Math.max(w, 4) : 108}
                        y={y + 13}
                        fontSize={10}
                        fontWeight={v != null ? 700 : 500}
                        fill={v != null ? "var(--text)" : "var(--text-muted)"}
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
      )}

      {/* 7-Column Table (displays '—' whenever wage or squad fields are null) */}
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
              const isBest = hasWageData && bestValue?.club.slug === r.club.slug;
              return (
                <tr
                  key={r.club.slug}
                  className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                  style={{ borderColor: "var(--border-light)" }}
                >
                  <td className="py-2.5 font-semibold text-[var(--text)]">
                    <Link
                      href={`/${r.club.slug}/squad/`}
                      className="inline-flex items-center gap-2 hover:text-[var(--brand-text)]"
                    >
                      {r.club.logo && (
                        <img
                          src={r.club.logo}
                          alt=""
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
                    {r.millionPerPt != null ? (
                      <span
                        className="rounded-md px-2 py-0.5"
                        style={
                          isBest
                            ? {
                                backgroundColor: "var(--success-soft)",
                                color: "var(--success-text)",
                              }
                            : { color: "var(--text)" }
                        }
                      >
                        €{formatDecimal(r.millionPerPt)}M
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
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
