"use client";

import React, { useEffect, useMemo, useState } from "react";
import { hasMatchPage } from "@/lib/data";
import { useClubDossier } from "@/components/ClubShell";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { ResultMark, Tabs } from "@/components/dx/bits";
import { BarChart, LineChart } from "@/components/dx/charts";
import { DataTable, Figure, Figures, HBars, Missing, Pills, Select, type Col } from "@/components/dx/kit";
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
  formatSeasonShort,
  getAttackMetricForSeason,
  getMatchComp,
  getMatchSot,
  getMiscMetricForSeason,
  getPlayedMatches,
  getSeasonRowsForComp,
  normalizeMetricMap,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
  type LikeForLikeRow,
  type PaceSeasonSummary,
} from "@/app/[club]/_lib/clubHelpers";

type AttackPaceMetric = "pts" | "gf" | "xg" | "shots" | "sot";
type ViewMode = "totals" | "perMatch";

export function AttackClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );
  const attackMap = useMemo(() => normalizeMetricMap(dossier?.attack), [dossier?.attack]);

  const seasons = useMemo(() => {
    const set = new Set<string>([...seasonRows.map((r) => r.season), ...Object.keys(attackMap)]);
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

  const stats = useMemo(() => {
    const mp = seasonRow?.mp ?? seasonMatches.length;
    const gf = attackRow?.gf ?? seasonRow?.gf ?? seasonMatches.reduce((a, m) => a + (m.gf ?? 0), 0);
    const xg = attackRow?.xg ?? seasonRow?.xg ?? null;
    const xgDiff = attackRow?.xgDiff ?? (xg !== null ? gf - xg : null);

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
      (totalShots && totalShots > 0 && totalSot !== null ? (totalSot / totalShots) * 100 : null);
    const conversionPct =
      attackRow?.conversionPct ?? (totalShots && totalShots > 0 ? (gf / totalShots) * 100 : null);
    const sotToGoalPct = totalSot && totalSot > 0 ? (gf / totalSot) * 100 : null;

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
      pkWon,
      npGoals,
    };
  }, [attackRow, miscRow, seasonMatches, seasonRow]);

  const paceRankings = useMemo(() => {
    const raw = computeSeasonPaceRankings(compMatches, paceN);
    return [...raw].sort((a, b) => (b[paceMetric] ?? -Infinity) - (a[paceMetric] ?? -Infinity));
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
      const a = attackMap[r.season];
      const gf = a?.gf ?? r.gf;
      const xg = a?.xg ?? r.xg ?? null;
      const gfPer90 = r.mp > 0 ? gf / r.mp : null;
      const xgPer90 = a?.xgPer90 ?? (xg !== null && r.mp > 0 ? xg / r.mp : null);
      const diff = a?.xgDiff ?? (xg !== null ? gf - xg : null);
      return {
        season: r.season,
        label: formatSeasonShort(r.season),
        gf,
        gfPer90,
        xg,
        xgPer90,
        diff,
        sh90: a?.shotsPer90 ?? r.shotsPer90 ?? null,
        sot90: a?.sotPer90 ?? r.sotPer90 ?? null,
        acc: a?.shotAccuracyPct ?? null,
        conv: a?.conversionPct ?? null,
        poss: r.possession ?? null,
      };
    });
  }, [attackMap, seasonRows]);

  const filteredLog = useMemo(
    () =>
      seasonMatches
        .filter((m) => logVenue === "all" || m.venue === logVenue)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [logVenue, seasonMatches]
  );
  const modalMatchIds = useMemo(
    () => filteredLog.filter(hasMatchPage).map((m) => m.id),
    [filteredLog]
  );

  const clubHex = dossier?.club?.color || "#cc2a1e";

  const paceCols = useMemo<Col<PaceSeasonSummary>[]>(
    () => [
      { k: "mp", h: "MP", v: (r) => r.gamesCount, f: (r) => formatInt(r.gamesCount) },
      { k: "pts", h: "Pts", best: true, v: (r) => r.pts, f: (r) => formatInt(r.pts) },
      { k: "gf", h: "GF", best: true, v: (r) => r.gf, f: (r) => formatInt(r.gf) },
      { k: "xg", h: "xG", dec: 2, v: (r) => r.xg },
      { k: "sh", h: "Sh", v: (r) => r.shots, f: (r) => formatInt(r.shots) },
      { k: "sot", h: "SoT", v: (r) => r.sot, f: (r) => formatInt(r.sot) },
    ],
    []
  );

  const lflCols = useMemo<Col<LikeForLikeRow>[]>(
    () => [
      { k: "venue", h: "V", v: (r) => r.venue },
      { k: "cur", h: formatSeasonShort(selectedSeason), v: (r) => `${formatInt(r.current.gf)}–${formatInt(r.current.ga)}` },
      { k: "prev", h: prevSeason ? formatSeasonShort(prevSeason) : "—", v: (r) => (r.previous ? `${formatInt(r.previous.gf)}–${formatInt(r.previous.ga)}` : "—") },
      { k: "dpts", h: "ΔPts", v: (r) => r.ptsDelta, f: (r) => formatSignedInt(r.ptsDelta) },
      { k: "dgf", h: "ΔGF", v: (r) => r.gfDelta, f: (r) => formatSignedInt(r.gfDelta) },
    ],
    [prevSeason, selectedSeason]
  );

  const seasonCols = useMemo<Col<(typeof perSeasonRows)[number]>[]>(
    () => [
      { k: "gf", h: "GF", best: true, v: (r) => r.gf, f: (r) => formatInt(r.gf) },
      { k: "gf90", h: "GF/90", best: true, dec: 2, v: (r) => r.gfPer90 },
      { k: "xg", h: "xG", dec: 2, v: (r) => r.xg },
      { k: "xg90", h: "xG/90", dec: 2, v: (r) => r.xgPer90 },
      { k: "diff", h: "GF−xG", sign: true, dec: 2, v: (r) => r.diff },
      { k: "sh90", h: "Sh/90", dec: 2, v: (r) => r.sh90 },
      { k: "sot90", h: "SoT/90", dec: 2, v: (r) => r.sot90 },
      { k: "acc", h: "Acc%", v: (r) => r.acc, f: (r) => formatPercent(r.acc) },
      { k: "conv", h: "Conv%", v: (r) => r.conv, f: (r) => formatPercent(r.conv) },
      { k: "poss", h: "Poss%", v: (r) => r.poss, f: (r) => formatPercent(r.poss) },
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
      { k: "gf", h: "GF", v: (m) => m.gf, f: (m) => formatInt(m.gf) },
      { k: "xg", h: "xG", dec: 2, v: (m) => m.xg },
      { k: "diff", h: "GF−xG", sign: true, dec: 2, v: (m) => (m.gf != null && m.xg != null ? m.gf - m.xg : null) },
      { k: "sh", h: "Sh", v: (m) => m.shots, f: (m) => formatInt(m.shots) },
      { k: "sot", h: "SoT", v: (m) => getMatchSot(m), f: (m) => formatInt(getMatchSot(m)) },
      { k: "poss", h: "Poss%", v: (m) => m.possession, f: (m) => formatPercent(m.possession) },
    ],
    [lang]
  );

  if (!dossier || seasons.length === 0) {
    return <Missing>{tr(lang, "No attack data available.", "ไม่มีข้อมูลเกมรุก")}</Missing>;
  }

  const per = viewMode === "perMatch";
  const maxN = Math.max(1, seasonMatches.length || 38);

  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Attacking Profile", "เจาะลึกเกมรุก")}</h2>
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
              l: tr(lang, "Goals Scored", "ประตูที่ทำได้"),
              v: per ? formatDecimal(stats.gfPerMatch) : formatInt(stats.gf),
              sub: `${formatInt(stats.mp)} MP`,
            },
            {
              l: tr(lang, "Expected Goals (xG)", "ค่า xG"),
              v: per ? formatDecimal(stats.xgPerMatch) : formatDecimal(stats.xg),
              sub: tr(lang, "La Liga xG", "xG ลาลีกา"),
            },
            {
              l: tr(lang, "Finishing (GF − xG)", "ความคม (GF − xG)"),
              v: formatSignedDecimal(stats.xgDiff),
              sub:
                stats.xgDiff === null
                  ? "—"
                  : stats.xgDiff >= 0
                    ? tr(lang, "Clinical finishing", "จบสกอร์คมกว่าค่าคาดหวัง")
                    : tr(lang, "Below xG expectation", "ต่ำกว่าค่าคาดหวัง"),
              tone: stats.xgDiff == null ? undefined : stats.xgDiff >= 0 ? "up" : "down",
            },
            {
              l: tr(lang, "Shots / SoT", "โอกาสยิง / ตรงกรอบ"),
              v: per ? formatDecimal(stats.shotsPerMatch) : formatInt(stats.totalShots),
              sub: `SoT: ${per ? formatDecimal(stats.sotPerMatch) : formatInt(stats.totalSot)}`,
            },
            {
              l: tr(lang, "Conversion & Acc", "อัตราเปลี่ยนประตู"),
              v: formatPercent(stats.conversionPct),
              sub: `${tr(lang, "On target", "ตรงกรอบ")}: ${formatPercent(stats.shotAccPct)}`,
            },
            {
              l: tr(lang, "Non-Penalty / PK", "ไม่รวมจุดโทษ / จุดโทษ"),
              v: formatInt(stats.npGoals),
              sub: `${tr(lang, "PK", "จุดโทษ")}: ${formatInt(stats.pkGoals)} / ${formatInt(stats.pkWon)}`,
            },
          ]}
        />
      </section>

      {/* Shot Conversion Funnel */}
      <section>
        <h2>{tr(lang, "Shot Conversion Funnel", "กรวยอัตราการเปลี่ยนลูกยิงเป็นประตู")}</h2>
        <p className="dx-lede">
          {tr(lang, "Progression from total shots to shots on target and goals", "สัดส่วนจากโอกาสยิงทั้งหมดสู่ลูกยิงตรงกรอบและประตู")}
        </p>
        <HBars
          wide
          items={[
            {
              k: "sh",
              name: tr(lang, "1. Total Shots", "1. ยิงทั้งหมด"),
              v: stats.totalShots,
              color: clubHex,
              show: `${formatInt(stats.totalShots)} (100.00%)`,
            },
            {
              k: "sot",
              name: tr(lang, "2. Shots on Target (SoT)", "2. ยิงตรงกรอบ (SoT)"),
              v: stats.totalSot,
              color: "var(--cl-zone)",
              show: `${formatInt(stats.totalSot)} (${formatPercent(stats.shotAccPct)})`,
            },
            {
              k: "gf",
              name: tr(lang, "3. Goals Scored (GF)", "3. ประตูที่ทำได้ (GF)"),
              v: stats.gf,
              color: "var(--won)",
              show: `${formatInt(stats.gf)} (${formatPercent(stats.conversionPct)})`,
            },
          ]}
        />
        <p className="dx-note">
          {tr(lang, "SoT → Goal Rate", "อัตราตรงกรอบเป็นประตู")}: {formatPercent(stats.sotToGoalPct)} ·{" "}
          {tr(lang, "Shots / Goal", "ยิงต่อ 1 ประตู")}:{" "}
          {stats.totalShots && stats.gf > 0 ? formatDecimal(stats.totalShots / stats.gf) : "—"}
        </p>
      </section>

      {/* Season Pace Comparator & Like-for-Like */}
      <section>
        <div className="dx-sechead">
          <div>
            <h2>{tr(lang, "Season Pace Comparator", "เปรียบเทียบสปีดเกมรุกข้ามฤดูกาล")}</h2>
            <p className="dx-lede">
              {tr(lang, `Compare cumulative attacking pace through the first ${paceN} matches`, `เปรียบเทียบผลงานเกมรุกสะสมใน ${paceN} นัดแรกของแต่ละฤดูกาล`)}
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
            { v: "pts", label: "Pts" },
            { v: "gf", label: "GF" },
            { v: "xg", label: "xG" },
            { v: "shots", label: "Sh" },
            { v: "sot", label: "SoT" },
          ]}
        />

        <div className="dx-grid2 dx-gap-s">
          <div>
            <h3>{tr(lang, `Start ranking (after ${paceN} games)`, `อันดับการออกสตาร์ต (${paceN} นัดแรก)`)}</h3>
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

      {/* Multi-Season Attack Charts */}
      <section className="dx-grid2">
        <Figure
          title={tr(lang, "Goals & xG by Season", "ประตูได้และ xG รายฤดูกาล")}
          lede={tr(lang, "Multi-season attacking output vs chance creation", "ผลผลิตประตูเทียบกับการสร้างโอกาส")}
          file={`${slug}-attack-gf-xg`}
          labels
        >
          {(labels) => (
            <BarChart
              name="Goals & xG"
              x={perSeasonRows.map((r) => r.label)}
              xFull={(i) => perSeasonRows[i]?.season}
              labels={labels}
              series={[{ k: "gf", name: "GF", color: clubHex, v: perSeasonRows.map((r) => r.gf) }]}
              line={{ k: "xg", name: "xG", color: "var(--cl-zone)", v: perSeasonRows.map((r) => r.xg) }}
              show={(v, s) => (s.k === "gf" ? formatInt(v) : formatDecimal(v))}
            />
          )}
        </Figure>

        <Figure
          title={tr(lang, "Shots/90 & Accuracy % by Season", "โอกาสยิง/90 และความแม่นยำรายฤดูกาล")}
          file={`${slug}-attack-shots`}
          labels
        >
          {(labels) => (
            <LineChart
              name="Shots/90 & SoT/90"
              x={perSeasonRows.map((r) => r.label)}
              xFull={(i) => perSeasonRows[i]?.season}
              labels={labels}
              zero
              series={[
                { k: "sh90", name: "Shots/90", color: clubHex, v: perSeasonRows.map((r) => r.sh90) },
                { k: "sot90", name: "SoT/90", color: "var(--cl-zone)", v: perSeasonRows.map((r) => r.sot90) },
              ]}
              show={(v) => formatDecimal(v)}
            />
          )}
        </Figure>
      </section>

      {/* Per-Season Attack Table */}
      <section>
        <h2>{tr(lang, "Per-Season Attack Stats", "ตารางสถิติเกมรุกรายฤดูกาล")}</h2>
        <DataTable
          rows={perSeasonRows}
          cols={seasonCols}
          id={(r) => r.season}
          head={tr(lang, "Season", "ฤดูกาล")}
          newest
          name={(r) => r.season}
        />
      </section>

      {/* Shooting Matchlog Browser */}
      <section>
        <div className="dx-sechead">
          <div>
            <h2>{tr(lang, "Shooting Matchlog Browser", "บันทึกการยิงรายนัด")}</h2>
            <p className="dx-lede">{selectedSeason} · {tr(lang, "Click a date to inspect shot map & stats", "คลิกวันที่เพื่อดูแผนที่ลูกยิงและสถิติ")}</p>
          </div>
          <Pills
            label={tr(lang, "Venue", "สนาม")}
            value={logVenue}
            onChange={setLogVenue}
            options={[
              { v: "all", label: tr(lang, "All", "ทั้งหมด") },
              { v: "H", label: "H" },
              { v: "A", label: "A" },
              { v: "N", label: "N" },
            ]}
          />
        </div>
        <DataTable
          rows={filteredLog}
          cols={logCols}
          id={(m) => m.id}
          head={tr(lang, "Date", "วันที่")}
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
