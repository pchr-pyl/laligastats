"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useClubDossier } from "@/components/ClubShell";
import { KpiCard } from "@/components/KpiCard";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { getCompLabel } from "@/lib/competitions";
import {
  formatBkkDate,
  formatBkkTime,
  formatDecimal,
  formatInt,
} from "@/lib/format";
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
  getResultStyles,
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
    const set = new Set<string>([
      ...seasonRows.map((r) => r.season),
      ...Object.keys(miscMap),
    ]);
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

  // Compute 6 Discipline/Physical KPIs from filtered matchlog, falling back to season misc summary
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

  if (!dossier || seasons.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No miscellaneous match data available.", "ไม่มีข้อมูลสถิติวินัยและอื่นๆ")}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Season + Venue/Result Filters Bar */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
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

          {/* Venue pills */}
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
            {(["all", "H", "A", "N"] as VenueFilter[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVenueFilter(v)}
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                style={
                  venueFilter === v
                    ? { backgroundColor: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {v === "all"
                  ? tr(lang, "All", "ทั้งหมด")
                  : v === "H"
                    ? tr(lang, "Home", "เหย้า")
                    : v === "A"
                      ? tr(lang, "Away", "เยือน")
                      : tr(lang, "Neutral", "กลาง")}
              </button>
            ))}
          </div>

          {/* Result pills */}
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
            {(["all", "W", "D", "L"] as ResultFilter[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setResultFilter(r)}
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                style={
                  resultFilter === r
                    ? { backgroundColor: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {r === "all" ? tr(lang, "All", "ทั้งหมด") : r}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs tabular-nums text-[var(--text-muted)]">
          {formatInt(filteredMatches.length)} {tr(lang, "matches", "นัด")}
        </span>
      </div>

      {/* 6 Discipline / Physical KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label={tr(lang, "Yellow Cards", "ใบเหลือง")}
          title={tr(lang, "Bookings", "จำนวนใบเหลือง")}
          value={formatInt(kpis.yellowCards)}
          subtitle={
            kpis.yellowCards !== null && filteredMatches.length > 0
              ? `${formatDecimal(kpis.yellowCards / filteredMatches.length)} / ${tr(lang, "MP", "นัด")}`
              : "—"
          }
          accentColor="var(--warning)"
        />
        <KpiCard
          label={tr(lang, "Red Cards", "ใบแดง")}
          title={tr(lang, "Dismissals", "จำนวนใบแดง")}
          value={formatInt(kpis.redCards)}
          subtitle={selectedSeason}
          accentColor="var(--danger)"
        />
        <KpiCard
          label={tr(lang, "Fouls", "ทำฟาวล์")}
          title={tr(lang, "Fouls Committed", "จำนวนครั้งที่ฟาวล์")}
          value={formatInt(kpis.foulsTotal)}
          subtitle={
            kpis.foulsPer90 !== null
              ? `${formatDecimal(kpis.foulsPer90)} / 90`
              : "—"
          }
          accentColor="var(--brand)"
        />
        <KpiCard
          label={tr(lang, "Offsides", "ล้ำหน้า")}
          title={tr(lang, "Flagged Offside", "จำนวนครั้งล้ำหน้า")}
          value={formatInt(kpis.offsidesTotal)}
          subtitle={
            kpis.offsidesPer90 !== null
              ? `${formatDecimal(kpis.offsidesPer90)} / 90`
              : "—"
          }
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Crosses", "เปิดบอลเข้ากรอบ")}
          title={tr(lang, "Wide Delivery", "จำนวนการครอส")}
          value={formatInt(kpis.crossesTotal)}
          subtitle={
            kpis.crossesTotal !== null && filteredMatches.length > 0
              ? `${formatDecimal(kpis.crossesTotal / filteredMatches.length)} / ${tr(lang, "MP", "นัด")}`
              : "—"
          }
          accentColor="var(--success)"
        />
        <KpiCard
          label={tr(lang, "Int · Tkl Won", "ตัดบอล · เข้าปะทะชนะ")}
          title={tr(lang, "Defensive Actions", "เกมรับเชิงรุก")}
          value={
            kpis.interceptionsTotal !== null || kpis.tacklesWonTotal !== null
              ? `${formatInt(kpis.interceptionsTotal)} · ${formatInt(kpis.tacklesWonTotal)}`
              : kpis.intPer90 !== null || kpis.tklPer90 !== null
                ? `${formatDecimal(kpis.intPer90)} · ${formatDecimal(kpis.tklPer90)}`
                : "—"
          }
          subtitle={
            kpis.interceptionsTotal !== null || kpis.tacklesWonTotal !== null
              ? tr(lang, "Interceptions · Tackles Won", "ตัดบอล · แท็กเกิลชนะ")
              : tr(lang, "Per 90 (Int · TklW)", "ต่อ 90 นาที (ตัดบอล · ปะทะชนะ)")
          }
          accentColor="var(--chart-neutral)"
        />
      </section>

      {/* 22-Column Miscellaneous Match Log */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Miscellaneous Match Log", "บันทึกสถิติวินัยและลูกตั้งเตะรายนัด")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "22-column discipline, physical, and set-piece ledger · Click any row for Match Center",
                "ตาราง 22 คอลัมน์แสดงใบเหลือง ใบแดง ฟาวล์ ล้ำหน้า ครอส ตัดบอล จุดโทษ · คลิกที่แถวเพื่อดูรายละเอียดแมตช์"
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1340px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
              >
                <th className="sticky left-0 z-10 bg-[var(--bg-secondary)] px-3 py-2.5">{tr(lang, "Date", "วันที่")}</th>
                <th className="px-2.5 py-2.5">{tr(lang, "Time", "เวลา")}</th>
                <th className="px-2.5 py-2.5">{tr(lang, "Comp", "รายการ")}</th>
                <th className="px-2.5 py-2.5">{tr(lang, "Round", "รอบ")}</th>
                <th className="px-2 py-2.5">{tr(lang, "Day", "วัน")}</th>
                <th className="px-2 py-2.5">{tr(lang, "Venue", "สนาม")}</th>
                <th className="px-2 py-2.5 text-center">{tr(lang, "Result", "ผล")}</th>
                <th className="px-2 py-2.5 text-right">GF</th>
                <th className="px-2 py-2.5 text-right">GA</th>
                <th className="px-3 py-2.5">{tr(lang, "Opponent", "คู่แข่ง")}</th>
                <th className="px-2 py-2.5 text-right">CrdY</th>
                <th className="px-2 py-2.5 text-right">CrdR</th>
                <th className="px-2 py-2.5 text-right">2CrdY</th>
                <th className="px-2 py-2.5 text-right">Fls</th>
                <th className="px-2 py-2.5 text-right">Fld</th>
                <th className="px-2 py-2.5 text-right">Off</th>
                <th className="px-2 py-2.5 text-right">Crs</th>
                <th className="px-2 py-2.5 text-right">Int</th>
                <th className="px-2 py-2.5 text-right">TklW</th>
                <th className="px-2 py-2.5 text-right">PKwon</th>
                <th className="px-2 py-2.5 text-right">PKcon</th>
                <th className="px-3 py-2.5 text-right">OG</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatches.map((m) => {
                const res = computeResultForMatch(m);
                const st = getResultStyles(res);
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
                    <td className="sticky left-0 z-10 bg-[var(--surface)] px-3 py-2.5 font-medium text-[var(--text-secondary)]">
                      {formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-muted)]">
                      {formatBkkTime(m.timeBkk)}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                      {getCompLabel(getMatchComp(m), lang, true)}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-muted)]">
                      {m.round || (m.matchweek ? `MW ${formatInt(m.matchweek)}` : "—")}
                    </td>
                    <td className="px-2 py-2.5 text-[var(--text-muted)]">
                      {m.day || getDayOfWeekShort(m.date, lang, m.timeUtc, m.timeBkk)}
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-[var(--text-muted)]">
                      {m.venue}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold">{formatInt(m.gf)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.ga)}</td>
                    <td className="px-3 py-2.5 font-semibold text-[var(--text)]">
                      {lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName}
                    </td>
                    <td className="px-2 py-2.5 text-right text-[var(--warning-text)]">
                      {formatInt(m.crdY ?? m.yellowCards)}
                    </td>
                    <td className="px-2 py-2.5 text-right text-[var(--danger-text)]">
                      {formatInt(m.crdR ?? m.redCards)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      {formatInt(m.twoCrdY ?? m.secondYellow)}
                    </td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.fls ?? m.fouls)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.fld ?? m.fouled)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.off ?? m.offsides)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.crs ?? m.crosses)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.int ?? m.interceptions)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.tklW ?? m.tacklesWon)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.pkWon)}</td>
                    <td className="px-2 py-2.5 text-right">{formatInt(m.pkCon)}</td>
                    <td className="px-3 py-2.5 text-right">{formatInt(m.og ?? m.ownGoals)}</td>
                  </tr>
                );
              })}
              {filteredMatches.length === 0 && (
                <tr>
                  <td colSpan={22} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {tr(lang, "No matches match the current filters.", "ไม่พบแมตช์ตามตัวกรองที่เลือก")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={filteredMatches.filter((m) => m.hasDetail).map((m) => m.id)}
        onSelectMatch={openMatch}
        onClose={closeMatch}
      />
    </div>
  );
}
