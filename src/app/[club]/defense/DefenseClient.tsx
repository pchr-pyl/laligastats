"use client";

import React, { useEffect, useMemo, useState } from "react";
import { hasMatchPage } from "@/lib/data";
import { useClubDossier } from "@/components/ClubShell";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { ResultMark, Tabs } from "@/components/dx/bits";
import { BarChart, LineChart } from "@/components/dx/charts";
import { DataTable, Figure, Figures, Missing, Pills, Select, type Col } from "@/components/dx/kit";
import { getCompLabel } from "@/lib/competitions";
import {
  formatBkkDate,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import type { SquadPlayerRow } from "@/lib/types";
import { useMatchUrlSync } from "@/app/[club]/_lib/useMatchUrlSync";
import { useAppStore } from "@/store/useAppStore";
import {
  computeLikeForLike,
  computeResultForMatch,
  computeSeasonPaceRankings,
  filterMatchesByComp,
  formatSeasonShort,
  getDefenseMetricForSeason,
  getMatchComp,
  getMatchSaves,
  getMatchSota,
  getPlayedMatches,
  getSeasonRowsForComp,
  normalizeMetricMap,
  normalizePosGroup,
  normalizeSquadMap,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
  type LikeForLikeRow,
  type PaceSeasonSummary,
} from "@/app/[club]/_lib/clubHelpers";

type DefensePaceMetric = "pts" | "ga" | "xga" | "shotsAgainst" | "sotAgainst" | "cs";
type ViewMode = "totals" | "perMatch";

export function DefenseClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );
  const defenseMap = useMemo(() => normalizeMetricMap(dossier?.defense), [dossier?.defense]);

  const seasons = useMemo(() => {
    const set = new Set<string>([...seasonRows.map((r) => r.season), ...Object.keys(defenseMap)]);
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
    const prevented = xga !== null ? xga - ga : null;
    const cs =
      defRow?.cleanSheets ??
      seasonRow?.cleanSheets ??
      seasonMatches.filter((m) => (m.ga ?? 0) === 0).length;
    const csPct = defRow?.cleanSheetPct ?? seasonRow?.cleanSheetPct ?? (mp > 0 ? (cs / mp) * 100 : 0);

    let shaSum = 0;
    let shaCount = 0;
    for (const m of seasonMatches) {
      if (typeof m.shotsAgainst === "number") {
        shaSum += m.shotsAgainst;
        shaCount += 1;
      }
    }
    const shaPer90 = defRow?.shotsAgainstPer90 ?? (shaCount > 0 ? shaSum / shaCount : null);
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

  const perSeasonRows = useMemo(() => {
    return seasonRows.map((r) => {
      const d = defenseMap[r.season];
      const ga = d?.ga ?? r.ga;
      const xga = d?.xga ?? r.xga ?? null;
      const prevented = xga !== null ? xga - ga : null;
      const cs = d?.cleanSheets ?? r.cleanSheets ?? null;
      const csPct =
        d?.cleanSheetPct ??
        r.cleanSheetPct ??
        (r.mp > 0 && cs !== null ? (cs / r.mp) * 100 : null);
      return {
        season: r.season,
        label: formatSeasonShort(r.season),
        ga,
        ga90: d?.gaPer90 ?? (r.mp > 0 ? ga / r.mp : null),
        xga,
        xga90: d?.xgaPer90 ?? (xga !== null && r.mp > 0 ? xga / r.mp : null),
        prevented,
        cs,
        csPct,
        sha90: d?.shotsAgainstPer90 ?? null,
        savePct: d?.savePct ?? null,
        tkl90: d?.tacklesPer90 ?? null,
        int90: d?.interceptionsPer90 ?? null,
      };
    });
  }, [defenseMap, seasonRows]);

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

  const modalMatchIds = useMemo(
    () => seasonMatches.filter(hasMatchPage).map((m) => m.id),
    [seasonMatches]
  );

  const paceCols = useMemo<Col<PaceSeasonSummary>[]>(
    () => [
      { k: "mp", h: "MP", v: (r) => r.gamesCount, f: (r) => formatInt(r.gamesCount) },
      { k: "pts", h: "Pts", best: true, v: (r) => r.pts, f: (r) => formatInt(r.pts) },
      { k: "ga", h: "GA", low: true, best: true, v: (r) => r.ga, f: (r) => formatInt(r.ga) },
      { k: "xga", h: "xGA", low: true, dec: 2, v: (r) => r.xga },
      { k: "cs", h: "CS", best: true, v: (r) => r.cs, f: (r) => formatInt(r.cs) },
      { k: "sha", h: "ShA", low: true, v: (r) => r.shotsAgainst, f: (r) => formatInt(r.shotsAgainst) },
      { k: "sota", h: "SoTA", low: true, v: (r) => r.sotAgainst, f: (r) => formatInt(r.sotAgainst) },
    ],
    []
  );

  const lflCols = useMemo<Col<LikeForLikeRow>[]>(
    () => [
      { k: "venue", h: "V", v: (r) => r.venue },
      { k: "cur", h: formatSeasonShort(selectedSeason), v: (r) => `${formatInt(r.current.gf)}–${formatInt(r.current.ga)}` },
      { k: "prev", h: prevSeason ? formatSeasonShort(prevSeason) : "—", v: (r) => (r.previous ? `${formatInt(r.previous.gf)}–${formatInt(r.previous.ga)}` : "—") },
      { k: "dpts", h: "ΔPts", v: (r) => r.ptsDelta, f: (r) => formatSignedInt(r.ptsDelta) },
      { k: "dga", h: "ΔGA", low: true, v: (r) => r.gaDelta, f: (r) => formatSignedInt(r.gaDelta) },
      { k: "dxga", h: "ΔxGA", low: true, v: (r) => r.xgaDelta, f: (r) => formatSignedDecimal(r.xgaDelta) },
    ],
    [prevSeason, selectedSeason]
  );

  const gkCols = useMemo<Col<SquadPlayerRow>[]>(
    () => [
      { k: "age", h: tr(lang, "Age", "อายุ"), v: (p) => p.age, f: (p) => formatInt(p.age) },
      { k: "apps", h: "Apps", v: (p) => p.appearances, f: (p) => formatInt(p.appearances) },
      { k: "starts", h: "Starts", v: (p) => p.starts, f: (p) => formatInt(p.starts) },
      { k: "min", h: "Min", v: (p) => p.minutes, f: (p) => formatInt(p.minutes) },
      { k: "pass", h: "Pass%", v: (p) => p.passPct, f: (p) => formatPercent(p.passPct) },
    ],
    [lang]
  );

  const seasonCols = useMemo<Col<(typeof perSeasonRows)[number]>[]>(
    () => [
      { k: "ga", h: "GA", low: true, best: true, v: (r) => r.ga, f: (r) => formatInt(r.ga) },
      { k: "ga90", h: "GA/90", low: true, best: true, dec: 2, v: (r) => r.ga90 },
      { k: "xga", h: "xGA", low: true, dec: 2, v: (r) => r.xga },
      { k: "xga90", h: "xGA/90", low: true, dec: 2, v: (r) => r.xga90 },
      { k: "prev", h: "xGA−GA", sign: true, dec: 2, v: (r) => r.prevented },
      { k: "cs", h: "CS", best: true, v: (r) => r.cs, f: (r) => formatInt(r.cs) },
      { k: "csPct", h: "CS%", best: true, v: (r) => r.csPct, f: (r) => formatPercent(r.csPct) },
      { k: "sha90", h: "ShA/90", low: true, dec: 2, v: (r) => r.sha90 },
      { k: "savePct", h: "Save%", v: (r) => r.savePct, f: (r) => formatPercent(r.savePct) },
      { k: "tkl90", h: "Tkl/90", dec: 2, v: (r) => r.tkl90 },
      { k: "int90", h: "Int/90", dec: 2, v: (r) => r.int90 },
    ],
    []
  );

  const logCols = useMemo<Col<ExtendedClubMatchRow>[]>(
    () => [
      { k: "comp", h: tr(lang, "Comp", "รายการ"), left: true, v: (m) => getCompLabel(getMatchComp(m), lang, true) },
      { k: "venue", h: "V", v: (m) => m.venue },
      { k: "opp", h: tr(lang, "Opponent", "คู่แข่ง"), left: true, v: (m) => (lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName) },
      {
        k: "res",
        h: tr(lang, "Res", "ผล"),
        v: (m) => computeResultForMatch(m) ?? "",
        f: (m) => {
          const r = computeResultForMatch(m);
          return r ? <ResultMark r={r} /> : "—";
        },
      },
      { k: "ga", h: "GA", low: true, v: (m) => m.ga, f: (m) => formatInt(m.ga) },
      { k: "xga", h: "xGA", low: true, dec: 2, v: (m) => m.xga },
      {
        k: "prev",
        h: "xGA−GA",
        v: (m) => (typeof m.xga === "number" && m.ga !== null ? m.xga - m.ga : null),
        f: (m) => formatSignedDecimal(typeof m.xga === "number" && m.ga !== null ? m.xga - m.ga : null),
      },
      { k: "sha", h: "ShA", low: true, v: (m) => m.shotsAgainst, f: (m) => formatInt(m.shotsAgainst) },
      { k: "sota", h: "SoTA", low: true, v: (m) => getMatchSota(m), f: (m) => formatInt(getMatchSota(m)) },
      { k: "saves", h: "Saves", v: (m) => getMatchSaves(m), f: (m) => formatInt(getMatchSaves(m)) },
      { k: "cs", h: "CS", v: (m) => (m.ga === 0 ? 1 : 0), f: (m) => (m.ga === 0 ? "✓" : "—") },
    ],
    [lang]
  );

  if (!dossier || seasons.length === 0) {
    return <Missing>{tr(lang, "No defense data available.", "ไม่มีข้อมูลเกมรับ")}</Missing>;
  }

  const per = viewMode === "perMatch";
  const maxN = Math.max(1, seasonMatches.length || 38);

  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Defensive Profile", "เจาะลึกเกมรับ")}</h2>
          <div className="dx-ctrls dx-ctrls-tight">
            <Select
              label={tr(lang, "Season", "ฤดูกาล")}
              value={selectedSeason}
              onChange={setSelectedSeason}
              options={seasons.map((s) => ({ v: s, label: s }))}
            />
            <Tabs
              label={tr(lang, "Display mode", "รูปแบบค่า")}
              value={viewMode}
              onChange={setViewMode}
              options={[
                { v: "totals", label: tr(lang, "Totals", "ยอดรวม") },
                { v: "perMatch", label: tr(lang, "Per match", "ต่อนัด") },
              ]}
            />
          </div>
        </div>

        <Figures
          items={[
            {
              l: tr(lang, "Goals Conceded (GA)", "ประตูที่เสีย"),
              v: per ? formatDecimal(stats.gaPerMatch) : formatInt(stats.ga),
              sub: `${formatInt(stats.mp)} MP`,
            },
            {
              l: tr(lang, "Expected GA (xGA)", "ค่า xGA"),
              v: per ? formatDecimal(stats.xgaPerMatch) : formatDecimal(stats.xga),
              sub: tr(lang, "Chances conceded", "โอกาสที่เปิดให้คู่แข่ง"),
            },
            {
              l: tr(lang, "Goals Prevented (xGA − GA)", "ป้องกันประตูได้ (xGA − GA)"),
              v: formatSignedDecimal(stats.prevented),
              sub:
                stats.prevented === null
                  ? "—"
                  : stats.prevented >= 0
                    ? tr(lang, "Outperforming xGA", "เสียประตูน้อยกว่าค่าคาดหวัง")
                    : tr(lang, "Conceding above xGA", "เสียประตูมากกว่าค่าคาดหวัง"),
              tone: stats.prevented == null ? undefined : stats.prevented >= 0 ? "up" : "down",
            },
            {
              l: tr(lang, "Clean Sheets", "คลีนชีต"),
              v: formatInt(stats.cs),
              sub: formatPercent(stats.csPct),
            },
            {
              l: tr(lang, "Shots Against", "โดนยิง"),
              v: per ? formatDecimal(stats.shaPer90) : formatInt(stats.totalSha),
              sub: `SoTA/90: ${formatDecimal(defRow?.sotAgainstPer90)}`,
            },
            {
              l: tr(lang, "Save %", "อัตราเซฟ"),
              v: formatPercent(stats.savePct),
              sub: tr(lang, "Goalkeeper shot-stopping", "ประสิทธิภาพผู้รักษาประตู"),
            },
          ]}
        />
      </section>

      {/* Pace Comparator & Like-for-Like */}
      <section>
        <div className="dx-sechead">
          <div>
            <h2>{tr(lang, "Defensive Pace Comparator", "เปรียบเทียบความเหนียวแน่นข้ามฤดูกาล")}</h2>
            <p className="dx-lede">
              {tr(lang, `First ${paceN} matches ranked across club eras`, `เปรียบเทียบเกมรับใน ${paceN} นัดแรกของแต่ละฤดูกาล`)}
            </p>
          </div>
          <label className="dx-range">
            <span>{tr(lang, `First ${paceN} games`, `${paceN} นัดแรก`)}</span>
            <input
              type="range"
              min={1}
              max={maxN}
              value={Math.min(paceN, maxN)}
              onChange={(e) => setPaceN(Number(e.target.value))}
            />
          </label>
        </div>

        <Pills
          label={tr(lang, "Rank by", "เรียงตาม")}
          value={paceMetric}
          onChange={setPaceMetric}
          options={[
            { v: "ga", label: "GA" },
            { v: "xga", label: "xGA" },
            { v: "cs", label: "CS" },
            { v: "pts", label: "Pts" },
            { v: "shotsAgainst", label: "ShA" },
            { v: "sotAgainst", label: "SoTA" },
          ]}
        />

        <div className="dx-grid2 dx-gap-s">
          <div>
            <h3>{tr(lang, `Defensive start ranking (${paceN} games)`, `อันดับเกมรับช่วงออกสตาร์ต (${paceN} นัด)`)}</h3>
            <DataTable
              rows={paceRankings}
              cols={paceCols}
              id={(r) => r.season}
              head={tr(lang, "Season", "ฤดูกาล")}
              rowAttr={(r) => ({ "data-me": r.season === selectedSeason ? "" : undefined })}
              name={(r) => r.season}
            />
          </div>
          <div>
            <h3>
              {tr(
                lang,
                `Like-for-like fixtures (${selectedSeason} vs ${prevSeason ?? "—"})`,
                `เทียบคู่แข่งเดียวกัน (${selectedSeason} vs ${prevSeason ?? "—"})`
              )}
            </h3>
            <DataTable
              rows={likeForLike}
              cols={lflCols}
              id={(r) => r.key}
              head={tr(lang, "Opponent", "คู่แข่ง")}
              name={(r) => (lang === "th" && r.opponentNameTh ? r.opponentNameTh : r.opponentName)}
            />
          </div>
        </div>
      </section>

      {/* Multi-Season Defense Charts */}
      <section className="dx-grid2">
        <Figure
          title={tr(lang, "GA & xGA by Season", "ประตูที่เสียและ xGA รายฤดูกาล")}
          file={`${slug}-defense-ga-xga`}
          labels
        >
          {(labels) => (
            <BarChart
              name="GA & xGA"
              x={perSeasonRows.map((r) => r.label)}
              xFull={(i) => perSeasonRows[i]?.season}
              labels={labels}
              series={[{ k: "ga", name: "GA", color: "var(--lost)", v: perSeasonRows.map((r) => r.ga) }]}
              line={{ k: "xga", name: "xGA", color: "var(--el-zone)", v: perSeasonRows.map((r) => r.xga) }}
              show={(v, s) => (s.k === "ga" ? formatInt(v) : formatDecimal(v))}
            />
          )}
        </Figure>

        <Figure
          title={tr(lang, "Clean Sheet % & Save %", "อัตราคลีนชีตและอัตราเซฟ (%)")}
          file={`${slug}-defense-rates`}
          labels
        >
          {(labels) => (
            <LineChart
              name="CS% & Save%"
              x={perSeasonRows.map((r) => r.label)}
              xFull={(i) => perSeasonRows[i]?.season}
              labels={labels}
              min={0}
              max={100}
              series={[
                { k: "cs", name: "CS%", color: "var(--won)", v: perSeasonRows.map((r) => r.csPct) },
                { k: "save", name: "Save%", color: "var(--cl-zone)", dash: true, v: perSeasonRows.map((r) => r.savePct) },
              ]}
              show={(v) => formatPercent(v)}
            />
          )}
        </Figure>
      </section>

      {/* Goalkeepers */}
      {goalkeepers.length > 0 && (
        <section>
          <h2>{tr(lang, "Goalkeepers", "ผู้รักษาประตู")}</h2>
          <DataTable
            rows={goalkeepers}
            cols={gkCols}
            id={(p) => p.name}
            head={tr(lang, "Goalkeeper", "ผู้รักษาประตู")}
            name={(p) => p.name}
          />
        </section>
      )}

      {/* Per-Season Defense Table */}
      <section>
        <h2>{tr(lang, "Per-Season Defense Stats", "ตารางสถิติเกมรับรายฤดูกาล")}</h2>
        <DataTable
          rows={perSeasonRows}
          cols={seasonCols}
          id={(r) => r.season}
          head={tr(lang, "Season", "ฤดูกาล")}
          newest
          name={(r) => r.season}
        />
      </section>

      {/* Defensive Matchlog */}
      <section>
        <h2>{tr(lang, "Defensive Matchlog", "บันทึกเกมรับรายนัด")}</h2>
        <DataTable
          rows={seasonMatches}
          cols={logCols}
          id={(m) => m.id}
          head={tr(lang, "Date", "วันที่")}
          newest
          name={(m) =>
            hasMatchPage(m) ? (
              <button type="button" className="dx-link" onClick={() => openMatch(m.id)}>
                {formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}
              </button>
            ) : (
              <span>{formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}</span>
            )
          }
        />
      </section>

      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={modalMatchIds}
        onSelectMatch={openMatch}
        onClose={closeMatch}
      />
    </>
  );
}
