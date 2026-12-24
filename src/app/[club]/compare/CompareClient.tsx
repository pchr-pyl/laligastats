"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame } from "@/components/ChartFrame";
import { useClubDossier } from "@/components/ClubShell";
import { KpiCard } from "@/components/KpiCard";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import type { ClubSeasonRow } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  computePointsForMatch,
  computeResultForMatch,
  filterMatchesByComp,
  formatSeasonShort,
  getClubAccent,
  getPlayedMatches,
  getSeasonRowsForComp,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type CumMetric = "pts" | "gd" | "xg";
type TableMode = "aligned" | "full";

const SEASON_COLORS = ["#ff4b44", "#2563eb", "#16a34a", "#d97706", "#9333ea"];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

export function CompareClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const seasonsDesc = useMemo(
    () => sortSeasonsDesc(seasonRows.map((r) => r.season)),
    [seasonRows]
  );

  const bestSeasonRow = useMemo<ClubSeasonRow | null>(() => {
    if (seasonRows.length === 0) return null;
    return [...seasonRows].sort((a, b) => b.ppg - a.ppg || b.pts - a.pts)[0];
  }, [seasonRows]);

  const [selectedSeasons, setSelectedSeasons] = useState<string[]>([]);
  const [cumMetric, setCumMetric] = useState<CumMetric>("pts");
  const [tableMode, setTableMode] = useState<TableMode>("aligned");
  const [alignN, setAlignN] = useState<number>(15);

  useEffect(() => {
    if (seasonsDesc.length === 0) return;
    const latest = seasonsDesc[0];
    const best = bestSeasonRow?.season;
    const init = [latest];
    if (best && best !== latest) init.push(best);
    else if (seasonsDesc[1]) init.push(seasonsDesc[1]);
    setSelectedSeasons(init);
    const latestMp =
      matchesBySeason.get(latest)?.length ||
      seasonRows.find((r) => r.season === latest)?.mp ||
      15;
    setAlignN(Math.max(1, Math.min(38, latestMp)));
  }, [slug, compGroup, bestSeasonRow?.season, seasonsDesc]);

  const matchesBySeason = useMemo(() => {
    const map = new Map<string, ExtendedClubMatchRow[]>();
    if (!dossier) return map;
    for (const m of getPlayedMatches(filterMatchesByComp(dossier.matches || [], compGroup))) {
      const arr = map.get(m.season) || [];
      arr.push(m);
      map.set(m.season, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => a.date.localeCompare(b.date));
      map.set(k, arr);
    }
    return map;
  }, [compGroup, dossier]);

  const maxAvailableN = useMemo(() => {
    let maxM = 0;
    for (const s of selectedSeasons) {
      const len = matchesBySeason.get(s)?.length ?? 0;
      const rowMp = seasonRows.find((r) => r.season === s)?.mp ?? 0;
      maxM = Math.max(maxM, len, rowMp);
    }
    return Math.max(1, Math.min(38, maxM || 15));
  }, [matchesBySeason, seasonRows, selectedSeasons]);

  useEffect(() => {
    if (alignN > maxAvailableN) {
      setAlignN(maxAvailableN);
    }
  }, [alignN, maxAvailableN]);

  const applyPreset = (preset: "latestBest" | "last3" | "latestPrev") => {
    if (seasonsDesc.length === 0) return;
    const latest = seasonsDesc[0];
    if (preset === "latestBest") {
      const best = bestSeasonRow?.season;
      setSelectedSeasons(best && best !== latest ? [latest, best] : [latest]);
    } else if (preset === "last3") {
      setSelectedSeasons(seasonsDesc.slice(0, 3));
    } else {
      setSelectedSeasons(seasonsDesc.slice(0, 2));
    }
  };

  const toggleSeason = (s: string) => {
    setSelectedSeasons((prev) => {
      if (prev.includes(s)) {
        return prev.length > 1 ? prev.filter((x) => x !== s) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), s];
      }
      return [...prev, s];
    });
  };

  // Cumulative aligned-at-N chart data
  const cumulativeData = useMemo(() => {
    const points: Array<Record<string, number | string | null>> = [];
    for (let g = 1; g <= alignN; g += 1) {
      const row: Record<string, number | string | null> = { match: `M${g}` };
      for (const s of selectedSeasons) {
        const list = matchesBySeason.get(s) || [];
        if (list.length >= g) {
          let sum = 0;
          let hasXg = false;
          for (let i = 0; i < g; i += 1) {
            const m = list[i];
            if (cumMetric === "pts") sum += computePointsForMatch(m);
            else if (cumMetric === "gd") sum += (m.gf ?? 0) - (m.ga ?? 0);
            else if (typeof m.xg === "number") {
              sum += m.xg;
              hasXg = true;
            }
          }
          row[s] =
            cumMetric === "xg"
              ? hasXg
                ? Number(sum.toFixed(2))
                : null
              : sum;
        } else {
          // If match-level history isn't loaded for an older season, project linearly from season PPG/GD/xG if season row exists
          const sRow = seasonRows.find((r) => r.season === s);
          if (sRow && sRow.mp > 0 && g <= sRow.mp && list.length === 0) {
            const ratio = g / sRow.mp;
            if (cumMetric === "pts") row[s] = Number((sRow.pts * ratio).toFixed(2));
            else if (cumMetric === "gd") row[s] = Number((sRow.gd * ratio).toFixed(2));
            else row[s] = typeof sRow.xg === "number" ? Number((sRow.xg * ratio).toFixed(2)) : null;
          } else {
            row[s] = null;
          }
        }
      }
      points.push(row);
    }
    return points;
  }, [alignN, cumMetric, matchesBySeason, seasonRows, selectedSeasons]);

  // Benchmark table rows (Aligned at N vs Full Season)
  const benchmarkRows = useMemo(() => {
    return selectedSeasons.map((s) => {
      const full = seasonRows.find((r) => r.season === s);
      const list = matchesBySeason.get(s) || [];
      if (tableMode === "aligned" && list.length > 0) {
        const slice = list.slice(0, alignN);
        let w = 0;
        let d = 0;
        let l = 0;
        let gf = 0;
        let ga = 0;
        let cs = 0;
        let xgSum = 0;
        let xgCount = 0;
        let xgaSum = 0;
        let xgaCount = 0;
        for (const m of slice) {
          const res = computeResultForMatch(m);
          if (res === "W") w += 1;
          else if (res === "D") d += 1;
          else if (res === "L") l += 1;
          gf += m.gf ?? 0;
          ga += m.ga ?? 0;
          if ((m.ga ?? 0) === 0) cs += 1;
          if (typeof m.xg === "number") {
            xgSum += m.xg;
            xgCount += 1;
          }
          if (typeof m.xga === "number") {
            xgaSum += m.xga;
            xgaCount += 1;
          }
        }
        const mp = slice.length;
        const pts = w * 3 + d;
        return {
          season: s,
          mp,
          w,
          d,
          l,
          gf,
          ga,
          gd: gf - ga,
          pts,
          ppg: mp > 0 ? pts / mp : 0,
          winPct: mp > 0 ? (w / mp) * 100 : 0,
          xg: xgCount > 0 ? xgSum : null,
          xga: xgaCount > 0 ? xgaSum : null,
          xgd: xgCount > 0 && xgaCount > 0 ? xgSum - xgaSum : null,
          cs,
          csPct: mp > 0 ? (cs / mp) * 100 : 0,
        };
      }

      const mp = full?.mp ?? 0;
      const cs = full?.cleanSheets ?? 0;
      return {
        season: s,
        mp,
        w: full?.w ?? 0,
        d: full?.d ?? 0,
        l: full?.l ?? 0,
        gf: full?.gf ?? 0,
        ga: full?.ga ?? 0,
        gd: full?.gd ?? 0,
        pts: full?.pts ?? 0,
        ppg: full?.ppg ?? 0,
        winPct: full?.winPct ?? 0,
        xg: full?.xg ?? null,
        xga: full?.xga ?? null,
        xgd: full?.xgd ?? null,
        cs,
        csPct: full?.cleanSheetPct ?? (mp > 0 ? (cs / mp) * 100 : 0),
      };
    });
  }, [alignN, matchesBySeason, seasonRows, selectedSeasons, tableMode]);

  const accent = getClubAccent(dossier?.club, theme);

  if (!dossier || seasonsDesc.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No seasons available to compare.", "ไม่มีข้อมูลฤดูกาลสำหรับเปรียบเทียบ")}
      </div>
    );
  }

  const latestRow = seasonRows.find((r) => r.season === seasonsDesc[0]) ?? null;
  const peakSelected = [...benchmarkRows].sort((a, b) => b.pts - a.pts)[0] ?? null;
  const bestGdSelected = [...benchmarkRows].sort((a, b) => b.gd - a.gd)[0] ?? null;
  const latestVsBestPpg =
    latestRow && bestSeasonRow ? latestRow.ppg - bestSeasonRow.ppg : null;

  return (
    <div className="space-y-6">
      {/* Presets & Season Toggle Pills */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Cross-Season Benchmark", "เปรียบเทียบผลงานข้ามฤดูกาล")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "Select up to 4 seasons of this club to overlay cumulative trajectories and splits",
                "เลือกได้สูงสุด 4 ฤดูกาลของสโมสรนี้เพื่อเปรียบเทียบเส้นทางคะแนนและสถิติ"
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset("latestBest")}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)] cursor-pointer"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text-secondary)" }}
            >
              {tr(lang, "Latest vs Best", "ล่าสุด vs ดีที่สุด")}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("last3")}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)] cursor-pointer"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text-secondary)" }}
            >
              {tr(lang, "Last 3 Seasons", "3 ฤดูกาลล่าสุด")}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("latestPrev")}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)] cursor-pointer"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text-secondary)" }}
            >
              {tr(lang, "Latest vs Previous", "ล่าสุด vs ปีก่อน")}
            </button>
          </div>
        </div>

        {/* Season Toggle Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {seasonsDesc.map((s) => {
            const idx = selectedSeasons.indexOf(s);
            const active = idx >= 0;
            const color = active ? SEASON_COLORS[idx % SEASON_COLORS.length] : undefined;
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggleSeason(s)}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-all cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: color,
                        borderColor: color,
                        color: "#ffffff",
                      }
                    : {
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border)",
                        color: "var(--text-secondary)",
                      }
                }
              >
                <span>{s}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 Benchmark KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={tr(lang, "Best Era PPG", "แต้ม/นัด ดีที่สุด")}
          title={bestSeasonRow?.season || "—"}
          value={formatDecimal(bestSeasonRow?.ppg)}
          subtitle={
            bestSeasonRow
              ? `${formatInt(bestSeasonRow.pts)} ${tr(lang, "Pts in", "แต้มจาก")} ${formatInt(bestSeasonRow.mp)} MP`
              : "—"
          }
          accentColor={accent}
        />
        <KpiCard
          label={tr(lang, "Selected Peak Pts", "คะแนนสูงสุดในชุดที่เลือก")}
          title={peakSelected?.season || "—"}
          value={formatInt(peakSelected?.pts)}
          subtitle={
            peakSelected
              ? `${formatDecimal(peakSelected.ppg)} PPG (${formatInt(peakSelected.mp)} MP)`
              : "—"
          }
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Latest vs Best PPG", "ล่าสุดเทียบปีที่ดีที่สุด")}
          title={latestRow?.season || "—"}
          value={formatSignedDecimal(latestVsBestPpg)}
          subtitle={
            latestRow && bestSeasonRow
              ? `${formatDecimal(latestRow.ppg)} vs ${formatDecimal(bestSeasonRow.ppg)}`
              : "—"
          }
          accentColor={
            latestVsBestPpg !== null && latestVsBestPpg >= 0 ? "var(--success)" : "var(--warning)"
          }
        />
        <KpiCard
          label={tr(lang, "Best Selected GD", "ผลต่างประตูดีที่สุด")}
          title={bestGdSelected?.season || "—"}
          value={formatSignedInt(bestGdSelected?.gd)}
          subtitle={
            bestGdSelected
              ? `${formatInt(bestGdSelected.gf)} GF · ${formatInt(bestGdSelected.ga)} GA`
              : "—"
          }
          accentColor="var(--success)"
        />
      </section>

      {/* Cumulative Points / GD / xG Aligned-at-N Chart */}
      <ChartFrame
        title={tr(
          lang,
          `Cumulative ${cumMetric === "pts" ? "Points" : cumMetric === "gd" ? "Goal Diff" : "xG"} (Aligned at ${alignN} Matches)`,
          `กราฟสะสม ${cumMetric === "pts" ? "คะแนน" : cumMetric === "gd" ? "ผลต่างประตู" : "ค่า xG"} (เทียบเท่ากันที่ ${alignN} นัด)`
        )}
        subtitle={tr(
          lang,
          "Match-by-match cumulative race across selected campaigns",
          "เปรียบเทียบเส้นทางสะสมทีละนัดของแต่ละฤดูกาลที่เลือก"
        )}
        exportName={`${slug}-compare-${cumMetric}`}
        minHeight={310}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
              <span>N={formatInt(alignN)}</span>
              <input
                type="range"
                min={1}
                max={maxAvailableN}
                value={Math.min(alignN, maxAvailableN)}
                onChange={(e) => setAlignN(Number(e.target.value))}
                className="w-20 accent-[var(--brand)] cursor-pointer"
              />
            </label>
            <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
              {(
                [
                  { id: "pts", label: tr(lang, "Points", "คะแนน") },
                  { id: "gd", label: tr(lang, "Goal Diff", "ผลต่าง") },
                  { id: "xg", label: "xG" },
                ] as Array<{ id: CumMetric; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCumMetric(m.id)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  style={
                    cumMetric === m.id
                      ? { backgroundColor: accent, color: "#ffffff" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={cumulativeData} margin={{ top: 10, right: 16, left: -8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
              <XAxis dataKey="match" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
              <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(val: unknown, name: string) => {
                  const num = typeof val === "number" ? val : null;
                  if (cumMetric === "xg") return [formatDecimal(num), name];
                  if (cumMetric === "gd") return [formatSignedInt(num), name];
                  return [formatInt(num), name];
                }}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              {selectedSeasons.map((s, idx) => (
                <Line
                  key={s}
                  type="monotone"
                  dataKey={s}
                  name={formatSeasonShort(s)}
                  stroke={SEASON_COLORS[idx % SEASON_COLORS.length]}
                  strokeWidth={idx === 0 ? 3 : 2.2}
                  dot={alignN <= 20 ? { r: 3 } : false}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartFrame>

      {/* Aligned / Full Season Benchmark Table */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Season Benchmark Table", "ตารางเปรียบเทียบสถิติข้ามฤดูกาล")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tableMode === "aligned"
                ? tr(
                    lang,
                    `Aligned after first ${alignN} matches of each selected campaign`,
                    `เทียบผลงานหลังผ่าน ${alignN} นัดแรกของแต่ละฤดูกาลเท่ากัน`
                  )
                : tr(
                    lang,
                    "Full campaign totals for each selected season",
                    "เทียบสถิติรวมตลอดทั้งฤดูกาลของแต่ละปีที่เลือก"
                  )}
            </p>
          </div>

          <div
            className="inline-flex rounded-full border p-0.5"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}
          >
            {(["aligned", "full"] as TableMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTableMode(mode)}
                className="rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
                style={
                  tableMode === mode
                    ? { backgroundColor: accent, color: "#ffffff" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {mode === "aligned"
                  ? tr(lang, `Aligned (${alignN} MP)`, `เทียบเท่า (${alignN} นัด)`)
                  : tr(lang, "Full Season", "เต็มฤดูกาล")}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
              >
                <th className="px-3.5 py-2.5">{tr(lang, "Season", "ฤดูกาล")}</th>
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
                <th className="px-2.5 py-2.5 text-right">CS</th>
                <th className="px-3.5 py-2.5 text-right">CS%</th>
              </tr>
            </thead>
            <tbody>
              {benchmarkRows.map((row, idx) => (
                <tr
                  key={row.season}
                  className="border-b hover:bg-[var(--bg-secondary)]"
                  style={{ borderColor: "var(--border-light)" }}
                >
                  <td className="px-3.5 py-2.5 font-bold text-[var(--text)]">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: SEASON_COLORS[idx % SEASON_COLORS.length] }}
                      />
                      {row.season}
                    </span>
                  </td>
                  <td className="px-2.5 py-2.5 text-right">{formatInt(row.mp)}</td>
                  <td className="px-2.5 py-2.5 text-right text-[var(--success-text)]">{formatInt(row.w)}</td>
                  <td className="px-2.5 py-2.5 text-right text-[var(--warning-text)]">{formatInt(row.d)}</td>
                  <td className="px-2.5 py-2.5 text-right text-[var(--danger-text)]">{formatInt(row.l)}</td>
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
                  <td className="px-2.5 py-2.5 text-right font-bold" style={{ color: accent }}>
                    {formatDecimal(row.ppg)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right">{formatPercent(row.winPct)}</td>
                  <td className="px-2.5 py-2.5 text-right">{formatDecimal(row.xg)}</td>
                  <td className="px-2.5 py-2.5 text-right">{formatDecimal(row.xga)}</td>
                  <td className="px-2.5 py-2.5 text-right">{formatSignedDecimal(row.xgd)}</td>
                  <td className="px-2.5 py-2.5 text-right">{formatInt(row.cs)}</td>
                  <td className="px-3.5 py-2.5 text-right">{formatPercent(row.csPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
