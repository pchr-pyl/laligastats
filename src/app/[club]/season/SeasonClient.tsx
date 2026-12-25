"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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
  formatSignedInt,
} from "@/lib/format";
import { useMatchUrlSync } from "@/app/[club]/_lib/useMatchUrlSync";
import { useAppStore } from "@/store/useAppStore";
import {
  computeResultForMatch,
  computeSplitFromMatches,
  filterMatchesByComp,
  formatCountOrDecimal,
  getClubAccent,
  getMatchComp,
  getMatchSaves,
  getMatchSota,
  getPlayedMatches,
  getResultStyles,
  getSeasonRowsForComp,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
  type SplitSummary,
} from "@/app/[club]/_lib/clubHelpers";

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

function SplitCard({
  title,
  split,
  accent,
  lang,
}: {
  title: string;
  split: SplitSummary;
  accent: string;
  lang: "en" | "th";
}) {
  const winW = split.mp > 0 ? (split.w / split.mp) * 100 : 0;
  const drawW = split.mp > 0 ? (split.d / split.mp) * 100 : 0;
  const lossW = split.mp > 0 ? (split.l / split.mp) * 100 : 0;

  return (
    <div
      className="card-surface p-5"
      style={{ borderTopWidth: "3px", borderTopColor: accent }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-[var(--text)]">{title}</h2>
        <span className="font-display text-xl font-bold tabular-nums text-[var(--text)]">
          {formatDecimal(split.ppg)}{" "}
          <span className="text-xs font-normal text-[var(--text-muted)]">PPG</span>
        </span>
      </div>

      <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
        <div style={{ width: `${winW}%`, backgroundColor: "var(--success-fill)" }} />
        <div style={{ width: `${drawW}%`, backgroundColor: "var(--warning-fill)" }} />
        <div style={{ width: `${lossW}%`, backgroundColor: "var(--danger-fill)" }} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 text-xs tabular-nums sm:grid-cols-6">
        <div>
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">MP</div>
          <div className="mt-0.5 font-bold text-[var(--text)]">{formatInt(split.mp)}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">W-D-L</div>
          <div className="mt-0.5 font-bold text-[var(--text)]">
            {formatInt(split.w)}-{formatInt(split.d)}-{formatInt(split.l)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">GF:GA</div>
          <div className="mt-0.5 font-bold text-[var(--text)]">
            {formatInt(split.gf)}:{formatInt(split.ga)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">GD</div>
          <div
            className="mt-0.5 font-bold"
            style={{
              color:
                split.gd > 0
                  ? "var(--success)"
                  : split.gd < 0
                    ? "var(--danger)"
                    : "var(--text)",
            }}
          >
            {formatSignedInt(split.gd)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
            {tr(lang, "Win%", "ชนะ%")}
          </div>
          <div className="mt-0.5 font-bold text-[var(--text)]">
            {formatPercent(split.winPct)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">xG / xGA</div>
          <div className="mt-0.5 font-bold text-[var(--text)]">
            {formatDecimal(split.xg)} / {formatDecimal(split.xga)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SeasonClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const seasons = useMemo(() => {
    const set = new Set<string>(seasonRows.map((r) => r.season));
    for (const m of filterMatchesByComp(dossier?.matches || [], compGroup)) {
      set.add(m.season);
    }
    return sortSeasonsDesc(Array.from(set));
  }, [compGroup, dossier?.matches, seasonRows]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const { activeMatchId, openMatch, closeMatch } = useMatchUrlSync();

  useEffect(() => {
    if (seasons.length === 0) return;
    let querySeason = "";
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      querySeason = sp.get("season") || "";
    }
    if (querySeason && seasons.includes(querySeason)) {
      setSelectedSeason(querySeason);
    } else {
      setSelectedSeason(seasons[0]);
    }
  }, [slug, seasons]);

  const seasonRow = useMemo(
    () => seasonRows.find((r) => r.season === selectedSeason) ?? null,
    [seasonRows, selectedSeason]
  );

  const seasonMatches = useMemo(() => {
    if (!dossier || !selectedSeason) return [] as ExtendedClubMatchRow[];
    return getPlayedMatches(filterMatchesByComp(dossier.matches || [], compGroup))
      .filter((m) => m.season === selectedSeason)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [compGroup, dossier, selectedSeason]);

  const homeSplit = useMemo(
    () => computeSplitFromMatches(seasonMatches.filter((m) => m.venue === "H")),
    [seasonMatches]
  );
  const awaySplit = useMemo(
    () => computeSplitFromMatches(seasonMatches.filter((m) => m.venue === "A")),
    [seasonMatches]
  );
  const overallSplit = useMemo(() => computeSplitFromMatches(seasonMatches), [seasonMatches]);

  const matchChartSeries = useMemo(() => {
    let cumGd = 0;
    return seasonMatches.map((m, i) => {
      const gf = m.gf ?? 0;
      const ga = m.ga ?? 0;
      cumGd += gf - ga;
      const sota = getMatchSota(m);
      const saves = getMatchSaves(m);
      return {
        idx: i + 1,
        label: m.matchweek ? `MW${m.matchweek}` : `M${i + 1}`,
        opponent: m.opponentName,
        gf,
        ga,
        cumGd,
        xg: typeof m.xg === "number" ? Number(m.xg.toFixed(2)) : null,
        xga: typeof m.xga === "number" ? Number(m.xga.toFixed(2)) : null,
        shots: typeof m.shots === "number" ? m.shots : null,
        shotsAgainst: typeof m.shotsAgainst === "number" ? m.shotsAgainst : null,
        sota: sota !== null ? sota : typeof m.shotsAgainst === "number" ? m.shotsAgainst : null,
        saves: saves !== null ? saves : null,
        poss: typeof m.possession === "number" ? Number(m.possession.toFixed(2)) : null,
      };
    });
  }, [seasonMatches]);

  const hasExactSota = useMemo(
    () => seasonMatches.some((m) => getMatchSota(m) !== null),
    [seasonMatches]
  );
  const hasMatchShots = useMemo(
    () => seasonMatches.some((m) => typeof m.shots === "number" || typeof m.shotsAgainst === "number"),
    [seasonMatches]
  );
  const hasMatchPoss = useMemo(
    () => seasonMatches.some((m) => typeof m.possession === "number"),
    [seasonMatches]
  );

  const accent = getClubAccent(dossier?.club, theme);

  if (!dossier || seasons.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No season detail available for this filter.", "ไม่มีข้อมูลฤดูกาลสำหรับตัวกรองนี้")}
      </div>
    );
  }

  const mp = seasonRow?.mp ?? overallSplit.mp;
  const w = seasonRow?.w ?? overallSplit.w;
  const d = seasonRow?.d ?? overallSplit.d;
  const l = seasonRow?.l ?? overallSplit.l;
  const pts = seasonRow?.pts ?? overallSplit.pts;
  const ppg = seasonRow?.ppg ?? overallSplit.ppg;
  const gf = seasonRow?.gf ?? overallSplit.gf;
  const ga = seasonRow?.ga ?? overallSplit.ga;
  const gd = seasonRow?.gd ?? overallSplit.gd;
  const xg = seasonRow?.xg ?? overallSplit.xg;
  const xga = seasonRow?.xga ?? overallSplit.xga;
  const winPct = seasonRow?.winPct ?? overallSplit.winPct;
  const cs = seasonRow?.cleanSheets ?? overallSplit.cleanSheets;
  const csPct =
    seasonRow?.cleanSheetPct ?? (mp > 0 ? (cs / mp) * 100 : 0);

  return (
    <div className="space-y-6">
      {/* Season Headline Strip */}
      <section className="card-elevated flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <span>{tr(lang, "Season", "ฤดูกาล")}</span>
            <select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="rounded-xl border px-3 py-2 text-sm font-bold tabular-nums focus:border-[var(--brand)] focus:outline-none cursor-pointer"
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

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {seasonRow?.rank !== null && seasonRow?.rank !== undefined && (
              <span
                className="rounded-full px-3 py-1 font-bold tabular-nums"
                style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand-text)" }}
              >
                {tr(lang, `Finish #${seasonRow.rank}`, `อันดับ #${seasonRow.rank}`)}
              </span>
            )}
            <span
              className="rounded-full px-3 py-1 font-semibold tabular-nums"
              style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text)" }}
            >
              {formatInt(w)}W–{formatInt(d)}D–{formatInt(l)}L
            </span>
            {seasonRow?.manager && (
              <span className="text-[var(--text-secondary)]">
                {tr(lang, "Manager", "กุนซือ")}:{" "}
                <strong className="text-[var(--text)]">{seasonRow.manager}</strong>
              </span>
            )}
            {seasonRow?.topScorer && (
              <span className="text-[var(--text-secondary)]">
                {tr(lang, "Top Scorer", "ดาวซัลโว")}:{" "}
                <strong className="text-[var(--text)]">
                  {seasonRow.topScorer}
                  {typeof seasonRow.topScorerGoals === "number"
                    ? ` (${formatInt(seasonRow.topScorerGoals)})`
                    : ""}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="text-right tabular-nums">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {getCompLabel(compGroup, lang)}
          </div>
          <div className="font-display text-2xl font-bold" style={{ color: accent }}>
            {formatInt(pts)} {tr(lang, "Pts", "คะแนน")}{" "}
            <span className="text-sm font-semibold text-[var(--text-secondary)]">
              ({formatDecimal(ppg)} PPG)
            </span>
          </div>
        </div>
      </section>

      {/* 10 Stat Cards */}
      <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard
          label={tr(lang, "Matches", "ลงเล่น")}
          title={`${formatInt(w)}W-${formatInt(d)}D-${formatInt(l)}L`}
          value={formatInt(mp)}
          accentColor={accent}
        />
        <KpiCard
          label={tr(lang, "Points", "คะแนน")}
          title={tr(lang, "Total Earned", "คะแนนรวม")}
          value={formatInt(pts)}
          accentColor={accent}
        />
        <KpiCard
          label="PPG"
          title={tr(lang, "Points / Game", "คะแนนต่อนัด")}
          value={formatDecimal(ppg)}
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Goals For", "ประตูได้")}
          title={`${formatDecimal(mp > 0 ? gf / mp : null)} / ${tr(lang, "MP", "นัด")}`}
          value={formatInt(gf)}
          accentColor="var(--success)"
        />
        <KpiCard
          label={tr(lang, "Goals Against", "ประตูเสีย")}
          title={`${formatDecimal(mp > 0 ? ga / mp : null)} / ${tr(lang, "MP", "นัด")}`}
          value={formatInt(ga)}
          accentColor="var(--danger)"
        />
        <KpiCard
          label={tr(lang, "Goal Diff", "ผลต่างประตู")}
          title={tr(lang, "Net Goals", "ประตูสุทธิ")}
          value={formatSignedInt(gd)}
          accentColor={gd >= 0 ? "var(--success)" : "var(--danger)"}
        />
        <KpiCard
          label="xG"
          title={tr(lang, "Expected Goals", "ประตูคาดหวัง")}
          value={formatDecimal(xg)}
          accentColor="var(--brand)"
        />
        <KpiCard
          label="xGA"
          title={tr(lang, "Expected GA", "ประตูเสียคาดหวัง")}
          value={formatDecimal(xga)}
          accentColor="var(--warning)"
        />
        <KpiCard
          label={tr(lang, "Win Rate", "อัตราชนะ")}
          title={tr(lang, "Season Win %", "เปอร์เซ็นต์ชนะ")}
          value={formatPercent(winPct)}
          accentColor="var(--success)"
        />
        <KpiCard
          label={tr(lang, "Clean Sheets", "คลีนชีต")}
          title={formatPercent(csPct)}
          value={formatInt(cs)}
          accentColor="var(--info)"
        />
      </section>

      {/* Home vs Away Splits */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SplitCard
          title={tr(lang, "Home Split", "ผลงานเกมเหย้า")}
          split={homeSplit}
          accent={accent}
          lang={lang}
        />
        <SplitCard
          title={tr(lang, "Away Split", "ผลงานเกมเยือน")}
          split={awaySplit}
          accent="var(--info)"
          lang={lang}
        />
      </section>

      {/* 6 Match-by-Match Charts */}
      {matchChartSeries.length > 0 && (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ChartFrame
            title={tr(lang, "Shots vs Conceded", "จำนวนยิง vs ถูกยิงรายนัด")}
            subtitle={tr(lang, "Match-by-match shot volume", "ปริมาณโอกาสยิงเทียบคู่แข่งแต่ละนัด")}
            exportName={`${slug}-${selectedSeason}-shots`}
            minHeight={260}
          >
            {hasMatchShots ? (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={matchChartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown, name: string) => [
                        formatCountOrDecimal(typeof val === "number" ? val : null),
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Bar dataKey="shots" name={tr(lang, "Shots", "ยิง")} fill={accent} radius={[3, 3, 0, 0]} />
                    <Bar
                      dataKey="shotsAgainst"
                      name={tr(lang, "Conceded", "ถูกยิง")}
                      fill="var(--chart-neutral)"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[220px] items-center justify-center px-4 text-center text-xs text-[var(--text-muted)]">
                {tr(
                  lang,
                  `Per-match shot logs are not available for ${selectedSeason}. See the Attack & Defense tabs for multi-season per-90 shot rates.`,
                  `ยังไม่มีสถิติลูกยิงรายนัดสำหรับฤดูกาล ${selectedSeason} ดูอัตราการยิงต่อ 90 นาทีได้ที่แท็บเกมรุกและเกมรับ`
                )}
              </div>
            )}
          </ChartFrame>

          <ChartFrame
            title={tr(lang, "Goals vs Conceded", "ประตูได้ vs ประตูเสียรายนัด")}
            subtitle={tr(lang, "Match-by-match scoring profile", "จำนวนประตูได้-เสียในแต่ละเกม")}
            exportName={`${slug}-${selectedSeason}-goals`}
            minHeight={260}
          >
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={matchChartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: string) => [
                      formatInt(typeof val === "number" ? val : null),
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="gf" name="GF" fill="var(--success)" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="ga" name="GA" fill="var(--danger)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartFrame>

          <ChartFrame
            title={tr(lang, "Goals & xG", "ประตูได้จริง & ค่า xG รายนัด")}
            subtitle={tr(lang, "Actual goals vs Expected Goals per match", "เทียบประตูจริงกับ xG ทุกนัด")}
            exportName={`${slug}-${selectedSeason}-xg`}
            minHeight={260}
          >
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={matchChartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: string) => {
                      const num = typeof val === "number" ? val : null;
                      return [name === "GF" ? formatInt(num) : formatDecimal(num), name];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="gf" name="GF" fill={accent} fillOpacity={0.75} radius={[3, 3, 0, 0]} />
                  <Line type="monotone" dataKey="xg" name="xG" stroke="var(--info)" strokeWidth={2.2} dot={{ r: 2.5 }} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </ChartFrame>

          <ChartFrame
            title={tr(lang, "Cumulative Goal Difference", "ผลต่างประตูสะสม (Cumulative GD)")}
            subtitle={tr(lang, "Running goal difference across the campaign", "เส้นแนวโน้มผลต่างประตูสะสมตลอดฤดูกาล")}
            exportName={`${slug}-${selectedSeason}-cum-gd`}
            minHeight={260}
          >
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={matchChartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <defs>
                    <linearGradient id="cumGdGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--success)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--success)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="4 4" />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: string) => [
                      formatSignedInt(typeof val === "number" ? val : null),
                      name,
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumGd"
                    name={tr(lang, "Cumulative GD", "ผลต่างสะสม")}
                    stroke="var(--success)"
                    strokeWidth={2.4}
                    fill="url(#cumGdGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ChartFrame>

          <ChartFrame
            title={tr(lang, "SoT Faced & Saves", "ลูกยิงตรงกรอบที่เจอ & การเซฟ")}
            subtitle={
              hasExactSota
                ? tr(lang, "Shots on target faced and goalkeeper saves per match", "ลูกยิงตรงกรอบที่ถูกยิงเทียบจำนวนเซฟ")
                : tr(lang, "Shots against & goals conceded (SoT/Saves shown when logged)", "ลูกยิงที่ถูกยิงและประตูเสีย (แสดงเซฟเมื่อมีข้อมูล)")
            }
            exportName={`${slug}-${selectedSeason}-sota-saves`}
            minHeight={260}
          >
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={matchChartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: string) => [
                      formatInt(typeof val === "number" ? val : null),
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="sota"
                    name={hasExactSota ? tr(lang, "SoT Faced", "ตรงกรอบที่เจอ") : tr(lang, "Shots Faced", "ถูกยิง")}
                    fill="var(--warning)"
                    fillOpacity={0.75}
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey={hasExactSota ? "saves" : "ga"}
                    name={hasExactSota ? tr(lang, "Saves", "เซฟ") : "GA"}
                    stroke={hasExactSota ? "var(--info)" : "var(--danger)"}
                    strokeWidth={2.2}
                    dot={{ r: 2.5 }}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </ChartFrame>

          <ChartFrame
            title={tr(lang, "Possession (%)", "เปอร์เซ็นต์ครองบอล (%)")}
            subtitle={tr(lang, "Ball possession share per match (50.00% baseline)", "สัดส่วนครองบอลรายนัดเทียบเส้นกลาง 50.00%")}
            exportName={`${slug}-${selectedSeason}-possession`}
            minHeight={260}
          >
            {!hasMatchPoss ? (
              <div className="flex h-[220px] items-center justify-center px-4 text-center text-xs text-[var(--text-muted)]">
                {tr(
                  lang,
                  `Per-match possession is not available for ${selectedSeason}.`,
                  `ยังไม่มีข้อมูลการครองบอลรายนัดสำหรับฤดูกาล ${selectedSeason}`
                )}
              </div>
            ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={matchChartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-muted)" }} />
                  <YAxis
                    domain={[20, 85]}
                    tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <ReferenceLine y={50} stroke="var(--text-muted)" strokeDasharray="4 4" />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, name: string) => [
                      formatPercent(typeof val === "number" ? val : null),
                      name,
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="poss"
                    name={tr(lang, "Possession %", "ครองบอล %")}
                    stroke={accent}
                    strokeWidth={2.4}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            )}
          </ChartFrame>
        </section>
      )}

      {/* 13-Column Match Ledger */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Season Match Ledger", "ตารางบันทึกผลแข่งรายนัด")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "13-column match ledger · Click any row to open Match Center",
                "ตาราง 13 คอลัมน์ · คลิกที่แถวใดก็ได้เพื่อเปิดศูนย์ข้อมูลแมตช์"
              )}
            </p>
          </div>
          <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
            {formatInt(seasonMatches.length)} {tr(lang, "played matches", "นัดที่แข่งแล้ว")}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <th className="px-3 py-2.5">{tr(lang, "MW/Rd", "นัด/รอบ")}</th>
                <th className="px-3 py-2.5">{tr(lang, "Date", "วันที่")}</th>
                <th className="px-3 py-2.5">{tr(lang, "Comp", "รายการ")}</th>
                <th className="px-2.5 py-2.5">{tr(lang, "Venue", "สนาม")}</th>
                <th className="px-3 py-2.5">{tr(lang, "Opponent", "คู่แข่ง")}</th>
                <th className="px-2.5 py-2.5 text-center">{tr(lang, "Res", "ผล")}</th>
                <th className="px-2.5 py-2.5 text-right">GF</th>
                <th className="px-2.5 py-2.5 text-right">GA</th>
                <th className="px-2.5 py-2.5 text-right">GD</th>
                <th className="px-2.5 py-2.5 text-right">xG</th>
                <th className="px-2.5 py-2.5 text-right">xGA</th>
                <th className="px-2.5 py-2.5 text-right">Poss%</th>
                <th className="px-3 py-2.5 text-right">{tr(lang, "Shots", "ยิง")}</th>
              </tr>
            </thead>
            <tbody>
              {seasonMatches.map((m) => {
                const res = computeResultForMatch(m);
                const resStyle = getResultStyles(res);
                const gdRow = m.gf !== null && m.ga !== null ? m.gf - m.ga : null;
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
                    <td className="px-3 py-2.5 font-medium text-[var(--text-secondary)]">
                      {m.round || (m.matchweek ? `MW ${formatInt(m.matchweek)}` : "—")}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-muted)]">
                      {formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                      {getCompLabel(getMatchComp(m), lang, true)}
                    </td>
                    <td className="px-2.5 py-2.5 font-semibold text-[var(--text-muted)]">
                      {m.venue}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-[var(--text)]">
                      {lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName}
                    </td>
                    <td className="px-2.5 py-2.5 text-center">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold"
                        style={{ backgroundColor: resStyle.bg, color: resStyle.color }}
                      >
                        {resStyle.label}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold">{formatInt(m.gf)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(m.ga)}</td>
                    <td
                      className="px-2.5 py-2.5 text-right font-semibold"
                      style={{
                        color:
                          gdRow !== null && gdRow > 0
                            ? "var(--success)"
                            : gdRow !== null && gdRow < 0
                              ? "var(--danger)"
                              : "var(--text-muted)",
                      }}
                    >
                      {formatSignedInt(gdRow)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(m.xg)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(m.xga)}</td>
                    <td className="px-2.5 py-2.5 text-right">
                      {typeof m.possession === "number" ? formatPercent(m.possession) : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatCountOrDecimal(m.shots)}</td>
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
