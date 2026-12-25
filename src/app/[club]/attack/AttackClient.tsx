"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame } from "@/components/ChartFrame";
import { getAccessibleAccentText, getContrastTextOnBg, useClubDossier } from "@/components/ClubShell";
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
  getAttackMetricForSeason,
  getClubAccent,
  getMatchComp,
  getMatchSot,
  getMiscMetricForSeason,
  getPlayedMatches,
  getResultStyles,
  getSeasonRowsForComp,
  normalizeMetricMap,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type AttackPaceMetric = "pts" | "gf" | "xg" | "shots" | "sot";
type ViewMode = "totals" | "perMatch";

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

export function AttackClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const attackMap = useMemo(
    () => normalizeMetricMap(dossier?.attack),
    [dossier?.attack]
  );

  const seasons = useMemo(() => {
    const set = new Set<string>([
      ...seasonRows.map((r) => r.season),
      ...Object.keys(attackMap),
    ]);
    return sortSeasonsDesc(Array.from(set));
  }, [attackMap, seasonRows]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const [viewMode, setViewMode] = useState<ViewMode>("totals");
  const [paceN, setPaceN] = useState<number>(15);
  const [paceMetric, setPaceMetric] = useState<AttackPaceMetric>("gf");
  const [logVenue, setLogVenue] = useState<"all" | "H" | "A" | "N">("all");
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
  const attackRow = useMemo(
    () => (dossier && selectedSeason ? getAttackMetricForSeason(dossier, selectedSeason) : null),
    [dossier, selectedSeason]
  );
  const miscRow = useMemo(
    () => (dossier && selectedSeason ? getMiscMetricForSeason(dossier, selectedSeason) : null),
    [dossier, selectedSeason]
  );

  // Aggregate shot / sot / pk metrics from matchlog or season attack metrics
  const stats = useMemo(() => {
    const mp = seasonRow?.mp ?? seasonMatches.length;
    const gf = attackRow?.gf ?? seasonRow?.gf ?? seasonMatches.reduce((a, m) => a + (m.gf ?? 0), 0);
    const xg = attackRow?.xg ?? seasonRow?.xg ?? null;
    const xgDiff =
      attackRow?.xgDiff ?? (xg !== null ? gf - xg : null);

    let shotsMatchTotal = 0;
    let shotsMatchCount = 0;
    let sotMatchTotal = 0;
    let sotMatchCount = 0;
    let pkScoredTotal = 0;
    let pkAttTotal = 0;
    let hasPk = false;

    for (const m of seasonMatches) {
      if (typeof m.shots === "number") {
        shotsMatchTotal += m.shots;
        shotsMatchCount += 1;
      }
      const sot = getMatchSot(m);
      if (sot !== null) {
        sotMatchTotal += sot;
        sotMatchCount += 1;
      }
      if (typeof m.pk === "number") {
        pkScoredTotal += m.pk;
        hasPk = true;
      }
      if (typeof m.pkAtt === "number") {
        pkAttTotal += m.pkAtt;
        hasPk = true;
      }
    }

    const shotsPer90 =
      attackRow?.shotsPer90 ??
      seasonRow?.shotsPer90 ??
      (shotsMatchCount > 0 ? shotsMatchTotal / shotsMatchCount : null);
    const totalShots =
      shotsMatchCount === mp && shotsMatchCount > 0
        ? shotsMatchTotal
        : shotsPer90 !== null && mp > 0
          ? Math.round(shotsPer90 * mp)
          : shotsMatchCount > 0
            ? shotsMatchTotal
            : null;

    const sotPer90 =
      attackRow?.sotPer90 ??
      seasonRow?.sotPer90 ??
      (sotMatchCount > 0 ? sotMatchTotal / sotMatchCount : null);
    const totalSot =
      sotMatchCount === mp && sotMatchCount > 0
        ? sotMatchTotal
        : sotPer90 !== null && mp > 0
          ? Math.round(sotPer90 * mp)
          : sotMatchCount > 0
            ? sotMatchTotal
            : null;

    const shotAccPct =
      attackRow?.shotAccuracyPct ??
      (totalShots && totalShots > 0 && totalSot !== null
        ? (totalSot / totalShots) * 100
        : null);

    const conversionPct =
      attackRow?.conversionPct ??
      (totalShots && totalShots > 0 ? (gf / totalShots) * 100 : null);

    const sotToGoalPct =
      totalSot && totalSot > 0 ? (gf / totalSot) * 100 : null;

    const pkGoals = hasPk ? pkScoredTotal : null;
    const pkWon = miscRow?.penaltiesWon ?? (hasPk ? pkAttTotal : null);
    const npGoals = pkGoals !== null ? Math.max(0, gf - pkGoals) : null;

    return {
      mp,
      gf,
      gfPerMatch: mp > 0 ? gf / mp : null,
      xg,
      xgPerMatch: attackRow?.xgPer90 ?? (xg !== null && mp > 0 ? xg / mp : null),
      xgDiff,
      totalShots,
      shotsPerMatch: shotsPer90,
      totalSot,
      sotPerMatch: sotPer90,
      shotAccPct,
      conversionPct,
      sotToGoalPct,
      pkGoals,
      pkAtt: hasPk ? pkAttTotal : null,
      pkWon,
      npGoals,
    };
  }, [attackRow, miscRow, seasonMatches, seasonRow]);

  // Season pace rankings across all seasons after N games
  const paceRankings = useMemo(() => {
    const raw = computeSeasonPaceRankings(compMatches, paceN);
    return [...raw].sort((a, b) => {
      const va = a[paceMetric] ?? -Infinity;
      const vb = b[paceMetric] ?? -Infinity;
      return vb - va;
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

  // Multi-season attack chart data
  const multiSeasonChart = useMemo(() => {
    return [...seasonRows].map((r) => {
      const a = attackMap[r.season];
      return {
        season: r.season,
        label: formatSeasonShort(r.season),
        gf: a?.gf ?? r.gf,
        xg:
          typeof (a?.xg ?? r.xg) === "number"
            ? Number(((a?.xg ?? r.xg) as number).toFixed(2))
            : null,
        shotsPer90:
          typeof (a?.shotsPer90 ?? r.shotsPer90) === "number"
            ? Number(((a?.shotsPer90 ?? r.shotsPer90) as number).toFixed(2))
            : null,
        sotPer90:
          typeof (a?.sotPer90 ?? r.sotPer90) === "number"
            ? Number(((a?.sotPer90 ?? r.sotPer90) as number).toFixed(2))
            : null,
        shotAccPct:
          typeof a?.shotAccuracyPct === "number"
            ? Number(a.shotAccuracyPct.toFixed(2))
            : null,
        conversionPct:
          typeof a?.conversionPct === "number"
            ? Number(a.conversionPct.toFixed(2))
            : null,
        poss:
          typeof (a?.possession ?? r.possession) === "number"
            ? Number(((a?.possession ?? r.possession) as number).toFixed(2))
            : null,
      };
    });
  }, [attackMap, seasonRows]);

  const filteredShootingLog = useMemo(() => {
    return [...seasonMatches]
      .filter((m) => (logVenue === "all" ? true : m.venue === logVenue))
      .reverse();
  }, [logVenue, seasonMatches]);

  const accent = getClubAccent(dossier?.club, theme);
  const accentText = getAccessibleAccentText(accent, theme);
  const accentFg = getContrastTextOnBg(accent);

  if (!dossier || seasons.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No attacking data available.", "ไม่มีข้อมูลเกมรุก")}
      </div>
    );
  }

  const maxSlider = Math.max(5, Math.min(38, seasonMatches.length || 38));

  return (
    <div className="space-y-6">
      {/* Season & Totals/Per-Match Controls */}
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
                  ? { backgroundColor: accent, color: accentFg }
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

      {/* 5 Attacking KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label={tr(lang, "Goals Scored", "ประตูที่ทำได้")}
          title={viewMode === "totals" ? tr(lang, "Season GF", "ประตูรวม") : tr(lang, "GF / Match", "ประตู/นัด")}
          value={
            viewMode === "totals"
              ? formatInt(stats.gf)
              : formatDecimal(stats.gfPerMatch)
          }
          subtitle={`${formatInt(stats.mp)} ${tr(lang, "MP", "นัด")}`}
          accentColor={accent}
        />
        <KpiCard
          label="Expected Goals (xG)"
          title={viewMode === "totals" ? tr(lang, "Season xG", "xG รวม") : tr(lang, "xG / Match", "xG/นัด")}
          value={
            viewMode === "totals"
              ? formatDecimal(stats.xg)
              : formatDecimal(stats.xgPerMatch)
          }
          subtitle={tr(lang, "Understat La Liga", "ค่า xG ลาลีกา")}
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Finishing (GF − xG)", "ความคม (GF − xG)")}
          title={tr(lang, "Over/Under xG", "เทียบค่าคาดหวัง")}
          value={formatSignedDecimal(stats.xgDiff)}
          subtitle={
            stats.xgDiff !== null
              ? stats.xgDiff >= 0
                ? tr(lang, "Clinical finishing", "จบสกอร์เหนือคาด")
                : tr(lang, "Below expected", "จบสกอร์ต่ำกว่าคาด")
              : "—"
          }
          accentColor={
            stats.xgDiff !== null && stats.xgDiff >= 0 ? "var(--success)" : "var(--danger)"
          }
        />
        <KpiCard
          label={tr(lang, "Shots / SoT", "ยิง / ตรงกรอบ")}
          title={viewMode === "totals" ? tr(lang, "Total Volume", "ปริมาณรวม") : tr(lang, "Per 90", "ต่อ 90 นาที")}
          value={
            viewMode === "totals"
              ? formatInt(stats.totalShots)
              : formatDecimal(stats.shotsPerMatch)
          }
          subtitle={
            viewMode === "totals"
              ? `SoT: ${formatInt(stats.totalSot)}`
              : `SoT/90: ${formatDecimal(stats.sotPerMatch)}`
          }
          accentColor="var(--warning)"
        />
        <KpiCard
          label={tr(lang, "Conversion & Acc", "ความแม่นยำ")}
          title={tr(lang, "Goal Conversion", "เปลี่ยนเป็นประตู")}
          value={formatPercent(stats.conversionPct)}
          subtitle={`${tr(lang, "On target", "ตรงกรอบ")}: ${formatPercent(stats.shotAccPct)}`}
          accentColor="var(--success)"
        />
      </section>

      {/* Shot Conversion Funnel + Spot-Kick Split */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="card-surface p-5 lg:col-span-7">
          <div className="mb-4">
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Shot Conversion Funnel", "กรวยแปลงโอกาสยิงเป็นประตู")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "Progression from total shots to shots on target and goals",
                "ลำดับการเปลี่ยนโอกาสจากลูกยิงทั้งหมด → ยิงตรงกรอบ → ประตู"
              )}
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                step: tr(lang, "1. Total Shots", "1. โอกาสยิงทั้งหมด"),
                count: formatInt(stats.totalShots),
                rate: "100.00%",
                width: stats.totalShots ? 100 : 0,
                color: "var(--info-text)",
              },
              {
                step: tr(lang, "2. Shots on Target (SoT)", "2. ยิงตรงกรอบ (SoT)"),
                count: formatInt(stats.totalSot),
                rate: formatPercent(stats.shotAccPct),
                width:
                  stats.shotAccPct !== null ? Math.min(100, Math.max(8, stats.shotAccPct)) : 0,
                color: "var(--warning-text)",
              },
              {
                step: tr(lang, "3. Goals Scored (GF)", "3. ประตูที่ทำได้ (GF)"),
                count: formatInt(stats.gf),
                rate: formatPercent(stats.conversionPct),
                width:
                  stats.conversionPct !== null
                    ? Math.min(100, Math.max(6, stats.conversionPct * 2.5))
                    : 0,
                color: "var(--success-text)",
              },
            ].map((stage) => (
              <div key={stage.step}>
                <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-[var(--text)]">{stage.step}</span>
                  <span className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text)]">{stage.count}</strong>{" "}
                    <span className="text-[var(--text-muted)]">({stage.rate})</span>
                  </span>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${stage.width}%`, backgroundColor: stage.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs tabular-nums text-[var(--text-muted)]" style={{ borderColor: "var(--border-light)" }}>
            <span>
              {tr(lang, "SoT → Goal Rate", "อัตราตรงกรอบเป็นประตู")}:{" "}
              <strong className="text-[var(--text)]">{formatPercent(stats.sotToGoalPct)}</strong>
            </span>
            <span>
              {tr(lang, "Shots / Goal", "จำนวนยิงต่อ 1 ประตู")}:{" "}
              <strong className="text-[var(--text)]">
                {stats.totalShots && stats.gf > 0
                  ? formatDecimal(stats.totalShots / stats.gf)
                  : "—"}
              </strong>
            </span>
          </div>
        </div>

        {/* Spot-Kick Split */}
        <div className="card-surface flex flex-col justify-between p-5 lg:col-span-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Spot-Kick Split", "สัดส่วนประตูโอเพ่นเพลย์ vs จุดโทษ")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "Non-penalty output vs penalty kicks won & converted",
                "ประตูไม่รวมจุดโทษเทียบกับจุดโทษที่ได้และยิงเข้า"
              )}
            </p>
          </div>

          <div className="my-5 grid grid-cols-2 gap-3 tabular-nums">
            <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-secondary)" }}>
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                {tr(lang, "Non-Penalty Goals", "ประตูไม่รวมจุดโทษ")}
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-[var(--text)]">
                {formatInt(stats.npGoals)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {stats.npGoals !== null && stats.gf > 0
                  ? formatPercent((stats.npGoals / stats.gf) * 100)
                  : "—"}
              </div>
            </div>

            <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-secondary)" }}>
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                {tr(lang, "Penalty Goals / Won", "จุดโทษเข้า / ได้")}
              </div>
              <div className="mt-1 font-display text-2xl font-bold" style={{ color: accentText }}>
                {stats.pkGoals !== null ? formatInt(stats.pkGoals) : "—"} /{" "}
                {formatInt(stats.pkWon)}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                {stats.pkGoals !== null && stats.pkAtt && stats.pkAtt > 0
                  ? `${formatPercent((stats.pkGoals / stats.pkAtt) * 100)} ${tr(lang, "conv", "เข้า")}`
                  : tr(lang, "Penalties logged", "สถิติจุดโทษ")}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[var(--text-muted)]">
            {tr(
              lang,
              "Big chances, touches in box & progressive passes appear in the season breakdown below when tracked.",
              "โอกาสทอง การสัมผัสบอลในกรอบเขตโทษ และการจ่ายบอลทะลุไลน์แสดงในตารางรายฤดูกาลด้านล่าง"
            )}
          </div>
        </div>
      </section>

      {/* Season Pace Comparator (Slider N games + Metric Switcher + Start Ranking + Like-for-like) */}
      <section className="card-surface p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Season Pace Comparator", "เปรียบเทียบสปีดออกสตาร์ทฤดูกาล")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                `Compare cumulative attacking pace through the first ${paceN} matches across eras`,
                `เทียบผลงานสะสมหลังผ่าน ${paceN} นัดแรกในแต่ละฤดูกาล`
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

            <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
              {(
                [
                  { id: "pts", label: "Pts" },
                  { id: "gf", label: "GF" },
                  { id: "xg", label: "xG" },
                  { id: "shots", label: "Sh" },
                  { id: "sot", label: "SoT" },
                ] as Array<{ id: AttackPaceMetric; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaceMetric(m.id)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                  style={
                    paceMetric === m.id
                      ? { backgroundColor: accent, color: accentFg }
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
          {/* Start Ranking Table */}
          <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border-light)" }}>
            <div className="border-b px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}>
              {tr(lang, `Start Ranking (After ${paceN} Games)`, `อันดับการออกสตาร์ท (หลัง ${paceN} นัด)`)}
            </div>
            <div className="max-h-[300px] overflow-auto" tabIndex={0} role="region" aria-label={tr(lang, "Attack start ranking table", "ตารางอันดับการออกสตาร์ทเกมรุก")}>
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]" style={{ borderColor: "var(--border-light)" }}>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">{tr(lang, "Season", "ฤดูกาล")}</th>
                    <th className="px-2.5 py-2 text-right">MP</th>
                    <th className="px-2.5 py-2 text-right">Pts</th>
                    <th className="px-2.5 py-2 text-right">GF</th>
                    <th className="px-2.5 py-2 text-right">xG</th>
                    <th className="px-2.5 py-2 text-right">Sh</th>
                    <th className="px-3 py-2 text-right">SoT</th>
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
                        <td className="px-2.5 py-2 text-right">{formatInt(row.gamesCount)}</td>
                        <td className="px-2.5 py-2 text-right font-semibold">{formatInt(row.pts)}</td>
                        <td className="px-2.5 py-2 text-right font-semibold">{formatInt(row.gf)}</td>
                        <td className="px-2.5 py-2 text-right">{formatDecimal(row.xg)}</td>
                        <td className="px-2.5 py-2 text-right">{formatInt(row.shots)}</td>
                        <td className="px-3 py-2 text-right">{formatInt(row.sot)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Like-for-like Fixtures Table */}
          <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border-light)" }}>
            <div className="border-b px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]" style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}>
              {tr(
                lang,
                `Like-for-Like Fixtures (${selectedSeason} vs ${prevSeason || "—"})`,
                `เทียบคู่แข่งและสนามเดียวกัน (${selectedSeason} vs ${prevSeason || "—"})`
              )}
            </div>
            <div className="max-h-[300px] overflow-auto" tabIndex={0} role="region" aria-label={tr(lang, "Attack like-for-like fixtures table", "ตารางเทียบคู่แข่งเกมรุก")}>
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]" style={{ borderColor: "var(--border-light)" }}>
                    <th className="px-3 py-2">{tr(lang, "Opponent", "คู่แข่ง")}</th>
                    <th className="px-2 py-2">V</th>
                    <th className="px-2.5 py-2 text-center">{formatSeasonShort(selectedSeason)}</th>
                    <th className="px-2.5 py-2 text-center">{formatSeasonShort(prevSeason)}</th>
                    <th className="px-2.5 py-2 text-right">ΔPts</th>
                    <th className="px-3 py-2 text-right">ΔGF</th>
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
                            row.ptsDelta !== null && row.ptsDelta > 0
                              ? "var(--success)"
                              : row.ptsDelta !== null && row.ptsDelta < 0
                                ? "var(--danger)"
                                : "var(--text-muted)",
                        }}
                      >
                        {formatSignedInt(row.ptsDelta)}
                      </td>
                      <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                        {formatSignedInt(row.gfDelta)}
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

      {/* Goals & xG + Shots & Accuracy Charts */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartFrame
          title={tr(lang, "Goals & xG by Season", "ประตูได้ & ค่า xG รายฤดูกาล")}
          subtitle={tr(lang, "Multi-season attacking output vs chance creation", "ผลผลิตเกมรุกเทียบโอกาสสร้างสรรค์")}
          exportName={`${slug}-attack-goals-xg`}
          minHeight={280}
        >
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={multiSeasonChart} margin={{ top: 10, right: 14, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [name === "GF" ? formatInt(num) : formatDecimal(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="gf" name="GF" fill={accent} radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Line type="monotone" dataKey="xg" name="xG" stroke="var(--info)" strokeWidth={2.4} dot={{ r: 3 }} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        <ChartFrame
          title={tr(lang, "Shots & Accuracy by Season", "ลูกยิงต่อ 90 นาที & ความแม่นยำ")}
          subtitle={tr(lang, "Shots/90, SoT/90, and Shot Accuracy %", "จำนวนยิง ตรงกรอบต่อ 90 นาที และเปอร์เซ็นต์ความแม่นยำ")}
          exportName={`${slug}-attack-shots-accuracy`}
          minHeight={280}
        >
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={multiSeasonChart} margin={{ top: 10, right: 14, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown, name: string) => {
                    const num = typeof val === "number" ? val : null;
                    return [name.includes("%") ? formatPercent(num) : formatDecimal(num), name];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar yAxisId="left" dataKey="shotsPer90" name="Shots/90" fill="var(--info)" fillOpacity={0.78} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar yAxisId="left" dataKey="sotPer90" name="SoT/90" fill={accent} radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line yAxisId="right" type="monotone" dataKey="shotAccPct" name={tr(lang, "Accuracy %", "แม่นยำ %")} stroke="var(--success)" strokeWidth={2.4} dot={{ r: 3 }} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>
      </section>

      {/* Per-season Attack Stats Table */}
      <section className="card-surface overflow-hidden">
        <div className="border-b px-5 py-4" style={{ borderColor: "var(--border-light)" }}>
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            {tr(lang, "Per-Season Attack Stats", "สถิติเกมรุกรายฤดูกาล")}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
              >
                <th className="px-3.5 py-2.5">{tr(lang, "Season", "ฤดูกาล")}</th>
                <th className="px-2.5 py-2.5 text-right">GF</th>
                <th className="px-2.5 py-2.5 text-right">GF/90</th>
                <th className="px-2.5 py-2.5 text-right">xG</th>
                <th className="px-2.5 py-2.5 text-right">xG/90</th>
                <th className="px-2.5 py-2.5 text-right">GF−xG</th>
                <th className="px-2.5 py-2.5 text-right">Sh/90</th>
                <th className="px-2.5 py-2.5 text-right">SoT/90</th>
                <th className="px-2.5 py-2.5 text-right">Acc%</th>
                <th className="px-2.5 py-2.5 text-right">Conv%</th>
                <th className="px-3.5 py-2.5 text-right">Poss%</th>
              </tr>
            </thead>
            <tbody>
              {[...seasonRows].reverse().map((r) => {
                const a = attackMap[r.season];
                const gf = a?.gf ?? r.gf;
                const xg = a?.xg ?? r.xg ?? null;
                const diff = a?.xgDiff ?? (xg !== null ? gf - xg : null);
                return (
                  <tr
                    key={r.season}
                    className="border-b hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="px-3.5 py-2.5 font-bold text-[var(--text)]">{r.season}</td>
                    <td className="px-2.5 py-2.5 text-right font-semibold">{formatInt(gf)}</td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatDecimal(a?.gfPer90 ?? (r.mp > 0 ? gf / r.mp : null))}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(xg)}</td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatDecimal(a?.xgPer90 ?? (xg !== null && r.mp > 0 ? xg / r.mp : null))}
                    </td>
                    <td
                      className="px-2.5 py-2.5 text-right font-semibold"
                      style={{
                        color:
                          diff !== null && diff >= 0
                            ? "var(--success)"
                            : diff !== null
                              ? "var(--danger)"
                              : "var(--text-muted)",
                      }}
                    >
                      {formatSignedDecimal(diff)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatDecimal(a?.shotsPer90 ?? r.shotsPer90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatDecimal(a?.sotPer90 ?? r.sotPer90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatPercent(a?.shotAccuracyPct)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatPercent(a?.conversionPct)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      {formatPercent(a?.possession ?? r.possession)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shooting Matchlog Browser */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Shooting Matchlog Browser", "บันทึกการยิงประตูรายนัด")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {selectedSeason} · {tr(lang, "Click any match to inspect shot map & stats", "คลิกที่แมตช์เพื่อดูแผนที่ลูกยิงและรายละเอียด")}
            </p>
          </div>
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
            {(["all", "H", "A", "N"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setLogVenue(v)}
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                style={
                  logVenue === v
                    ? { backgroundColor: "var(--surface)", color: "var(--text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {v === "all" ? tr(lang, "All", "ทั้งหมด") : v}
              </button>
            ))}
          </div>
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
                <th className="px-2.5 py-2.5 text-right">GF</th>
                <th className="px-2.5 py-2.5 text-right">xG</th>
                <th className="px-2.5 py-2.5 text-right">GF−xG</th>
                <th className="px-2.5 py-2.5 text-right">Sh</th>
                <th className="px-2.5 py-2.5 text-right">SoT</th>
                <th className="px-3 py-2.5 text-right">Poss%</th>
              </tr>
            </thead>
            <tbody>
              {filteredShootingLog.map((m: ExtendedClubMatchRow) => {
                const res = computeResultForMatch(m);
                const st = getResultStyles(res);
                const sot = getMatchSot(m);
                const diff =
                  m.gf !== null && typeof m.xg === "number" ? m.gf - m.xg : null;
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
                    <td className="px-2.5 py-2.5 text-right font-bold">{formatInt(m.gf)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(m.xg)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatSignedDecimal(diff)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatCountOrDecimal(m.shots)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(sot)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {typeof m.possession === "number" ? formatPercent(m.possession) : "—"}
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
        matchIds={filteredShootingLog.filter((m) => m.hasDetail).map((m) => m.id)}
        onSelectMatch={openMatch}
        onClose={closeMatch}
      />
    </div>
  );
}
