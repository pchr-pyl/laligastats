"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame } from "@/components/ChartFrame";
import { getAccessibleAccentText, useClubDossier } from "@/components/ClubShell";
import { KpiCard } from "@/components/KpiCard";
import { getCompLabel } from "@/lib/competitions";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import { useAppStore } from "@/store/useAppStore";
import {
  computeResultForMatch,
  filterMatchesByComp,
  formatSeasonShort,
  getClubAccent,
  getPlayedMatches,
  getResultStyles,
  getSeasonRowsForComp,
  seasonStartNum,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

function safeAvg(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function OverviewClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const allSeasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const seasonOptions = useMemo(
    () => allSeasonRows.map((r) => r.season),
    [allSeasonRows]
  );

  const [fromSeason, setFromSeason] = useState<string>("");
  const [toSeason, setToSeason] = useState<string>("");

  useEffect(() => {
    if (seasonOptions.length === 0) return;
    setFromSeason(seasonOptions[0]);
    setToSeason(seasonOptions[seasonOptions.length - 1]);
  }, [slug, compGroup, seasonOptions]);

  const eraRows = useMemo(() => {
    if (allSeasonRows.length === 0) return [];
    const fromNum = fromSeason ? seasonStartNum(fromSeason) : -Infinity;
    const toNum = toSeason ? seasonStartNum(toSeason) : Infinity;
    const minN = Math.min(fromNum, toNum);
    const maxN = Math.max(fromNum, toNum);
    return allSeasonRows.filter((r) => {
      const n = seasonStartNum(r.season);
      return n >= minN && n <= maxN;
    });
  }, [allSeasonRows, fromSeason, toSeason]);

  const latestRow = eraRows.length > 0 ? eraRows[eraRows.length - 1] : null;
  const prevRow = eraRows.length > 1 ? eraRows[eraRows.length - 2] : null;

  const latestMatches = useMemo(() => {
    if (!dossier || !latestRow) return [];
    return getPlayedMatches(filterMatchesByComp(dossier.matches || [], compGroup))
      .filter((m) => m.season === latestRow.season)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [compGroup, dossier, latestRow]);

  const last5 = useMemo(() => {
    return latestMatches.slice(-5).map((m) => ({
      id: m.id,
      res: computeResultForMatch(m),
      opp: m.opponentName,
      score: `${m.gf ?? "—"}–${m.ga ?? "—"}`,
    }));
  }, [latestMatches]);

  const accent = getClubAccent(dossier?.club, theme);
  const accentText = getAccessibleAccentText(accent, theme);

  const chartData = useMemo(
    () =>
      eraRows.map((r) => ({
        season: r.season,
        label: formatSeasonShort(r.season),
        gf: r.gf,
        ga: r.ga,
        xg: typeof r.xg === "number" ? Number(r.xg.toFixed(2)) : null,
        xga: typeof r.xga === "number" ? Number(r.xga.toFixed(2)) : null,
        pts: r.pts,
        xpts: typeof r.xpts === "number" ? Number(r.xpts.toFixed(2)) : null,
        ppg: Number(r.ppg.toFixed(2)),
        winPct: Number(r.winPct.toFixed(2)),
        csPct:
          typeof r.cleanSheetPct === "number"
            ? Number(r.cleanSheetPct.toFixed(2))
            : r.mp > 0 && typeof r.cleanSheets === "number"
              ? Number(((r.cleanSheets / r.mp) * 100).toFixed(2))
              : null,
      })),
    [eraRows]
  );

  // Era averages
  const eraAvgs = useMemo(() => {
    return {
      pts: safeAvg(eraRows.map((r) => r.pts)),
      ppg: safeAvg(eraRows.map((r) => r.ppg)),
      gf: safeAvg(eraRows.map((r) => r.gf)),
      ga: safeAvg(eraRows.map((r) => r.ga)),
      gd: safeAvg(eraRows.map((r) => r.gd)),
      xg: safeAvg(eraRows.map((r) => r.xg)),
      xga: safeAvg(eraRows.map((r) => r.xga)),
      cs: safeAvg(eraRows.map((r) => r.cleanSheets)),
    };
  }, [eraRows]);

  if (!dossier || allSeasonRows.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(
          lang,
          "No seasonal statistics available for this competition filter.",
          "ไม่มีข้อมูลสถิติรายฤดูกาลสำหรับรายการแข่งขันที่เลือก"
        )}
      </div>
    );
  }

  const latestMp = latestRow?.mp ?? 0;
  const winBarPct = latestMp > 0 ? ((latestRow?.w ?? 0) / latestMp) * 100 : 0;
  const drawBarPct = latestMp > 0 ? ((latestRow?.d ?? 0) / latestMp) * 100 : 0;
  const lossBarPct = latestMp > 0 ? ((latestRow?.l ?? 0) / latestMp) * 100 : 0;
  const latestGoalsPerMp = latestMp > 0 && latestRow ? latestRow.gf / latestMp : null;
  const latestCs = latestRow?.cleanSheets ?? null;
  const latestCsPct =
    latestRow?.cleanSheetPct ??
    (latestCs !== null && latestMp > 0 ? (latestCs / latestMp) * 100 : null);

  const deltaIntSub = (curr: number | null | undefined, prev: number | null | undefined, avg: number | null) => {
    const parts: string[] = [];
    if (typeof curr === "number" && typeof prev === "number") {
      parts.push(`${formatSignedInt(curr - prev)} ${tr(lang, "vs prev", "เทียบปีก่อน")}`);
    }
    if (avg !== null) {
      parts.push(`${tr(lang, "Era avg", "เฉลี่ยยุค")} ${formatDecimal(avg)}`);
    }
    return parts.join(" · ") || "—";
  };

  const deltaDecSub = (curr: number | null | undefined, prev: number | null | undefined, avg: number | null) => {
    const parts: string[] = [];
    if (typeof curr === "number" && typeof prev === "number") {
      parts.push(`${formatSignedDecimal(curr - prev)} ${tr(lang, "vs prev", "เทียบปีก่อน")}`);
    }
    if (avg !== null) {
      parts.push(`${tr(lang, "Era avg", "เฉลี่ยยุค")} ${formatDecimal(avg)}`);
    }
    return parts.join(" · ") || "—";
  };

  return (
    <div className="space-y-6">
      {/* Era From / To Selector Bar */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {tr(lang, "Era Range", "ช่วงฤดูกาล")}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-secondary)" }}
          >
            {eraRows.length} {tr(lang, "seasons", "ฤดูกาล")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <span>{tr(lang, "From", "ตั้งแต่")}</span>
            <select
              value={fromSeason}
              onChange={(e) => setFromSeason(e.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-[var(--brand)] focus:outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {seasonOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <span>{tr(lang, "To", "ถึง")}</span>
            <select
              value={toSeason}
              onChange={(e) => setToSeason(e.target.value)}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums focus:border-[var(--brand)] focus:outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {seasonOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Latest Season Pulse Banner */}
      {latestRow && (
        <section className="card-elevated p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: accentText }}
                >
                  {tr(lang, "Latest Season Pulse", "ชีพจรฤดูกาลล่าสุด")}
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                  style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text)" }}
                >
                  {latestRow.season}
                </span>
                {latestRow.rank !== null && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                    style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand-text)" }}
                  >
                    {tr(lang, `Rank #${latestRow.rank}`, `อันดับ #${latestRow.rank}`)}
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="font-display text-3xl font-bold tabular-nums text-[var(--text)]">
                  {formatInt(latestRow.w)}W–{formatInt(latestRow.d)}D–{formatInt(latestRow.l)}L
                </span>
                <span className="text-sm font-semibold tabular-nums text-[var(--text-secondary)]">
                  ({formatInt(latestRow.mp)} {tr(lang, "MP", "นัด")} ·{" "}
                  {formatPercent(latestRow.winPct)} {tr(lang, "Win%", "ชนะ%")})
                </span>
              </div>
            </div>

            {/* Last 5 form chips */}
            <div className="flex flex-col items-start gap-1.5 sm:items-end">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {tr(lang, "Last 5 Form", "ฟอร์ม 5 นัดล่าสุด")}
              </span>
              <div className="flex items-center gap-1.5">
                {last5.length > 0 ? (
                  last5.map((f) => {
                    const st = getResultStyles(f.res);
                    return (
                      <span
                        key={f.id}
                        title={`${f.opp} (${f.score})`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold tabular-nums"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">—</span>
                )}
              </div>
            </div>
          </div>

          {/* Win / Draw / Loss Progress Bar */}
          <div className="mt-4">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
              <div
                style={{ width: `${winBarPct}%`, backgroundColor: "var(--success-fill)" }}
                title={`W: ${formatPercent(winBarPct)}`}
              />
              <div
                style={{ width: `${drawBarPct}%`, backgroundColor: "var(--warning-fill)" }}
                title={`D: ${formatPercent(drawBarPct)}`}
              />
              <div
                style={{ width: `${lossBarPct}%`, backgroundColor: "var(--danger-fill)" }}
                title={`L: ${formatPercent(lossBarPct)}`}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums text-[var(--text-muted)]">
              <span>
                {tr(lang, "Win", "ชนะ")}: {formatPercent(winBarPct)} ·{" "}
                {tr(lang, "Draw", "เสมอ")}: {formatPercent(drawBarPct)} ·{" "}
                {tr(lang, "Loss", "แพ้")}: {formatPercent(lossBarPct)}
              </span>
              <Link
                href={`/${slug}/season/`}
                className="font-semibold hover:underline"
                style={{ color: accentText }}
              >
                {tr(lang, "Open full season detail →", "ดูรายละเอียดเต็มฤดูกาล →")}
              </Link>
            </div>
          </div>

          {/* Pulse Quick Metrics Row */}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4" style={{ borderColor: "var(--border-light)" }}>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {tr(lang, "Points / Match", "คะแนน/นัด")}
              </div>
              <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--text)]">
                {formatDecimal(latestRow.ppg)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {tr(lang, "Goal Difference", "ผลต่างประตู")}
              </div>
              <div
                className="mt-0.5 font-display text-xl font-bold tabular-nums"
                style={{
                  color:
                    latestRow.gd > 0
                      ? "var(--success)"
                      : latestRow.gd < 0
                        ? "var(--danger)"
                        : "var(--text)",
                }}
              >
                {formatSignedInt(latestRow.gd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {tr(lang, "Clean Sheets", "คลีนชีต")}
              </div>
              <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--text)]">
                {formatInt(latestCs)}{" "}
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  ({formatPercent(latestCsPct)})
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {tr(lang, "Goals / MP", "ประตูได้/นัด")}
              </div>
              <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-[var(--text)]">
                {formatDecimal(latestGoalsPerMp)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 8 KPI Cards with vs-prev-season delta & era average */}
      {latestRow && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label={tr(lang, "Points", "คะแนนรวม")}
            title={latestRow.season}
            value={formatInt(latestRow.pts)}
            subtitle={deltaIntSub(latestRow.pts, prevRow?.pts, eraAvgs.pts)}
            accentColor={accent}
          />
          <KpiCard
            label={tr(lang, "Points Per Game", "แต้มเฉลี่ยต่อนัด")}
            title={tr(lang, "Season Pace", "สปีดเก็บแต้ม")}
            value={formatDecimal(latestRow.ppg)}
            subtitle={deltaDecSub(latestRow.ppg, prevRow?.ppg, eraAvgs.ppg)}
            accentColor="var(--info)"
          />
          <KpiCard
            label={tr(lang, "Goals For (GF)", "ประตูที่ทำได้")}
            title={tr(lang, "Attack Output", "ผลผลิตเกมรุก")}
            value={formatInt(latestRow.gf)}
            subtitle={deltaIntSub(latestRow.gf, prevRow?.gf, eraAvgs.gf)}
            accentColor="var(--success)"
          />
          <KpiCard
            label={tr(lang, "Goals Against (GA)", "ประตูที่เสีย")}
            title={tr(lang, "Defensive Record", "สถิติการเสียประตู")}
            value={formatInt(latestRow.ga)}
            subtitle={deltaIntSub(latestRow.ga, prevRow?.ga, eraAvgs.ga)}
            accentColor="var(--danger)"
          />
          <KpiCard
            label={tr(lang, "Goal Difference", "ผลต่างประตูได้-เสีย")}
            title={tr(lang, "Net Margin", "ส่วนต่างสุทธิ")}
            value={formatSignedInt(latestRow.gd)}
            subtitle={deltaIntSub(latestRow.gd, prevRow?.gd, eraAvgs.gd)}
            accentColor={latestRow.gd >= 0 ? "var(--success)" : "var(--danger)"}
          />
          <KpiCard
            label={tr(lang, "Expected Goals (xG)", "ค่า xG เกมรุก")}
            title={tr(lang, "Chance Quality", "คุณภาพโอกาสยิง")}
            value={formatDecimal(latestRow.xg)}
            subtitle={deltaDecSub(latestRow.xg, prevRow?.xg, eraAvgs.xg)}
            accentColor="var(--brand)"
          />
          <KpiCard
            label={tr(lang, "Expected GA (xGA)", "ค่า xGA เกมรับ")}
            title={tr(lang, "Chances Conceded", "โอกาสที่เปิดให้คู่แข่ง")}
            value={formatDecimal(latestRow.xga)}
            subtitle={deltaDecSub(latestRow.xga, prevRow?.xga, eraAvgs.xga)}
            accentColor="var(--warning)"
          />
          <KpiCard
            label={tr(lang, "Clean Sheets", "คลีนชีต")}
            title={formatPercent(latestCsPct)}
            value={formatInt(latestCs)}
            subtitle={deltaIntSub(latestCs, prevRow?.cleanSheets, eraAvgs.cs)}
            accentColor="var(--info)"
          />
        </section>
      )}

      {/* 4 Multi-Season Trajectory Charts wrapped in ChartFrame */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartFrame
          title={tr(lang, "Attack Trajectory (GF & xG)", "แนวโน้มเกมรุก (ประตูได้ & xG)")}
          subtitle={tr(
            lang,
            "Goals scored vs Expected Goals across selected seasons",
            "เปรียบเทียบประตูที่ทำได้จริงกับค่า xG รายฤดูกาล"
          )}
          exportName={`${slug}-overview-attack`}
          minHeight={290}
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" padding={{ left: 16, right: 16 }} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [name === "GF" ? formatInt(num) : formatDecimal(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="gf" name="GF" fill={accent} radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Line
                  type="monotone"
                  dataKey="xg"
                  name="xG"
                  stroke="var(--info)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        <ChartFrame
          title={tr(lang, "Defense Trajectory (GA & xGA)", "แนวโน้มเกมรับ (ประตูเสีย & xGA)")}
          subtitle={tr(
            lang,
            "Goals conceded vs Expected Goals Against per season",
            "เปรียบเทียบประตูที่เสียจริงกับค่า xGA รายฤดูกาล"
          )}
          exportName={`${slug}-overview-defense`}
          minHeight={290}
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" padding={{ left: 16, right: 16 }} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [name === "GA" ? formatInt(num) : formatDecimal(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar
                  dataKey="ga"
                  name="GA"
                  fill="var(--danger)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={28}
                  fillOpacity={0.82}
                />
                <Line
                  type="monotone"
                  dataKey="xga"
                  name="xGA"
                  stroke="var(--warning)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        <ChartFrame
          title={tr(lang, "Points Trend (Pts & xPts)", "แนวโน้มคะแนนสะสม (Pts & xPts)")}
          subtitle={tr(
            lang,
            "Actual points earned alongside Expected Points across seasons",
            "คะแนนจริงเทียบกับคะแนนคาดหวัง (xPts) ในแต่ละฤดูกาล"
          )}
          exportName={`${slug}-overview-points`}
          minHeight={290}
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                <defs>
                  <linearGradient id="ptsFillGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accent} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={accent} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" padding={{ left: 16, right: 16 }} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [name === "Pts" ? formatInt(num) : formatDecimal(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area
                  type="monotone"
                  dataKey="pts"
                  name="Pts"
                  stroke={accent}
                  strokeWidth={2.5}
                  fill="url(#ptsFillGrad)"
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="xpts"
                  name="xPts"
                  stroke="var(--chart-neutral)"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 3 }}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        <ChartFrame
          title={tr(lang, "Win & Clean Sheet Rates", "อัตราชนะ & คลีนชีต (%)")}
          subtitle={tr(
            lang,
            "Seasonal win percentage and clean sheet rate (%)",
            "เปอร์เซ็นต์การคว้าชัยชนะและเก็บคลีนชีตในแต่ละฤดูกาล"
          )}
          exportName={`${slug}-overview-rates`}
          minHeight={290}
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" padding={{ left: 16, right: 16 }} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [formatPercent(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line
                  type="monotone"
                  dataKey="winPct"
                  name={tr(lang, "Win %", "ชนะ %")}
                  stroke="var(--success)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="csPct"
                  name={tr(lang, "Clean Sheet %", "คลีนชีต %")}
                  stroke="var(--info)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>
      </section>

      {/* 20-Column Season-by-Season Stats Table */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Season-by-Season Stats", "สถิติรายฤดูกาลแบบละเอียด")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                `20-column archive (${getCompLabel(compGroup, lang)}) · All decimals formatted strictly to 2 places`,
                `ตารางสถิติ 20 คอลัมน์ (${getCompLabel(compGroup, lang)}) · ทศนิยม 2 ตำแหน่งทุกตัวเลข`
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <th className="sticky left-0 z-10 bg-[var(--bg-secondary)] px-3.5 py-2.5">
                  {tr(lang, "Season", "ฤดูกาล")}
                </th>
                <th className="px-2.5 py-2.5">{tr(lang, "Comp", "รายการ")}</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "Rk", "อันดับ")}</th>
                <th className="px-2.5 py-2.5 text-right">MP</th>
                <th className="px-2.5 py-2.5 text-right">W</th>
                <th className="px-2.5 py-2.5 text-right">D</th>
                <th className="px-2.5 py-2.5 text-right">L</th>
                <th className="px-2.5 py-2.5 text-right">GF</th>
                <th className="px-2.5 py-2.5 text-right">GA</th>
                <th className="px-2.5 py-2.5 text-right">GD</th>
                <th className="px-2.5 py-2.5 text-right">Pts</th>
                <th className="px-2.5 py-2.5 text-right">PPG</th>
                <th className="px-2.5 py-2.5 text-right">Win%</th>
                <th className="px-2.5 py-2.5 text-right">xG</th>
                <th className="px-2.5 py-2.5 text-right">xGA</th>
                <th className="px-2.5 py-2.5 text-right">xGD</th>
                <th className="px-2.5 py-2.5 text-right">xPts</th>
                <th className="px-2.5 py-2.5 text-right">Poss%</th>
                <th className="px-2.5 py-2.5 text-right">CS</th>
                <th className="px-3.5 py-2.5 text-right">CS%</th>
              </tr>
            </thead>
            <tbody>
              {[...eraRows].reverse().map((row) => {
                const csPct =
                  row.cleanSheetPct ??
                  (typeof row.cleanSheets === "number" && row.mp > 0
                    ? (row.cleanSheets / row.mp) * 100
                    : null);
                return (
                  <tr
                    key={`${row.season}-${row.compGroup}`}
                    className="border-b transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="sticky left-0 z-10 bg-[var(--surface)] px-3.5 py-2.5 font-semibold text-[var(--text)]">
                      <Link
                        href={`/${slug}/season/?season=${encodeURIComponent(row.season)}`}
                        className="hover:underline"
                        style={{ color: accentText }}
                      >
                        {row.season}
                      </Link>
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                      {getCompLabel(row.compGroup, lang, true)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold text-[var(--text)]">
                      {row.rank !== null ? formatInt(row.rank) : "—"}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(row.mp)}</td>
                    <td className="px-2.5 py-2.5 text-right font-medium text-[var(--success-text)]">
                      {formatInt(row.w)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--warning-text)]">
                      {formatInt(row.d)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--danger-text)]">
                      {formatInt(row.l)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(row.gf)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(row.ga)}</td>
                    <td
                      className="px-2.5 py-2.5 text-right font-semibold"
                      style={{
                        color:
                          row.gd > 0
                            ? "var(--success)"
                            : row.gd < 0
                              ? "var(--danger)"
                              : "var(--text-secondary)",
                      }}
                    >
                      {formatSignedInt(row.gd)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-[var(--text)]">
                      {formatInt(row.pts)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold">
                      {formatDecimal(row.ppg)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatPercent(row.winPct)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(row.xg)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(row.xga)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatSignedDecimal(row.xgd)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(row.xpts)}</td>
                    <td className="px-2.5 py-2.5 text-right">
                      {row.possession !== null && row.possession !== undefined
                        ? formatPercent(row.possession)
                        : "—"}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(row.cleanSheets)}</td>
                    <td className="px-3.5 py-2.5 text-right">{formatPercent(csPct)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
