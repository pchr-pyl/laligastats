"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useClubDossier } from "@/components/ClubShell";
import { ResultMark } from "@/components/dx/bits";
import { BarChart, LineChart } from "@/components/dx/charts";
import { DataTable, Figure, Figures, Missing, Select, Split, type Col } from "@/components/dx/kit";
import { getCompLabel } from "@/lib/competitions";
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
  computeResultForMatch,
  filterMatchesByComp,
  formatSeasonShort,
  getPlayedMatches,
  getSeasonRowsForComp,
  seasonStartNum,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

function safeAvg(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function OverviewClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

  const allSeasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const seasonOptions = useMemo(() => allSeasonRows.map((r) => r.season), [allSeasonRows]);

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

  const eraAvgs = useMemo(
    () => ({
      pts: safeAvg(eraRows.map((r) => r.pts)),
      ppg: safeAvg(eraRows.map((r) => r.ppg)),
      gf: safeAvg(eraRows.map((r) => r.gf)),
      ga: safeAvg(eraRows.map((r) => r.ga)),
      gd: safeAvg(eraRows.map((r) => r.gd)),
      xg: safeAvg(eraRows.map((r) => r.xg)),
      xga: safeAvg(eraRows.map((r) => r.xga)),
      cs: safeAvg(eraRows.map((r) => r.cleanSheets)),
    }),
    [eraRows]
  );

  const clubHex = dossier?.club?.color || "#cc2a1e";

  const xLabels = useMemo(() => eraRows.map((r) => formatSeasonShort(r.season)), [eraRows]);
  const csPctOf = (r: ClubSeasonRow) =>
    typeof r.cleanSheetPct === "number"
      ? r.cleanSheetPct
      : r.mp > 0 && typeof r.cleanSheets === "number"
        ? (r.cleanSheets / r.mp) * 100
        : null;

  const archiveCols = useMemo<Col<ClubSeasonRow>[]>(
    () => [
      { k: "comp", h: tr(lang, "Comp", "รายการ"), left: true, v: (r) => getCompLabel(r.compGroup, lang, true) },
      { k: "rank", h: tr(lang, "Rk", "อันดับ"), low: true, v: (r) => r.rank, f: (r) => (r.rank != null ? formatInt(r.rank) : "—") },
      { k: "mp", h: "MP", v: (r) => r.mp, f: (r) => formatInt(r.mp) },
      { k: "w", h: "W", v: (r) => r.w, f: (r) => formatInt(r.w) },
      { k: "d", h: "D", v: (r) => r.d, f: (r) => formatInt(r.d) },
      { k: "l", h: "L", low: true, v: (r) => r.l, f: (r) => formatInt(r.l) },
      { k: "gf", h: "GF", best: true, v: (r) => r.gf, f: (r) => formatInt(r.gf) },
      { k: "ga", h: "GA", low: true, best: true, v: (r) => r.ga, f: (r) => formatInt(r.ga) },
      { k: "gd", h: "GD", best: true, v: (r) => r.gd, f: (r) => formatSignedInt(r.gd) },
      { k: "pts", h: "Pts", best: true, v: (r) => r.pts, f: (r) => formatInt(r.pts) },
      { k: "ppg", h: "PPG", best: true, dec: 2, v: (r) => r.ppg },
      { k: "winPct", h: "Win%", best: true, v: (r) => r.winPct, f: (r) => formatPercent(r.winPct) },
      { k: "xg", h: "xG", dec: 2, v: (r) => r.xg },
      { k: "xga", h: "xGA", low: true, dec: 2, v: (r) => r.xga },
      { k: "xgd", h: "xGD", sign: true, dec: 2, v: (r) => r.xgd },
      { k: "xpts", h: "xPts", dec: 2, v: (r) => r.xpts },
      { k: "poss", h: "Poss%", v: (r) => r.possession, f: (r) => (r.possession != null ? formatPercent(r.possession) : "—") },
      { k: "cs", h: "CS", best: true, v: (r) => r.cleanSheets, f: (r) => formatInt(r.cleanSheets) },
      { k: "csPct", h: "CS%", v: (r) => csPctOf(r), f: (r) => formatPercent(csPctOf(r)) },
    ],
    [lang]
  );

  if (!dossier || allSeasonRows.length === 0) {
    return (
      <Missing>
        {tr(
          lang,
          "No seasonal statistics available for this competition filter.",
          "ไม่มีข้อมูลสถิติรายฤดูกาลสำหรับรายการแข่งขันที่เลือก"
        )}
      </Missing>
    );
  }

  const latestMp = latestRow?.mp ?? 0;
  const latestCs = latestRow?.cleanSheets ?? null;
  const latestCsPct = latestRow ? csPctOf(latestRow) : null;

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
    <>
      {/* Era Range & Latest Season Pulse */}
      <section>
        <div className="dx-sechead">
          <div>
            <h2>{tr(lang, "Latest season pulse", "ชีพจรฤดูกาลล่าสุด")}</h2>
            {latestRow && (
              <p className="dx-lede">
                {latestRow.season}
                {latestRow.rank != null ? ` · ${tr(lang, `Rank #${latestRow.rank}`, `อันดับ #${latestRow.rank}`)}` : ""}
                {` · ${formatInt(latestRow.w)}W–${formatInt(latestRow.d)}D–${formatInt(latestRow.l)}L (${formatInt(latestMp)} ${tr(lang, "MP", "นัด")})`}
              </p>
            )}
          </div>
          <Link prefetch={false} href={`/${slug}/season/`} className="dx-btn">
            {tr(lang, "Open full season detail →", "ดูรายละเอียดเต็มฤดูกาล →")}
          </Link>
        </div>

        <div className="dx-ctrls">
          <Select
            label={tr(lang, "From", "ตั้งแต่")}
            value={fromSeason}
            onChange={setFromSeason}
            options={seasonOptions.map((s) => ({ v: s, label: s }))}
          />
          <Select
            label={tr(lang, "To", "ถึง")}
            value={toSeason}
            onChange={setToSeason}
            options={seasonOptions.map((s) => ({ v: s, label: s }))}
          />
          <span className="dx-count">
            {formatInt(eraRows.length)} {tr(lang, "seasons", "ฤดูกาล")}
          </span>
          {last5.length > 0 && (
            <span className="dx-form" aria-label={tr(lang, "Last 5 Form", "ฟอร์ม 5 นัดล่าสุด")}>
              {last5.map((f) =>
                f.res ? (
                  <span key={f.id} title={`${f.opp} (${f.score})`}>
                    <ResultMark r={f.res} />
                  </span>
                ) : null
              )}
            </span>
          )}
        </div>

        {latestRow && latestMp > 0 && (
          <Split
            parts={[
              { k: "w", name: tr(lang, "Win", "ชนะ"), v: latestRow.w, color: "var(--won)", show: formatInt(latestRow.w) },
              { k: "d", name: tr(lang, "Draw", "เสมอ"), v: latestRow.d, color: "var(--drew)", show: formatInt(latestRow.d) },
              { k: "l", name: tr(lang, "Loss", "แพ้"), v: latestRow.l, color: "var(--lost)", show: formatInt(latestRow.l) },
            ]}
          />
        )}

        {latestRow && (
          <Figures
            items={[
              { l: tr(lang, "Points", "คะแนนรวม"), v: formatInt(latestRow.pts), sub: deltaIntSub(latestRow.pts, prevRow?.pts, eraAvgs.pts) },
              { l: tr(lang, "Points Per Game", "แต้มเฉลี่ยต่อนัด"), v: formatDecimal(latestRow.ppg), sub: deltaDecSub(latestRow.ppg, prevRow?.ppg, eraAvgs.ppg) },
              { l: tr(lang, "Goals For (GF)", "ประตูที่ทำได้"), v: formatInt(latestRow.gf), sub: deltaIntSub(latestRow.gf, prevRow?.gf, eraAvgs.gf) },
              { l: tr(lang, "Goals Against (GA)", "ประตูที่เสีย"), v: formatInt(latestRow.ga), sub: deltaIntSub(latestRow.ga, prevRow?.ga, eraAvgs.ga) },
              {
                l: tr(lang, "Goal Difference", "ผลต่างประตูได้-เสีย"),
                v: formatSignedInt(latestRow.gd),
                sub: deltaIntSub(latestRow.gd, prevRow?.gd, eraAvgs.gd),
                tone: latestRow.gd > 0 ? "up" : latestRow.gd < 0 ? "down" : undefined,
              },
              { l: tr(lang, "Expected Goals (xG)", "ค่า xG เกมรุก"), v: formatDecimal(latestRow.xg), sub: deltaDecSub(latestRow.xg, prevRow?.xg, eraAvgs.xg) },
              { l: tr(lang, "Expected GA (xGA)", "ค่า xGA เกมรับ"), v: formatDecimal(latestRow.xga), sub: deltaDecSub(latestRow.xga, prevRow?.xga, eraAvgs.xga) },
              { l: `${tr(lang, "Clean Sheets", "คลีนชีต")} (${formatPercent(latestCsPct)})`, v: formatInt(latestCs), sub: deltaIntSub(latestCs, prevRow?.cleanSheets, eraAvgs.cs) },
              {
                l: tr(lang, "Goals / Match", "ประตูต่อนัด"),
                v: latestRow.mp > 0 ? formatDecimal(latestRow.gf / latestRow.mp) : "—",
                sub: `${tr(lang, "Conceded", "เสีย")} ${latestRow.mp > 0 ? formatDecimal(latestRow.ga / latestRow.mp) : "—"}`,
              },
            ]}
          />
        )}
      </section>

      {/* 4 Multi-Season Trajectory Charts */}
      <section className="dx-grid2">
        <Figure
          title={tr(lang, "Attack Trajectory (GF & xG)", "แนวโน้มเกมรุก (ประตูได้ & xG)")}
          lede={tr(lang, "Goals scored vs Expected Goals across selected seasons", "เปรียบเทียบประตูที่ทำได้จริงกับค่า xG รายฤดูกาล")}
          file={`${slug}-overview-attack`}
          labels
        >
          {(labels) => (
            <BarChart
              name={tr(lang, "Attack Trajectory", "แนวโน้มเกมรุก")}
              x={xLabels}
              xFull={(i) => eraRows[i]?.season}
              labels={labels}
              series={[{ k: "gf", name: "GF", color: clubHex, v: eraRows.map((r) => r.gf) }]}
              line={{ k: "xg", name: "xG", color: "var(--cl-zone)", v: eraRows.map((r) => r.xg ?? null) }}
              show={(v, s) => (s.k === "gf" ? formatInt(v) : formatDecimal(v))}
            />
          )}
        </Figure>

        <Figure
          title={tr(lang, "Defense Trajectory (GA & xGA)", "แนวโน้มเกมรับ (ประตูเสีย & xGA)")}
          lede={tr(lang, "Goals conceded vs Expected Goals Against per season", "เปรียบเทียบประตูที่เสียจริงกับค่า xGA รายฤดูกาล")}
          file={`${slug}-overview-defense`}
          labels
        >
          {(labels) => (
            <BarChart
              name={tr(lang, "Defense Trajectory", "แนวโน้มเกมรับ")}
              x={xLabels}
              xFull={(i) => eraRows[i]?.season}
              labels={labels}
              series={[{ k: "ga", name: "GA", color: "var(--lost)", v: eraRows.map((r) => r.ga) }]}
              line={{ k: "xga", name: "xGA", color: "var(--el-zone)", v: eraRows.map((r) => r.xga ?? null) }}
              show={(v, s) => (s.k === "ga" ? formatInt(v) : formatDecimal(v))}
            />
          )}
        </Figure>

        <Figure
          title={tr(lang, "Points Trend (Pts & xPts)", "แนวโน้มคะแนนสะสม (Pts & xPts)")}
          lede={tr(lang, "Actual points earned alongside Expected Points across seasons", "คะแนนจริงเทียบกับคะแนนคาดหวัง (xPts) ในแต่ละฤดูกาล")}
          file={`${slug}-overview-points`}
          labels
        >
          {(labels) => (
            <LineChart
              name={tr(lang, "Points Trend", "แนวโน้มคะแนนสะสม")}
              x={xLabels}
              xFull={(i) => eraRows[i]?.season}
              labels={labels}
              zero
              series={[
                { k: "pts", name: "Pts", color: clubHex, v: eraRows.map((r) => r.pts) },
                { k: "xpts", name: "xPts", color: "var(--ink-2)", dash: true, v: eraRows.map((r) => r.xpts ?? null) },
              ]}
              show={(v, s) => (s.k === "pts" ? formatInt(v) : formatDecimal(v))}
            />
          )}
        </Figure>

        <Figure
          title={tr(lang, "Win & Clean Sheet Rates", "อัตราชนะ & คลีนชีต (%)")}
          lede={tr(lang, "Seasonal win percentage and clean sheet rate (%)", "เปอร์เซ็นต์การคว้าชัยชนะและเก็บคลีนชีตในแต่ละฤดูกาล")}
          file={`${slug}-overview-rates`}
          labels
        >
          {(labels) => (
            <LineChart
              name={tr(lang, "Win & Clean Sheet Rates", "อัตราชนะและคลีนชีต")}
              x={xLabels}
              xFull={(i) => eraRows[i]?.season}
              labels={labels}
              min={0}
              max={100}
              series={[
                { k: "winPct", name: tr(lang, "Win %", "ชนะ %"), color: "var(--won)", v: eraRows.map((r) => r.winPct) },
                { k: "csPct", name: tr(lang, "Clean Sheet %", "คลีนชีต %"), color: "var(--cl-zone)", v: eraRows.map((r) => csPctOf(r)) },
              ]}
              show={(v) => formatPercent(v)}
            />
          )}
        </Figure>
      </section>

      {/* 20-Column Season-by-Season Archive */}
      <section>
        <h2>{tr(lang, "Season-by-Season Stats", "สถิติรายฤดูกาลแบบละเอียด")}</h2>
        <p className="dx-lede">
          {tr(
            lang,
            `20-column archive (${getCompLabel(compGroup, lang)}) · All decimals formatted strictly to 2 places`,
            `ตารางสถิติ 20 คอลัมน์ (${getCompLabel(compGroup, lang)}) · ทศนิยม 2 ตำแหน่งทุกตัวเลข`
          )}
        </p>
        <DataTable
          rows={eraRows}
          cols={archiveCols}
          id={(r) => `${r.season}-${r.compGroup}`}
          head={tr(lang, "Season", "ฤดูกาล")}
          newest
          name={(r) => (
            <Link prefetch={false} href={`/${slug}/season/?season=${encodeURIComponent(r.season)}`} className="dx-link">
              {r.season}
            </Link>
          )}
        />
      </section>
    </>
  );
}
