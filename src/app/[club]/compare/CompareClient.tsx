"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useClubDossier } from "@/components/ClubShell";
import { Tabs } from "@/components/dx/bits";
import { LineChart } from "@/components/dx/charts";
import { DataTable, Figure, Figures, Missing, Pills, type Col } from "@/components/dx/kit";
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
  getPlayedMatches,
  getSeasonRowsForComp,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type CumMetric = "pts" | "gd" | "xg";
type TableMode = "aligned" | "full";

const SEASON_COLORS = ["#cc2a1e", "#2456d6", "#0a7a4b", "#d9730d", "#7c3aed"];

export function CompareClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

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
  }, [slug, compGroup, bestSeasonRow?.season, matchesBySeason, seasonRows, seasonsDesc]);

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
    if (alignN > maxAvailableN) setAlignN(maxAvailableN);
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
      if (prev.includes(s)) return prev.length > 1 ? prev.filter((x) => x !== s) : prev;
      if (prev.length >= 4) return [...prev.slice(1), s];
      return [...prev, s];
    });
  };

  const chartSeries = useMemo(() => {
    return selectedSeasons.map((s, idx) => {
      const list = matchesBySeason.get(s) || [];
      const sRow = seasonRows.find((r) => r.season === s);
      const values: (number | null)[] = [];
      let sum = 0;
      let hasXg = false;
      for (let g = 1; g <= alignN; g += 1) {
        if (list.length >= g) {
          const m = list[g - 1];
          if (cumMetric === "pts") sum += computePointsForMatch(m);
          else if (cumMetric === "gd") sum += (m.gf ?? 0) - (m.ga ?? 0);
          else if (typeof m.xg === "number") {
            sum += m.xg;
            hasXg = true;
          }
          values.push(cumMetric === "xg" ? (hasXg ? sum : null) : sum);
        } else if (sRow && sRow.mp > 0 && g <= sRow.mp && list.length === 0) {
          const ratio = g / sRow.mp;
          if (cumMetric === "pts") values.push(sRow.pts * ratio);
          else if (cumMetric === "gd") values.push(sRow.gd * ratio);
          else values.push(typeof sRow.xg === "number" ? sRow.xg * ratio : null);
        } else {
          values.push(null);
        }
      }
      return {
        k: s,
        name: s,
        color: SEASON_COLORS[idx % SEASON_COLORS.length],
        v: values,
      };
    });
  }, [alignN, cumMetric, matchesBySeason, seasonRows, selectedSeasons]);

  const benchmarkRows = useMemo(() => {
    return selectedSeasons.map((s) => {
      const full = seasonRows.find((r) => r.season === s);
      const list = matchesBySeason.get(s) || [];
      if (tableMode === "aligned" && list.length > 0) {
        const slice = list.slice(0, alignN);
        let w = 0, d = 0, l = 0, gf = 0, ga = 0, cs = 0, xgSum = 0, xgN = 0, xgaSum = 0, xgaN = 0;
        for (const m of slice) {
          const res = computeResultForMatch(m);
          if (res === "W") w += 1;
          else if (res === "D") d += 1;
          else if (res === "L") l += 1;
          gf += m.gf ?? 0;
          ga += m.ga ?? 0;
          if ((m.ga ?? 0) === 0) cs += 1;
          if (typeof m.xg === "number") { xgSum += m.xg; xgN += 1; }
          if (typeof m.xga === "number") { xgaSum += m.xga; xgaN += 1; }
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
          xg: xgN > 0 ? xgSum : null,
          xga: xgaN > 0 ? xgaSum : null,
          xgd: xgN > 0 && xgaN > 0 ? xgSum - xgaSum : null,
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

  const benchCols = useMemo<Col<(typeof benchmarkRows)[number]>[]>(
    () => [
      { k: "mp", h: "MP", v: (r) => r.mp, f: (r) => formatInt(r.mp) },
      { k: "w", h: "W", v: (r) => r.w, f: (r) => formatInt(r.w) },
      { k: "d", h: "D", v: (r) => r.d, f: (r) => formatInt(r.d) },
      { k: "l", h: "L", low: true, v: (r) => r.l, f: (r) => formatInt(r.l) },
      { k: "gf", h: "GF", best: true, v: (r) => r.gf, f: (r) => formatInt(r.gf) },
      { k: "ga", h: "GA", low: true, best: true, v: (r) => r.ga, f: (r) => formatInt(r.ga) },
      { k: "gd", h: "GD", best: true, v: (r) => r.gd, f: (r) => formatSignedInt(r.gd) },
      { k: "pts", h: "Pts", best: true, v: (r) => r.pts, f: (r) => formatInt(r.pts) },
      { k: "ppg", h: "PPG", best: true, dec: 2, v: (r) => r.ppg },
      { k: "win", h: "Win%", best: true, v: (r) => r.winPct, f: (r) => formatPercent(r.winPct) },
      { k: "xg", h: "xG", dec: 2, v: (r) => r.xg },
      { k: "xga", h: "xGA", low: true, dec: 2, v: (r) => r.xga },
      { k: "xgd", h: "xGD", sign: true, dec: 2, v: (r) => r.xgd },
      { k: "cs", h: "CS", best: true, v: (r) => r.cs, f: (r) => formatInt(r.cs) },
      { k: "csPct", h: "CS%", v: (r) => r.csPct, f: (r) => formatPercent(r.csPct) },
    ],
    []
  );

  if (!dossier || seasonsDesc.length === 0) {
    return (
      <Missing>
        {tr(lang, "No seasonal data available to compare.", "ไม่มีข้อมูลฤดูกาลสำหรับเปรียบเทียบ")}
      </Missing>
    );
  }

  const firstBench = benchmarkRows[0];
  const secondBench = benchmarkRows[1];
  const ptsDiff = firstBench && secondBench ? firstBench.pts - secondBench.pts : null;
  const gdDiff = firstBench && secondBench ? firstBench.gd - secondBench.gd : null;
  const xLabels = Array.from({ length: alignN }, (_, i) => `M${i + 1}`);

  return (
    <>
      <section>
        <div className="dx-sechead">
          <div>
            <h2>{tr(lang, "Compare Club Seasons", "เปรียบเทียบข้ามฤดูกาล")}</h2>
            <p className="dx-lede">
              {tr(lang, "Pick up to 4 seasons to overlay pace and aligned benchmarks.", "เลือกได้สูงสุด 4 ฤดูกาลเพื่อเทียบเส้นกราฟและตารางผลงาน")}
            </p>
          </div>
          <div className="dx-ctrls dx-ctrls-tight">
            <button type="button" className="dx-btn" onClick={() => applyPreset("latestBest")}>
              {tr(lang, "Latest vs Best", "ล่าสุด vs ดีสุด")}
            </button>
            <button type="button" className="dx-btn" onClick={() => applyPreset("last3")}>
              {tr(lang, "Last 3", "3 ปีล่าสุด")}
            </button>
            <button type="button" className="dx-btn" onClick={() => applyPreset("latestPrev")}>
              {tr(lang, "Latest vs Prev", "ล่าสุด vs ปีก่อน")}
            </button>
          </div>
        </div>

        <div className="dx-chips" role="group" aria-label={tr(lang, "Select seasons", "เลือกฤดูกาล")}>
          {seasonsDesc.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={selectedSeasons.includes(s)}
              onClick={() => toggleSeason(s)}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="dx-ctrls">
          <Pills
            label={tr(lang, "Chart metric", "ตัวชี้วัดกราฟ")}
            value={cumMetric}
            onChange={setCumMetric}
            options={[
              { v: "pts", label: tr(lang, "Points", "คะแนน") },
              { v: "gd", label: tr(lang, "Goal Difference", "ผลต่างประตู") },
              { v: "xg", label: "xG" },
            ]}
          />
          <label className="dx-range">
            <span>{tr(lang, `Aligned at ${alignN} matches`, `เทียบที่ ${alignN} นัด`)}</span>
            <input
              type="range"
              min={1}
              max={maxAvailableN}
              value={Math.min(alignN, maxAvailableN)}
              onChange={(e) => setAlignN(Number(e.target.value))}
            />
          </label>
          <Tabs
            label={tr(lang, "Table mode", "โหมดตาราง")}
            value={tableMode}
            onChange={setTableMode}
            options={[
              { v: "aligned", label: tr(lang, `Aligned (${alignN}G)`, `เทียบเท่า (${alignN} นัด)`) },
              { v: "full", label: tr(lang, "Full season", "เต็มฤดูกาล") },
            ]}
          />
        </div>

        <Figures
          items={[
            {
              l: tr(lang, "Best Tracked Season", "ฤดูกาลดีที่สุด"),
              v: bestSeasonRow ? formatDecimal(bestSeasonRow.ppg) : "—",
              sub: bestSeasonRow
                ? `${bestSeasonRow.season} · ${formatInt(bestSeasonRow.pts)} pts`
                : "—",
            },
            {
              l: firstBench ? firstBench.season : tr(lang, "Primary Season", "ฤดูกาลหลัก"),
              v: firstBench ? `${formatInt(firstBench.pts)} pts` : "—",
              sub: firstBench ? `${formatDecimal(firstBench.ppg)} PPG · GD ${formatSignedInt(firstBench.gd)}` : "—",
            },
            {
              l: tr(lang, "Points Delta vs 2nd", "ส่วนต่างแต้มเทียบปีที่ 2"),
              v: formatSignedInt(ptsDiff),
              sub: secondBench ? `vs ${secondBench.season}` : "—",
              tone: ptsDiff == null ? undefined : ptsDiff >= 0 ? "up" : "down",
            },
            {
              l: tr(lang, "GD Delta vs 2nd", "ส่วนต่างประตูเทียบปีที่ 2"),
              v: formatSignedInt(gdDiff),
              sub: secondBench ? `vs ${secondBench.season}` : "—",
              tone: gdDiff == null ? undefined : gdDiff >= 0 ? "up" : "down",
            },
          ]}
        />
      </section>

      <Figure
        title={tr(
          lang,
          `Cumulative ${cumMetric.toUpperCase()} Trajectory (First ${alignN} Games)`,
          `เส้นกราฟ ${cumMetric.toUpperCase()} สะสม (${alignN} นัดแรก)`
        )}
        file={`${slug}-compare-${cumMetric}`}
        labels
      >
        {(labels) => (
          <LineChart
            name="Season Comparison Trajectory"
            x={xLabels}
            labels={labels}
            zero
            series={chartSeries}
            show={(v) =>
              cumMetric === "xg"
                ? formatDecimal(v)
                : cumMetric === "gd"
                  ? formatSignedDecimal(v)
                  : Number.isInteger(v)
                    ? formatInt(v)
                    : formatDecimal(v)
            }
          />
        )}
      </Figure>

      <section>
        <h2>{tr(lang, "Season-by-Season Benchmark", "ตารางเทียบผลงานรายฤดูกาล")}</h2>
        <DataTable
          rows={benchmarkRows}
          cols={benchCols}
          id={(r) => r.season}
          head={tr(lang, "Season", "ฤดูกาล")}
          name={(r) => r.season}
        />
      </section>
    </>
  );
}
