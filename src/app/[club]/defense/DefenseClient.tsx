"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame } from "@/components/ChartFrame";
import { useClubDossier } from "@/components/ClubShell";
import { KpiCard } from "@/components/KpiCard";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { getCompLabel } from "@/lib/competitions";
import {
  formatBkkDate,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import { useMatchUrlSync } from "@/app/[club]/_lib/useMatchUrlSync";
import { useAppStore } from "@/store/useAppStore";
import {
  computeLikeForLike,
  computeResultForMatch,
  computeSeasonPaceRankings,
  filterMatchesByComp,
  formatCountOrDecimal,
  formatSeasonShort,
  getClubAccent,
  getDefenseMetricForSeason,
  getMatchComp,
  getMatchSaves,
  getMatchSota,
  getPlayedMatches,
  getResultStyles,
  getSeasonRowsForComp,
  normalizeMetricMap,
  normalizePosGroup,
  normalizeSquadMap,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type DefensePaceMetric = "pts" | "ga" | "xga" | "shotsAgainst" | "sotAgainst" | "cs";
type ViewMode = "totals" | "perMatch";

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

export function DefenseClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const defenseMap = useMemo(
    () => normalizeMetricMap(dossier?.defense),
    [dossier?.defense]
  );

  const seasons = useMemo(() => {
    const set = new Set<string>([
      ...seasonRows.map((r) => r.season),
      ...Object.keys(defenseMap),
    ]);
    return sortSeasonsDesc(Array.from(set));
  }, [defenseMap, seasonRows]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("totals");
  const [paceN, setPaceN] = useState<number>(15);
  const [paceMetric, setPaceMetric] = useState<DefensePaceMetric>("ga");
  const { activeMatchId, openMatch, closeMatch } = useMatchUrlSync();

  useEffect(() => {
    if (seasons.length === 0) return;
    setSelectedSeason(seasons[0]);
  }, [slug, seasons]);

  const compMatches = useMemo(
    () => filterMatchesByComp(dossier?.matches || [], compGroup),
    [compGroup, dossier?.matches]
  );

  const seasonMatches = useMemo(
    () =>
      getPlayedMatches(compMatches)
        .filter((m) => m.season === selectedSeason)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [compMatches, selectedSeason]
  );

  useEffect(() => {
    if (seasonMatches.length > 0 && paceN > seasonMatches.length) {
      setPaceN(Math.max(1, seasonMatches.length));
    }
  }, [paceN, seasonMatches.length]);

  const seasonRow = useMemo(
    () => seasonRows.find((r) => r.season === selectedSeason) ?? null,
    [seasonRows, selectedSeason]
  );
  const defRow = useMemo(
    () => (dossier && selectedSeason ? getDefenseMetricForSeason(dossier, selectedSeason) : null),
    [dossier, selectedSeason]
  );

  const stats = useMemo(() => {
    const mp = seasonRow?.mp ?? seasonMatches.length;
    const ga = defRow?.ga ?? seasonRow?.ga ?? seasonMatches.reduce((a, m) => a + (m.ga ?? 0), 0);
    const xga = defRow?.xga ?? seasonRow?.xga ?? null;
    // Goals prevented = xGA - GA (positive means keeper/defense conceded fewer than expected)
    const prevented = xga !== null ? xga - ga : null;
    const cs =
      defRow?.cleanSheets ??
      seasonRow?.cleanSheets ??
      seasonMatches.filter((m) => (m.ga ?? 0) === 0).length;
    const csPct =
      defRow?.cleanSheetPct ??
      seasonRow?.cleanSheetPct ??
      (mp > 0 ? (cs / mp) * 100 : 0);

    let shaSum = 0;
    let shaCount = 0;
    for (const m of seasonMatches) {
      if (typeof m.shotsAgainst === "number") {
        shaSum += m.shotsAgainst;
        shaCount += 1;
      }
    }
    const shaPer90 =
      defRow?.shotsAgainstPer90 ?? (shaCount > 0 ? shaSum / shaCount : null);
    const totalSha =
      shaCount === mp && shaCount > 0
        ? shaSum
        : shaPer90 !== null && mp > 0
          ? Math.round(shaPer90 * mp)
          : shaCount > 0
            ? shaSum
            : null;

    return {
      mp,
      ga,
      gaPerMatch: defRow?.gaPer90 ?? (mp > 0 ? ga / mp : null),
      xga,
      xgaPerMatch: defRow?.xgaPer90 ?? (xga !== null && mp > 0 ? xga / mp : null),
      prevented,
      cs,
      csPct,
      totalSha,
      shaPer90,
      savePct: defRow?.savePct ?? null,
    };
  }, [defRow, seasonMatches, seasonRow]);

  // Pace rankings — for GA/xGA/ShA/SoTA lower is better; for Pts/CS higher is better
  const paceRankings = useMemo(() => {
    const raw = computeSeasonPaceRankings(compMatches, paceN);
    const lowerBetter =
      paceMetric === "ga" ||
      paceMetric === "xga" ||
      paceMetric === "shotsAgainst" ||
      paceMetric === "sotAgainst";
    return [...raw].sort((a, b) => {
      const va = a[paceMetric];
      const vb = b[paceMetric];
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return lowerBetter ? va - vb : vb - va;
    });
  }, [compMatches, paceMetric, paceN]);

  const prevSeason = useMemo(() => {
    const idx = seasons.indexOf(selectedSeason);
    return idx >= 0 && idx + 1 < seasons.length ? seasons[idx + 1] : null;
  }, [seasons, selectedSeason]);

  const likeForLike = useMemo(
    () => computeLikeForLike(compMatches, selectedSeason, prevSeason),
    [compMatches, prevSeason, selectedSeason]
  );

  // Multi-season defense chart series
  const multiSeasonChart = useMemo(() => {
    return seasonRows.map((r) => {
      const d = defenseMap[r.season];
      const ga = d?.ga ?? r.ga;
      const xga = d?.xga ?? r.xga ?? null;
      const prevented = xga !== null ? Number((xga - ga).toFixed(2)) : null;
      const csPct =
        d?.cleanSheetPct ??
        r.cleanSheetPct ??
        (r.mp > 0 && typeof r.cleanSheets === "number"
          ? (r.cleanSheets / r.mp) * 100
          : null);
      return {
        season: r.season,
        label: formatSeasonShort(r.season),
        ga,
        xga: xga !== null ? Number(xga.toFixed(2)) : null,
        prevented,
        csPct: csPct !== null ? Number(csPct.toFixed(2)) : null,
        savePct:
          typeof d?.savePct === "number" ? Number(d.savePct.toFixed(2)) : null,
      };
    });
  }, [defenseMap, seasonRows]);

  // Goalkeepers from squad
  const goalkeepers = useMemo(() => {
    if (!dossier) return [];
    const squadMap = normalizeSquadMap(dossier.squad, dossier.latestSeason);
    const list =
      squadMap[selectedSeason] ||
      squadMap[dossier.latestSeason] ||
      Object.values(squadMap)[0] ||
      [];
    return list
      .filter((p) => normalizePosGroup(p.position) === "GK")
      .sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0));
  }, [dossier, selectedSeason]);

  const accent = getClubAccent(dossier?.club, theme);

  if (!dossier || seasons.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No defensive data available.", "ไม่มีข้อมูลเกมรับ")}
      </div>
    );
  }

  const maxSlider = Math.max(5, Math.min(38, seasonMatches.length || 38));

  return (
    <div className="space-y-6">
      {/* Season & Totals/Per-Match Bar */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
          <span>{tr(lang, "Season", "ฤดูกาล")}</span>
          <select
            value={selectedSeason}
            onChange={(e) => setSelectedSeason(e.target.value)}
            className="rounded-lg border px-3 py-1.5 text-xs font-bold tabular-nums focus:border-[var(--brand)] focus:outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <div
          className="inline-flex rounded-full border p-0.5"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}
        >
          {(["totals", "perMatch"] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className="rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
              style={
                viewMode === mode
                  ? { backgroundColor: accent, color: "#ffffff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              {mode === "totals"
                ? tr(lang, "Totals", "รวมทั้งฤดูกาล")
                : tr(lang, "Per match", "เฉลี่ยต่อนัด")}
            </button>
          ))}
        </div>
      </div>

      {/* 6 Defensive KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label={tr(lang, "Goals Against", "ประตูที่เสีย")}
          title={viewMode === "totals" ? "Season GA" : "GA / Match"}
          value={
            viewMode === "totals"
              ? formatInt(stats.ga)
              : formatDecimal(stats.gaPerMatch)
          }
          subtitle={`${formatInt(stats.mp)} ${tr(lang, "MP", "นัด")}`}
          accentColor="var(--danger)"
        />
        <KpiCard
          label="Expected GA (xGA)"
          title={viewMode === "totals" ? "Season xGA" : "xGA / Match"}
          value={
            viewMode === "totals"
              ? formatDecimal(stats.xga)
              : formatDecimal(stats.xgaPerMatch)
          }
          subtitle={tr(lang, "Chances conceded", "โอกาสที่ถูกยิง")}
          accentColor="var(--warning)"
        />
        <KpiCard
          label={tr(lang, "Goals Prevented", "ป้องกันประตู (xGA−GA)")}
          title={tr(lang, "xGA minus GA", "ส่วนต่างเกมรับ")}
          value={formatSignedDecimal(stats.prevented)}
          subtitle={
            stats.prevented !== null && stats.prevented >= 0
              ? tr(lang, "Outperforming xGA", "เหนียวกว่าค่าเฉลี่ย")
              : tr(lang, "Conceding above xGA", "เสียประตูมากกว่า xGA")
          }
          accentColor={
            stats.prevented !== null && stats.prevented >= 0 ? "var(--success)" : "var(--danger)"
          }
        />
        <KpiCard
          label={tr(lang, "Clean Sheets", "คลีนชีต")}
          title={formatPercent(stats.csPct)}
          value={formatInt(stats.cs)}
          subtitle={tr(lang, "Shutouts kept", "เกมไม่เสียประตู")}
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Shots Against", "ถูกยิงทั้งหมด")}
          title={viewMode === "totals" ? tr(lang, "Total ShA", "ถูกยิงรวม") : "ShA / 90"}
          value={
            viewMode === "totals"
              ? formatInt(stats.totalSha)
              : formatDecimal(stats.shaPer90)
          }
          subtitle={
            defRow?.sotAgainstPer90 !== undefined && defRow?.sotAgainstPer90 !== null
              ? `SoTA/90: ${formatDecimal(defRow.sotAgainstPer90)}`
              : "—"
          }
          accentColor="var(--chart-neutral)"
        />
        <KpiCard
          label={tr(lang, "Save %", "อัตราเซฟ %")}
          title={tr(lang, "Shot-Stopping", "ประสิทธิภาพผู้รักษาประตู")}
          value={formatPercent(stats.savePct)}
          subtitle={
            defRow?.ppda !== undefined && defRow?.ppda !== null
              ? `PPDA: ${formatDecimal(defRow.ppda)}`
              : "—"
          }
          accentColor={accent}
        />
      </section>

      {/* Season Pace Comparator (Defense) */}
      <section className="card-surface p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Defensive Season Pace", "เทียบสปีดเกมรับรายฤดูกาล")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                `Rankings after the first ${paceN} matches (lower is better for GA/xGA/ShA/SoTA)`,
                `จัดอันดับหลังผ่าน ${paceN} นัดแรก (ค่าน้อยกว่าดีกว่าสำหรับ GA/xGA/ShA/SoTA)`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
              <span>
                {tr(lang, "First", "ผ่าน")} {formatInt(paceN)} {tr(lang, "games", "นัด")}
              </span>
              <input
                type="range"
                min={1}
                max={maxSlider}
                value={Math.min(paceN, maxSlider)}
                onChange={(e) => setPaceN(Number(e.target.value))}
                className="w-28 accent-[var(--brand)] cursor-pointer"
              />
            </label>

            <div className="inline-flex flex-wrap rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
              {(
                [
                  { id: "pts", label: "Pts" },
                  { id: "ga", label: "GA" },
                  { id: "xga", label: "xGA" },
                  { id: "shotsAgainst", label: "ShA" },
                  { id: "sotAgainst", label: "SoTA" },
                  { id: "cs", label: "CS" },
                ] as Array<{ id: DefensePaceMetric; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaceMetric(m.id)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                  style={
                    paceMetric === m.id
                      ? { backgroundColor: accent, color: "#ffffff" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Start Ranking */}
          <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border-light)" }}>
            <div className="border-b px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}>
              {tr(lang, `Start Ranking (After ${paceN} Games)`, `อันดับเกมรับหลัง ${paceN} นัด`)}
            </div>
            <div className="max-h-[300px] overflow-auto" tabIndex={0} role="region" aria-label={tr(lang, "Defense start ranking table", "ตารางอันดับเกมรับ")}>
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]" style={{ borderColor: "var(--border-light)" }}>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">{tr(lang, "Season", "ฤดูกาล")}</th>
                    <th className="px-2 py-2 text-right">Pts</th>
                    <th className="px-2 py-2 text-right">GA</th>
                    <th className="px-2 py-2 text-right">xGA</th>
                    <th className="px-2 py-2 text-right">ShA</th>
                    <th className="px-2 py-2 text-right">SoTA</th>
                    <th className="px-3 py-2 text-right">CS</th>
                  </tr>
                </thead>
                <tbody>
                  {paceRankings.map((row, idx) => {
                    const isCurr = row.season === selectedSeason;
                    return (
                      <tr
                        key={row.season}
                        className="border-b"
                        style={{
                          borderColor: "var(--border-light)",
                          backgroundColor: isCurr ? "var(--brand-soft)" : undefined,
                        }}
                      >
                        <td className="px-3 py-2 font-semibold text-[var(--text-muted)]">
                          {formatInt(idx + 1)}
                        </td>
                        <td className="px-3 py-2 font-bold text-[var(--text)]">{row.season}</td>
                        <td className="px-2 py-2 text-right">{formatInt(row.pts)}</td>
                        <td className="px-2 py-2 text-right font-semibold">{formatInt(row.ga)}</td>
                        <td className="px-2 py-2 text-right">{formatDecimal(row.xga)}</td>
                        <td className="px-2 py-2 text-right">{formatInt(row.shotsAgainst)}</td>
                        <td className="px-2 py-2 text-right">{formatInt(row.sotAgainst)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-[var(--info-text)]">
                          {formatInt(row.cs)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Like-for-like Defensive Fixtures */}
          <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border-light)" }}>
            <div className="border-b px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}>
              {tr(
                lang,
                `Like-for-Like Fixtures (${selectedSeason} vs ${prevSeason || "—"})`,
                `เทียบคู่แข่งและสนามเดียวกัน (${selectedSeason} vs ${prevSeason || "—"})`
              )}
            </div>
            <div className="max-h-[300px] overflow-auto" tabIndex={0} role="region" aria-label={tr(lang, "Defense like-for-like fixtures table", "ตารางเทียบคู่แข่งเกมรับ")}>
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]" style={{ borderColor: "var(--border-light)" }}>
                    <th className="px-3 py-2">{tr(lang, "Opponent", "คู่แข่ง")}</th>
                    <th className="px-2 py-2">V</th>
                    <th className="px-2.5 py-2 text-center">{formatSeasonShort(selectedSeason)}</th>
                    <th className="px-2.5 py-2 text-center">{formatSeasonShort(prevSeason)}</th>
                    <th className="px-2.5 py-2 text-right">ΔGA</th>
                    <th className="px-3 py-2 text-right">ΔxGA</th>
                  </tr>
                </thead>
                <tbody>
                  {likeForLike.slice(0, 20).map((row) => (
                    <tr
                      key={row.key}
                      onClick={() => {
                        if (row.current.hasDetail) openMatch(row.current.id);
                      }}
                      className={`border-b transition-colors ${
                        row.current.hasDetail
                          ? "hover:bg-[var(--bg-secondary)] cursor-pointer"
                          : ""
                      }`}
                      style={{ borderColor: "var(--border-light)" }}
                    >
                      <td className="px-3 py-2 font-semibold text-[var(--text)]">
                        {lang === "th" && row.opponentNameTh ? row.opponentNameTh : row.opponentName}
                      </td>
                      <td className="px-2 py-2 text-[var(--text-muted)]">{row.venue}</td>
                      <td className="px-2.5 py-2 text-center font-semibold">
                        {formatInt(row.current.gf)}–{formatInt(row.current.ga)}
                      </td>
                      <td className="px-2.5 py-2 text-center text-[var(--text-muted)]">
                        {row.previous
                          ? `${formatInt(row.previous.gf)}–${formatInt(row.previous.ga)}`
                          : "—"}
                      </td>
                      <td
                        className="px-2.5 py-2 text-right font-bold"
                        style={{
                          color:
                            row.gaDelta !== null && row.gaDelta < 0
                              ? "var(--success)"
                              : row.gaDelta !== null && row.gaDelta > 0
                                ? "var(--danger)"
                                : "var(--text-muted)",
                        }}
                      >
                        {formatSignedInt(row.gaDelta)}
                      </td>
                      <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                        {formatSignedDecimal(row.xgaDelta)}
                      </td>
                    </tr>
                  ))}
                  {likeForLike.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[var(--text-muted)]">
                        {tr(lang, "No overlapping fixtures yet.", "ยังไม่มีคู่แข่งที่เทียบได้")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Defensive & Goalkeeping Charts */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartFrame
          title={tr(lang, "GA & xGA by Season", "ประตูเสีย & ค่า xGA รายฤดูกาล")}
          subtitle={tr(lang, "Conceded goals vs Expected GA", "ประตูที่เสียจริงเทียบค่า xGA")}
          exportName={`${slug}-defense-ga-xga`}
          minHeight={260}
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={multiSeasonChart} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [name === "GA" ? formatInt(num) : formatDecimal(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="ga" name="GA" fill="var(--danger)" fillOpacity={0.8} radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Line type="monotone" dataKey="xga" name="xGA" stroke="var(--warning)" strokeWidth={2.4} dot={{ r: 3 }} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        <ChartFrame
          title={tr(lang, "Goalkeeping by Season", "สถิติผู้รักษาประตูรายฤดูกาล")}
          subtitle={tr(lang, "Save % and Clean Sheet % trends", "แนวโน้มเปอร์เซ็นต์การเซฟและคลีนชีต")}
          exportName={`${slug}-defense-goalkeeping`}
          minHeight={260}
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={multiSeasonChart} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => [
                    formatPercent(typeof val === "number" ? val : null),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="savePct" name={tr(lang, "Save %", "เซฟ %")} stroke="var(--success)" strokeWidth={2.4} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="csPct" name={tr(lang, "Clean Sheet %", "คลีนชีต %")} stroke="var(--info)" strokeWidth={2.4} dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        <ChartFrame
          title={tr(lang, "Goals Prevented (PSxG / xGA−GA)", "จำนวนประตูที่ช่วยป้องกันได้")}
          subtitle={tr(lang, "Positive = fewer goals conceded than expected", "ค่าบวก = เสียประตูน้อยกว่าค่าคาดหวัง")}
          exportName={`${slug}-defense-prevented`}
          minHeight={260}
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={multiSeasonChart} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                <ReferenceLine y={0} stroke="var(--border)" />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => [
                    formatSignedDecimal(typeof val === "number" ? val : null),
                    name,
                  ]}
                />
                <Bar dataKey="prevented" name={tr(lang, "Prevented", "ป้องกันได้")} radius={[4, 4, 0, 0]} maxBarSize={24}>
                  {multiSeasonChart.map((entry) => (
                    <Cell
                      key={entry.season}
                      fill={
                        entry.prevented !== null && entry.prevented >= 0
                          ? "var(--success)"
                          : "var(--danger)"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>
      </section>

      {/* Goalkeeper Comparison Cards */}
      <section className="card-surface p-5">
        <div className="mb-4">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            {tr(lang, "Goalkeeper Comparison", "เปรียบเทียบผู้รักษาประตูในทีม")}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {selectedSeason} · {tr(lang, "Squad goalkeepers ordered by minutes played", "ผู้รักษาประตูเรียงตามนาทีที่ลงสนาม")}
          </p>
        </div>

        {goalkeepers.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            {tr(lang, "No goalkeeper squad records available for this season.", "ไม่มีข้อมูลผู้รักษาประตูในฤดูกาลนี้")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {goalkeepers.map((gk) => (
              <div
                key={gk.id}
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-base font-bold text-[var(--text)]">
                      {gk.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {gk.nationality || "—"} · {tr(lang, "Age", "อายุ")} {formatInt(gk.age)}
                      {gk.number ? ` · #${formatInt(gk.number)}` : ""}
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: "var(--info-soft)", color: "var(--info-text)" }}
                  >
                    GK
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-xs tabular-nums" style={{ borderColor: "var(--border)" }}>
                  <div>
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Apps</div>
                    <div className="font-bold text-[var(--text)]">{formatInt(gk.appearances)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Min</div>
                    <div className="font-bold text-[var(--text)]">{formatInt(gk.minutes)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Pass%</div>
                    <div className="font-bold text-[var(--text)]">{formatPercent(gk.passPct)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Goalkeeper Matchlog Browser */}
      <section className="card-surface overflow-hidden">
        <div className="border-b px-5 py-4" style={{ borderColor: "var(--border-light)" }}>
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            {tr(lang, "Goalkeeper Matchlog Browser", "บันทึกเกมรับและผู้รักษาประตูรายนัด")}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {selectedSeason} · {tr(lang, "Click any row to open Match Center", "คลิกที่แถวเพื่อเปิดศูนย์ข้อมูลแมตช์")}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
              >
                <th className="px-3 py-2.5">{tr(lang, "Date", "วันที่")}</th>
                <th className="px-2.5 py-2.5">{tr(lang, "Comp", "รายการ")}</th>
                <th className="px-2 py-2.5">V</th>
                <th className="px-3 py-2.5">{tr(lang, "Opponent", "คู่แข่ง")}</th>
                <th className="px-2.5 py-2.5 text-center">{tr(lang, "Res", "ผล")}</th>
                <th className="px-2.5 py-2.5 text-right">GA</th>
                <th className="px-2.5 py-2.5 text-right">xGA</th>
                <th className="px-2.5 py-2.5 text-right">xGA−GA</th>
                <th className="px-2.5 py-2.5 text-right">ShA</th>
                <th className="px-2.5 py-2.5 text-right">SoTA</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "Saves", "เซฟ")}</th>
                <th className="px-3 py-2.5 text-right">CS</th>
              </tr>
            </thead>
            <tbody>
              {[...seasonMatches].reverse().map((m: ExtendedClubMatchRow) => {
                const res = computeResultForMatch(m);
                const st = getResultStyles(res);
                const sota = getMatchSota(m);
                const saves = getMatchSaves(m);
                const prevDiff =
                  m.ga !== null && typeof m.xga === "number" ? m.xga - m.ga : null;
                const isCs = m.ga === 0;
                return (
                  <tr
                    key={m.id}
                    onClick={() => {
                      if (m.hasDetail) openMatch(m.id);
                    }}
                    className={`border-b transition-colors ${
                      m.hasDetail
                        ? "hover:bg-[var(--bg-secondary)] cursor-pointer"
                        : ""
                    }`}
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="px-3 py-2.5 text-[var(--text-muted)]">
                      {formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                      {getCompLabel(getMatchComp(m), lang, true)}
                    </td>
                    <td className="px-2 py-2.5 text-[var(--text-muted)]">{m.venue}</td>
                    <td className="px-3 py-2.5 font-semibold text-[var(--text)]">
                      {lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName}
                    </td>
                    <td className="px-2.5 py-2.5 text-center">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold">{formatInt(m.ga)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(m.xga)}</td>
                    <td
                      className="px-2.5 py-2.5 text-right font-semibold"
                      style={{
                        color:
                          prevDiff !== null && prevDiff >= 0
                            ? "var(--success)"
                            : prevDiff !== null
                              ? "var(--danger)"
                              : "var(--text-muted)",
                      }}
                    >
                      {formatSignedDecimal(prevDiff)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatCountOrDecimal(m.shotsAgainst)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(sota)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(saves)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {isCs ? (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: "var(--info-soft)", color: "var(--info-text)" }}
                        >
                          CS
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={seasonMatches.filter((m) => m.hasDetail).map((m) => m.id)}
        onSelectMatch={openMatch}
        onClose={closeMatch}
      />
    </div>
  );
}
