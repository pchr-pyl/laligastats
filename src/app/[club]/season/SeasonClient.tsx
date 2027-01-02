"use client";

import React, { useEffect, useMemo, useState } from "react";
import { hasMatchPage } from "@/lib/data";
import { useClubDossier } from "@/components/ClubShell";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { ResultMark } from "@/components/dx/bits";
import { BarChart, LineChart } from "@/components/dx/charts";
import { DataTable, Duel, Figure, Figures, Missing, Select, Split, type Col } from "@/components/dx/kit";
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
  computeResultForMatch,
  computeSplitFromMatches,
  filterMatchesByComp,
  getMatchComp,
  getMatchSaves,
  getMatchSota,
  getPlayedMatches,
  getSeasonRowsForComp,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

export function SeasonClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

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

  const matchSeries = useMemo(() => {
    let cumGd = 0;
    let cumPts = 0;
    return seasonMatches.map((m, i) => {
      const gf = m.gf ?? 0;
      const ga = m.ga ?? 0;
      cumGd += gf - ga;
      const res = computeResultForMatch(m);
      cumPts += res === "W" ? 3 : res === "D" ? 1 : 0;
      return {
        label: m.matchweek ? `MW${m.matchweek}` : `M${i + 1}`,
        full: `${m.matchweek ? `MW${m.matchweek}` : `M${i + 1}`} · ${m.opponentName} (${gf}–${ga})`,
        gf,
        ga,
        cumGd,
        cumPts,
        xg: typeof m.xg === "number" ? m.xg : null,
        xga: typeof m.xga === "number" ? m.xga : null,
        shots: typeof m.shots === "number" ? m.shots : null,
        shotsAgainst: typeof m.shotsAgainst === "number" ? m.shotsAgainst : null,
        sota: getMatchSota(m),
        saves: getMatchSaves(m),
        poss: typeof m.possession === "number" ? m.possession : null,
      };
    });
  }, [seasonMatches]);

  const clubHex = dossier?.club?.color || "#cc2a1e";
  const hasXg = matchSeries.some((x) => x.xg !== null || x.xga !== null);
  const hasShots = matchSeries.some((x) => x.shots !== null || x.shotsAgainst !== null);
  const hasSota = matchSeries.some((x) => x.sota !== null || x.saves !== null);
  const hasPoss = matchSeries.some((x) => x.poss !== null);
  const modalMatchIds = useMemo(
    () => seasonMatches.filter(hasMatchPage).map((m) => m.id),
    [seasonMatches]
  );

  const matchCols = useMemo<Col<ExtendedClubMatchRow>[]>(
    () => [
      { k: "rd", h: tr(lang, "MW/Rd", "นัด/รอบ"), left: true, v: (m) => m.round || (m.matchweek ? `MW ${formatInt(m.matchweek)}` : null) },
      { k: "comp", h: tr(lang, "Comp", "รายการ"), left: true, v: (m) => getCompLabel(getMatchComp(m), lang, true) },
      { k: "venue", h: "V", v: (m) => m.venue },
      {
        k: "opp",
        h: tr(lang, "Opponent", "คู่แข่ง"),
        left: true,
        v: (m) => (lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName),
      },
      {
        k: "res",
        h: tr(lang, "Res", "ผล"),
        v: (m) => computeResultForMatch(m) ?? "",
        f: (m) => {
          const r = computeResultForMatch(m);
          return r ? (
            <span className="dx-scorecell dx-inl">
              <ResultMark r={r} />
              <span>{formatInt(m.gf)}–{formatInt(m.ga)}</span>
            </span>
          ) : (
            "—"
          );
        },
      },
      { k: "gf", h: "GF", v: (m) => m.gf, f: (m) => formatInt(m.gf) },
      { k: "ga", h: "GA", low: true, v: (m) => m.ga, f: (m) => formatInt(m.ga) },
      {
        k: "gd",
        h: "GD",
        v: (m) => (m.gf !== null && m.ga !== null ? m.gf - m.ga : null),
        f: (m) => formatSignedInt(m.gf !== null && m.ga !== null ? m.gf - m.ga : null),
      },
      { k: "xg", h: "xG", dec: 2, v: (m) => m.xg },
      { k: "xga", h: "xGA", low: true, dec: 2, v: (m) => m.xga },
      { k: "sh", h: "Sh", v: (m) => m.shots, f: (m) => formatInt(m.shots) },
      { k: "sha", h: "ShA", low: true, v: (m) => m.shotsAgainst, f: (m) => formatInt(m.shotsAgainst) },
      { k: "poss", h: "Poss%", v: (m) => m.possession, f: (m) => formatPercent(m.possession) },
    ],
    [lang]
  );

  if (!dossier || seasons.length === 0) {
    return (
      <Missing>
        {tr(lang, "No season detail available for this filter.", "ไม่มีข้อมูลฤดูกาลสำหรับตัวกรองนี้")}
      </Missing>
    );
  }

  const mp = seasonRow?.mp ?? overallSplit.mp;
  const pts = seasonRow?.pts ?? overallSplit.pts;
  const ppg = seasonRow?.ppg ?? overallSplit.ppg;
  const gf = seasonRow?.gf ?? overallSplit.gf;
  const ga = seasonRow?.ga ?? overallSplit.ga;
  const gd = seasonRow?.gd ?? overallSplit.gd;
  const xg = seasonRow?.xg ?? overallSplit.xg;
  const xga = seasonRow?.xga ?? overallSplit.xga;
  const cs = seasonRow?.cleanSheets ?? overallSplit.cleanSheets;
  const winPct = seasonRow?.winPct ?? overallSplit.winPct;
  const w = seasonRow?.w ?? overallSplit.w;
  const d = seasonRow?.d ?? overallSplit.d;
  const l = seasonRow?.l ?? overallSplit.l;
  const xLabels = matchSeries.map((x) => x.label);

  return (
    <>
      <section>
        <div className="dx-sechead">
          <div>
            <h2>{tr(lang, `Season detail · ${selectedSeason}`, `เจาะลึกฤดูกาล · ${selectedSeason}`)}</h2>
            <p className="dx-lede">
              {seasonRow?.rank != null ? `${tr(lang, `Rank #${seasonRow.rank}`, `อันดับ #${seasonRow.rank}`)} · ` : ""}
              {formatInt(w)}W–{formatInt(d)}D–{formatInt(l)}L ({formatInt(mp)} {tr(lang, "MP", "นัด")})
              {seasonRow?.manager ? ` · ${tr(lang, "Manager", "ผู้จัดการทีม")}: ${seasonRow.manager}` : ""}
              {seasonRow?.topScorer
                ? ` · ${tr(lang, "Top scorer", "ดาวซัลโว")}: ${seasonRow.topScorer}${typeof seasonRow.topScorerGoals === "number" ? ` (${formatInt(seasonRow.topScorerGoals)})` : ""}`
                : ""}
            </p>
          </div>
          <Select
            label={tr(lang, "Season", "ฤดูกาล")}
            value={selectedSeason}
            onChange={setSelectedSeason}
            options={seasons.map((s) => ({ v: s, label: s }))}
          />
        </div>

        <Figures
          items={[
            { l: tr(lang, "Points", "คะแนน"), v: formatInt(pts), sub: `${formatDecimal(ppg)} PPG` },
            { l: tr(lang, "Record", "สถิติ"), v: `${formatInt(w)}–${formatInt(d)}–${formatInt(l)}`, sub: `${formatPercent(winPct)} ${tr(lang, "Win%", "ชนะ%")}` },
            { l: tr(lang, "Goals", "ประตูได้:เสีย"), v: `${formatInt(gf)}:${formatInt(ga)}`, sub: `GD ${formatSignedInt(gd)}${mp > 0 ? ` · ${formatDecimal(gf / mp)}:${formatDecimal(ga / mp)} ${tr(lang, "per match", "ต่อนัด")}` : ""}`, tone: gd > 0 ? "up" : gd < 0 ? "down" : undefined },
            { l: "xG / xGA", v: `${formatDecimal(xg)} / ${formatDecimal(xga)}`, sub: xg != null && xga != null ? `xGD ${formatSignedDecimal(xg - xga)}` : "—" },
            { l: tr(lang, "Clean Sheets", "คลีนชีต"), v: formatInt(cs), sub: mp > 0 && cs != null ? formatPercent((cs / mp) * 100) : "—" },
          ]}
        />
      </section>

      {/* Home vs Away Split */}
      <section>
        <h2>{tr(lang, "Home vs Away Split", "ผลงานเกมเหย้าเทียบเกมเยือน")}</h2>
        <div className="dx-grid2 dx-gap-s">
          <div>
            <h3>{tr(lang, "Home Form", "ฟอร์มในบ้าน")}</h3>
            {homeSplit.mp > 0 ? (
              <Split
                parts={[
                  { k: "w", name: tr(lang, "Win", "ชนะ"), v: homeSplit.w, color: "var(--won)", show: formatInt(homeSplit.w) },
                  { k: "d", name: tr(lang, "Draw", "เสมอ"), v: homeSplit.d, color: "var(--drew)", show: formatInt(homeSplit.d) },
                  { k: "l", name: tr(lang, "Loss", "แพ้"), v: homeSplit.l, color: "var(--lost)", show: formatInt(homeSplit.l) },
                ]}
              />
            ) : (
              <Missing>—</Missing>
            )}
          </div>
          <div>
            <h3>{tr(lang, "Away Form", "ฟอร์มนอกบ้าน")}</h3>
            {awaySplit.mp > 0 ? (
              <Split
                parts={[
                  { k: "w", name: tr(lang, "Win", "ชนะ"), v: awaySplit.w, color: "var(--won)", show: formatInt(awaySplit.w) },
                  { k: "d", name: tr(lang, "Draw", "เสมอ"), v: awaySplit.d, color: "var(--drew)", show: formatInt(awaySplit.d) },
                  { k: "l", name: tr(lang, "Loss", "แพ้"), v: awaySplit.l, color: "var(--lost)", show: formatInt(awaySplit.l) },
                ]}
              />
            ) : (
              <Missing>—</Missing>
            )}
          </div>
        </div>

        <Duel
          a={tr(lang, "Home", "เหย้า")}
          b={tr(lang, "Away", "เยือน")}
          colors={[clubHex, "var(--ink-2)"]}
          rows={[
            { k: "mp", l: tr(lang, "Matches", "นัด"), a: homeSplit.mp, b: awaySplit.mp, show: (v) => formatInt(v) },
            { k: "ppg", l: tr(lang, "Points / Match", "แต้ม/นัด"), a: homeSplit.ppg, b: awaySplit.ppg, show: (v) => formatDecimal(v) },
            { k: "win", l: tr(lang, "Win %", "ชนะ %"), a: homeSplit.winPct, b: awaySplit.winPct, show: (v) => formatPercent(v) },
            { k: "gf", l: tr(lang, "Goals For", "ประตูได้"), a: homeSplit.gf, b: awaySplit.gf, show: (v) => formatInt(v) },
            { k: "ga", l: tr(lang, "Goals Against", "ประตูเสีย"), a: homeSplit.ga, b: awaySplit.ga, low: true, show: (v) => formatInt(v) },
            { k: "gd", l: tr(lang, "Goal Difference", "ผลต่าง"), a: homeSplit.gd, b: awaySplit.gd, show: (v) => formatSignedInt(v) },
            { k: "cs", l: tr(lang, "Clean Sheets", "คลีนชีต"), a: homeSplit.cleanSheets, b: awaySplit.cleanSheets, show: (v) => formatInt(v) },
            ...(homeSplit.xg !== null || awaySplit.xg !== null
              ? [
                  { k: "xg", l: "xG", a: homeSplit.xg, b: awaySplit.xg, show: (v: number) => formatDecimal(v) },
                  { k: "xga", l: "xGA", a: homeSplit.xga, b: awaySplit.xga, low: true, show: (v: number) => formatDecimal(v) },
                ]
              : []),
          ]}
        />
      </section>

      {/* Match-by-Match Charts */}
      {matchSeries.length > 0 && (
        <section className="dx-grid2">
          <Figure
            title={tr(lang, "Cumulative Points & GD", "แต้มสะสมและผลต่างประตูสะสม")}
            lede={tr(lang, "Running season trajectory match by match", "พัฒนาการสะสมรายนัดตลอดฤดูกาล")}
            file={`${slug}-${selectedSeason}-cumulative`}
            labels
          >
            {(labels) => (
              <LineChart
                name={tr(lang, "Cumulative Trajectory", "กราฟสะสมรายนัด")}
                x={xLabels}
                xFull={(i) => matchSeries[i]?.full}
                labels={labels}
                zero
                series={[
                  { k: "pts", name: tr(lang, "Cum Pts", "แต้มสะสม"), color: clubHex, v: matchSeries.map((x) => x.cumPts) },
                  { k: "gd", name: tr(lang, "Cum GD", "ผลต่างสะสม"), color: "var(--cl-zone)", dash: true, v: matchSeries.map((x) => x.cumGd) },
                ]}
                show={(v, s) => (s.k === "gd" ? formatSignedInt(v) : formatInt(v))}
              />
            )}
          </Figure>

          <Figure
            title={tr(lang, "Goals For vs Against per Match", "ประตูได้-เสียรายนัด")}
            lede={tr(lang, "Attack output and goals conceded each match", "เปรียบเทียบประตูที่ยิงได้และเสียในแต่ละนัด")}
            file={`${slug}-${selectedSeason}-goals`}
            labels
          >
            {(labels) => (
              <BarChart
                name={tr(lang, "Match Goals", "ประตูรายนัด")}
                x={xLabels}
                xFull={(i) => matchSeries[i]?.full}
                labels={labels}
                series={[
                  { k: "gf", name: "GF", color: clubHex, v: matchSeries.map((x) => x.gf) },
                  { k: "ga", name: "GA", color: "var(--lost)", v: matchSeries.map((x) => x.ga) },
                ]}
                show={(v) => formatInt(v)}
              />
            )}
          </Figure>

          {hasXg && (
            <Figure
              title={tr(lang, "Match xG vs xGA", "ค่า xG และ xGA รายนัด")}
              file={`${slug}-${selectedSeason}-xg`}
              labels
            >
              {(labels) => (
                <LineChart
                  name="Match xG vs xGA"
                  x={xLabels}
                  xFull={(i) => matchSeries[i]?.full}
                  labels={labels}
                  zero
                  series={[
                    { k: "xg", name: "xG", color: clubHex, v: matchSeries.map((x) => x.xg) },
                    { k: "xga", name: "xGA", color: "var(--lost)", dash: true, v: matchSeries.map((x) => x.xga) },
                  ]}
                  show={(v) => formatDecimal(v)}
                />
              )}
            </Figure>
          )}

          {hasShots && (
            <Figure
              title={tr(lang, "Shots For vs Against", "โอกาสยิงได้-เสียรายนัด")}
              file={`${slug}-${selectedSeason}-shots`}
              labels
            >
              {(labels) => (
                <BarChart
                  name={tr(lang, "Shots", "โอกาสยิง")}
                  x={xLabels}
                  xFull={(i) => matchSeries[i]?.full}
                  labels={labels}
                  series={[
                    { k: "sh", name: tr(lang, "Shots", "ยิง"), color: clubHex, v: matchSeries.map((x) => x.shots) },
                    { k: "sha", name: tr(lang, "Shots Ag.", "โดนยิง"), color: "var(--ink-2)", v: matchSeries.map((x) => x.shotsAgainst) },
                  ]}
                  show={(v) => formatInt(v)}
                />
              )}
            </Figure>
          )}

          {hasSota && (
            <Figure
              title={tr(lang, "SoT Faced & Saves", "ลูกยิงตรงกรอบที่เจอ & การเซฟ")}
              file={`${slug}-${selectedSeason}-sota-saves`}
              labels
            >
              {(labels) => (
                <BarChart
                  name={tr(lang, "SoT Faced & Saves", "ลูกยิงตรงกรอบที่เจอ & การเซฟ")}
                  x={xLabels}
                  xFull={(i) => matchSeries[i]?.full}
                  labels={labels}
                  series={[
                    { k: "sota", name: "SoTA", color: "var(--ink-2)", v: matchSeries.map((x) => x.sota) },
                    { k: "saves", name: tr(lang, "Saves", "เซฟ"), color: clubHex, v: matchSeries.map((x) => x.saves) },
                  ]}
                  show={(v) => formatInt(v)}
                />
              )}
            </Figure>
          )}

          {hasPoss && (
            <Figure
              title={tr(lang, "Possession % by Match", "เปอร์เซ็นต์ครองบอลรายนัด")}
              file={`${slug}-${selectedSeason}-possession`}
              labels
            >
              {(labels) => (
                <LineChart
                  name={tr(lang, "Possession %", "ครองบอล %")}
                  x={xLabels}
                  xFull={(i) => matchSeries[i]?.full}
                  labels={labels}
                  min={0}
                  max={100}
                  series={[{ k: "poss", name: "Poss%", color: clubHex, v: matchSeries.map((x) => x.poss) }]}
                  show={(v) => formatPercent(v)}
                />
              )}
            </Figure>
          )}
        </section>
      )}

      {/* Season Matchlog Table */}
      <section>
        <h2>{tr(lang, "Season Matchlog", "บันทึกแมตช์ประจำฤดูกาล")}</h2>
        <p className="dx-lede">
          {tr(lang, "Click any match date with a report to open full tactical details.", "คลิกวันที่ของแมตช์ที่มีรายงานเพื่อเปิดรายละเอียดแท็กติก")}
        </p>
        <DataTable
          rows={seasonMatches}
          cols={matchCols}
          id={(m) => m.id}
          head={tr(lang, "Date (BKK)", "วันที่ (ไทย)")}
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
