"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useClubDossier } from "@/components/ClubShell";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { ResultMark } from "@/components/dx/bits";
import { DataTable, Figures, Missing, Pills, Select, type Col } from "@/components/dx/kit";
import { getCompLabel } from "@/lib/competitions";
import { formatBkkDate, formatDecimal, formatInt } from "@/lib/format";
import { useMatchUrlSync } from "@/app/[club]/_lib/useMatchUrlSync";
import { useAppStore } from "@/store/useAppStore";
import {
  computeResultForMatch,
  filterMatchesByComp,
  getDayOfWeekShort,
  getDefenseMetricForSeason,
  getMatchComp,
  getMiscMetricForSeason,
  getPlayedMatches,
  getSeasonRowsForComp,
  normalizeMetricMap,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type VenueFilter = "all" | "H" | "A" | "N";
type ResultFilter = "all" | "W" | "D" | "L";

function sumOptional(
  rows: ExtendedClubMatchRow[],
  getter: (m: ExtendedClubMatchRow) => number | null | undefined
): number | null {
  let sum = 0;
  let found = false;
  for (const m of rows) {
    const v = getter(m);
    if (typeof v === "number" && Number.isFinite(v)) {
      sum += v;
      found = true;
    }
  }
  return found ? sum : null;
}

export function MiscClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );
  const miscMap = useMemo(() => normalizeMetricMap(dossier?.misc), [dossier?.misc]);

  const seasons = useMemo(() => {
    const set = new Set<string>([...seasonRows.map((r) => r.season), ...Object.keys(miscMap)]);
    return sortSeasonsDesc(Array.from(set));
  }, [miscMap, seasonRows]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const [venueFilter, setVenueFilter] = useState<VenueFilter>("all");
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const { activeMatchId, openMatch, closeMatch } = useMatchUrlSync();

  useEffect(() => {
    if (seasons.length === 0) return;
    setSelectedSeason(seasons[0]);
  }, [slug, seasons]);

  const seasonMatches = useMemo(() => {
    if (!dossier || !selectedSeason) return [] as ExtendedClubMatchRow[];
    return getPlayedMatches(filterMatchesByComp(dossier.matches || [], compGroup))
      .filter((m) => m.season === selectedSeason)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [compGroup, dossier, selectedSeason]);

  const filteredMatches = useMemo(() => {
    return seasonMatches.filter((m) => {
      if (venueFilter !== "all" && m.venue !== venueFilter) return false;
      const res = computeResultForMatch(m);
      if (resultFilter !== "all" && res !== resultFilter) return false;
      return true;
    });
  }, [resultFilter, seasonMatches, venueFilter]);

  const miscRow = useMemo(
    () => (dossier && selectedSeason ? getMiscMetricForSeason(dossier, selectedSeason) : null),
    [dossier, selectedSeason]
  );
  const defRow = useMemo(
    () => (dossier && selectedSeason ? getDefenseMetricForSeason(dossier, selectedSeason) : null),
    [dossier, selectedSeason]
  );
  const seasonRow = useMemo(
    () => seasonRows.find((r) => r.season === selectedSeason) ?? null,
    [seasonRows, selectedSeason]
  );

  const kpis = useMemo(() => {
    const mp = seasonRow?.mp ?? seasonMatches.length;
    const isUnfiltered = venueFilter === "all" && resultFilter === "all";

    const ycMatch = sumOptional(filteredMatches, (m) => m.crdY ?? m.yellowCards);
    const rcMatch = sumOptional(filteredMatches, (m) => m.crdR ?? m.redCards);
    const flsMatch = sumOptional(filteredMatches, (m) => m.fls ?? m.fouls);
    const offMatch = sumOptional(filteredMatches, (m) => m.off ?? m.offsides);
    const crsMatch = sumOptional(filteredMatches, (m) => m.crs ?? m.crosses);
    const intMatch = sumOptional(filteredMatches, (m) => m.int ?? m.interceptions);
    const tklMatch = sumOptional(filteredMatches, (m) => m.tklW ?? m.tacklesWon);

    const yellowCards =
      ycMatch ?? (isUnfiltered ? miscRow?.yellowCards ?? seasonRow?.yellowCards ?? null : null);
    const redCards =
      rcMatch ?? (isUnfiltered ? miscRow?.redCards ?? seasonRow?.redCards ?? null : null);

    const foulsTotal =
      flsMatch ??
      (isUnfiltered && typeof miscRow?.foulsPer90 === "number" && mp > 0
        ? Math.round(miscRow.foulsPer90 * mp)
        : null);
    const foulsPer90 =
      flsMatch !== null && filteredMatches.length > 0
        ? flsMatch / filteredMatches.length
        : isUnfiltered
          ? miscRow?.foulsPer90 ?? null
          : null;

    const offsidesTotal =
      offMatch ??
      (isUnfiltered && typeof miscRow?.offsidesPer90 === "number" && mp > 0
        ? Math.round(miscRow.offsidesPer90 * mp)
        : null);
    const offsidesPer90 =
      offMatch !== null && filteredMatches.length > 0
        ? offMatch / filteredMatches.length
        : isUnfiltered
          ? miscRow?.offsidesPer90 ?? null
          : null;

    return {
      yellowCards,
      redCards,
      foulsTotal,
      foulsPer90,
      offsidesTotal,
      offsidesPer90,
      crossesTotal: crsMatch,
      interceptionsTotal: intMatch,
      tacklesWonTotal: tklMatch,
      intPer90: isUnfiltered ? defRow?.interceptionsPer90 ?? null : null,
      tklPer90: isUnfiltered ? defRow?.tacklesPer90 ?? null : null,
    };
  }, [defRow, filteredMatches, miscRow, resultFilter, seasonMatches.length, seasonRow, venueFilter]);

  const modalMatchIds = useMemo(
    () => filteredMatches.filter((m) => m.hasDetail).map((m) => m.id),
    [filteredMatches]
  );

  const cols = useMemo<Col<ExtendedClubMatchRow>[]>(
    () => [
      { k: "day", h: tr(lang, "Day", "วัน"), v: (m) => getDayOfWeekShort(m.date, lang) },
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
      { k: "yc", h: "CrdY", low: true, v: (m) => m.crdY ?? m.yellowCards, f: (m) => formatInt(m.crdY ?? m.yellowCards) },
      { k: "rc", h: "CrdR", low: true, v: (m) => m.crdR ?? m.redCards, f: (m) => formatInt(m.crdR ?? m.redCards) },
      { k: "fls", h: "Fls", low: true, v: (m) => m.fls ?? m.fouls, f: (m) => formatInt(m.fls ?? m.fouls) },
      { k: "off", h: "Off", low: true, v: (m) => m.off ?? m.offsides, f: (m) => formatInt(m.off ?? m.offsides) },
      { k: "crs", h: "Crs", v: (m) => m.crs ?? m.crosses, f: (m) => formatInt(m.crs ?? m.crosses) },
      { k: "int", h: "Int", v: (m) => m.int ?? m.interceptions, f: (m) => formatInt(m.int ?? m.interceptions) },
      { k: "tkl", h: "TklW", v: (m) => m.tklW ?? m.tacklesWon, f: (m) => formatInt(m.tklW ?? m.tacklesWon) },
    ],
    [lang]
  );

  if (!dossier || seasons.length === 0) {
    return (
      <Missing>
        {tr(lang, "No miscellaneous match data available.", "ไม่มีข้อมูลสถิติวินัยและอื่นๆ")}
      </Missing>
    );
  }

  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Discipline & Physicality", "วินัยและสถิติเสริม")}</h2>
          <span className="dx-count">
            {formatInt(filteredMatches.length)} {tr(lang, "matches", "นัด")}
          </span>
        </div>

        <div className="dx-ctrls">
          <Select
            label={tr(lang, "Season", "ฤดูกาล")}
            value={selectedSeason}
            onChange={setSelectedSeason}
            options={seasons.map((s) => ({ v: s, label: s }))}
          />
          <Pills
            label={tr(lang, "Venue", "สนาม")}
            value={venueFilter}
            onChange={setVenueFilter}
            options={[
              { v: "all", label: tr(lang, "All", "ทั้งหมด") },
              { v: "H", label: tr(lang, "Home", "เหย้า") },
              { v: "A", label: tr(lang, "Away", "เยือน") },
              { v: "N", label: tr(lang, "Neutral", "กลาง") },
            ]}
          />
          <Pills
            label={tr(lang, "Result", "ผลการแข่ง")}
            value={resultFilter}
            onChange={setResultFilter}
            options={[
              { v: "all", label: tr(lang, "All", "ทั้งหมด") },
              { v: "W", label: "W" },
              { v: "D", label: "D" },
              { v: "L", label: "L" },
            ]}
          />
        </div>

        <Figures
          items={[
            { l: tr(lang, "Yellow Cards", "ใบเหลือง"), v: formatInt(kpis.yellowCards) },
            { l: tr(lang, "Red Cards", "ใบแดง"), v: formatInt(kpis.redCards) },
            {
              l: tr(lang, "Fouls Committed", "ทำฟาวล์"),
              v: formatInt(kpis.foulsTotal),
              sub: kpis.foulsPer90 != null ? `${formatDecimal(kpis.foulsPer90)} / 90` : "—",
            },
            {
              l: tr(lang, "Offsides", "ล้ำหน้า"),
              v: formatInt(kpis.offsidesTotal),
              sub: kpis.offsidesPer90 != null ? `${formatDecimal(kpis.offsidesPer90)} / 90` : "—",
            },
            {
              l: tr(lang, "Tackles Won", "เข้าสกัดสำเร็จ"),
              v: formatInt(kpis.tacklesWonTotal),
              sub: kpis.tklPer90 != null ? `${formatDecimal(kpis.tklPer90)} / 90` : "—",
            },
            {
              l: tr(lang, "Interceptions", "ตัดบอล"),
              v: formatInt(kpis.interceptionsTotal),
              sub: kpis.intPer90 != null ? `${formatDecimal(kpis.intPer90)} / 90` : "—",
            },
          ]}
        />
      </section>

      <section>
        <h2>{tr(lang, "Miscellaneous Matchlog", "บันทึกสถิติวินัยรายนัด")}</h2>
        <DataTable
          rows={filteredMatches}
          cols={cols}
          id={(m) => m.id}
          head={tr(lang, "Date", "วันที่")}
          name={(m) =>
            m.hasDetail ? (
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
