"use client";

import { t } from "@/lib/i18n";
import React, { useEffect, useMemo, useState } from "react";
import { Calendar, Clock, Filter, MapPin, Search, Users } from "lucide-react";
import { useClubDossier } from "@/components/ClubShell";
import { CompetitionTabs } from "@/components/CompetitionTabs";
import { KpiCard } from "@/components/KpiCard";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { COMP_META, COMP_ORDER, getCompLabel, type CompGroup } from "@/lib/competitions";
import {
  formatBkkDate,
  formatBkkTime,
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
  getResultStyles,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type VenueFilter = "all" | "H" | "A" | "N";
type ResultFilter = "all" | "W" | "D" | "L" | "upcoming";
type SortOrder = "newest" | "oldest";

export function MatchesClient() {
  const { slug, dossier, compGroup, setCompGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const seasons = useMemo(() => {
    if (!dossier) return [];
    const set = new Set<string>(dossier.availableSeasons || []);
    for (const m of dossier.matches || []) set.add(m.season);
    return sortSeasonsDesc(Array.from(set));
  }, [dossier]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const [venueFilter, setVenueFilter] = useState<VenueFilter>("all");
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const { activeMatchId, openMatch, closeMatch } = useMatchUrlSync();

  useEffect(() => {
    if (seasons.length === 0) return;
    setSelectedSeason(seasons[0]);
  }, [slug, seasons]);

  const seasonMatchesAllComps = useMemo(() => {
    if (!dossier || !selectedSeason) return [] as ExtendedClubMatchRow[];
    return (dossier.matches || []).filter(
      (m) => m.season === selectedSeason
    ) as ExtendedClubMatchRow[];
  }, [dossier, selectedSeason]);

  const seasonCompCounts = useMemo(() => {
    const out: Partial<Record<CompGroup, number>> = {};
    for (const c of COMP_ORDER) {
      out[c] = filterMatchesByComp(seasonMatchesAllComps, c).length;
    }
    return out;
  }, [seasonMatchesAllComps]);

  const compMatches = useMemo(
    () => filterMatchesByComp(seasonMatchesAllComps, compGroup),
    [compGroup, seasonMatchesAllComps]
  );

  const summary = useMemo(() => computeSplitFromMatches(compMatches), [compMatches]);

  const nextFixture = useMemo(() => {
    const upcoming = compMatches
      .filter((m) => m.status === "scheduled" || (m.gf === null && m.status !== "postponed"))
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0] ?? null;
  }, [compMatches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = compMatches.filter((m) => {
      if (venueFilter !== "all" && m.venue !== venueFilter) return false;
      const res = computeResultForMatch(m);
      if (resultFilter === "upcoming") {
        if (m.status === "played" && m.gf !== null) return false;
      } else if (resultFilter !== "all" && res !== resultFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.opponentName} ${m.opponentNameTh || ""} ${m.round || ""} ${m.competition}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) =>
      sortOrder === "newest"
        ? b.date.localeCompare(a.date)
        : a.date.localeCompare(b.date)
    );
  }, [compMatches, resultFilter, searchQuery, sortOrder, venueFilter]);

  const modalMatchIds = useMemo(
    () => filteredMatches.filter((m) => m.hasDetail).map((m) => m.id),
    [filteredMatches]
  );

  const accent = getClubAccent(dossier?.club, theme);

  if (!dossier) return null;

  return (
    <div className="space-y-5">
      {/* Season & Competition Selector Bar */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <span>{tr(lang, "Season", "ฤดูกาล")}</span>
            <select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums focus:border-[var(--brand)] focus:outline-none cursor-pointer"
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
          <CompetitionTabs
            value={compGroup}
            onChange={setCompGroup}
            counts={seasonCompCounts}
          />
        </div>

        <span className="text-xs tabular-nums text-[var(--text-muted)]">
          {formatInt(filteredMatches.length)} / {formatInt(compMatches.length)}{" "}
          {tr(lang, "matches shown", "แมตช์ที่แสดง")}
        </span>
      </div>

      {/* 4 Summary KPIs + Next Fixture Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-8">
          <KpiCard
            label={tr(lang, "Matches Played", "ลงสนาม")}
            title={selectedSeason}
            value={formatInt(summary.mp)}
            subtitle={`${formatInt(compMatches.length - summary.mp)} ${tr(lang, "remaining", "นัดที่เหลือ")}`}
            accentColor={accent}
          />
          <KpiCard
            label={tr(lang, "Record", "สถิติ ชนะ-เสมอ-แพ้")}
            title={`${formatPercent(summary.winPct)} ${tr(lang, "Win%", "ชนะ%")}`}
            value={`${formatInt(summary.w)}-${formatInt(summary.d)}-${formatInt(summary.l)}`}
            subtitle={`${formatInt(summary.cleanSheets)} ${tr(lang, "CS", "คลีนชีต")} (${formatPercent(summary.cleanSheetPct)})`}
            accentColor="var(--success)"
          />
          <KpiCard
            label={tr(lang, "Goals & GD", "ประตู & ผลต่าง")}
            title={`${formatInt(summary.gf)} : ${formatInt(summary.ga)}`}
            value={formatSignedInt(summary.gd)}
            subtitle={
              summary.xg !== null
                ? `xG ${formatDecimal(summary.xg)} · xGA ${formatDecimal(summary.xga)}`
                : "—"
            }
            accentColor={summary.gd >= 0 ? "var(--info)" : "var(--danger)"}
          />
          <KpiCard
            label={tr(lang, "Points & PPG", "คะแนน & เฉลี่ย")}
            title={`${formatInt(summary.pts)} ${tr(lang, "Pts", "คะแนน")}`}
            value={formatDecimal(summary.ppg)}
            subtitle={tr(lang, "Points per match", "คะแนนเฉลี่ยต่อนัด")}
            accentColor="var(--warning)"
          />
        </div>

        {/* Next Fixture Card */}
        <div
          className="card-elevated flex flex-col justify-between p-4 lg:col-span-4"
          style={{ borderTopWidth: "3px", borderTopColor: accent }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.07em] text-[var(--text-muted)]">
              {tr(lang, "Next Fixture", "โปรแกรมถัดไป")}
            </span>
            {nextFixture && (
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: "var(--brand-soft)",
                  color: "var(--brand-text)",
                }}
              >
                {getCompLabel(getMatchComp(nextFixture), lang, true)}
              </span>
            )}
          </div>

          {nextFixture ? (
            <button
              type="button"
              disabled={!nextFixture.hasDetail}
              onClick={() => {
                if (nextFixture.hasDetail) openMatch(nextFixture.id);
              }}
              className={`mt-3 flex flex-col gap-2 text-left transition-opacity ${
                nextFixture.hasDetail
                  ? "hover:opacity-85 cursor-pointer"
                  : "cursor-default"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {nextFixture.opponentLogo && (
                    <img
                      src={nextFixture.opponentLogo}
                      alt={nextFixture.opponentName}
                      width={32}
                      height={32}
                      className="h-8 w-8 shrink-0 object-contain"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold text-[var(--text)]">
                      {nextFixture.venue === "H" ? "vs" : "@"}{" "}
                      {lang === "th" && nextFixture.opponentNameTh
                        ? nextFixture.opponentNameTh
                        : nextFixture.opponentName}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {nextFixture.round ||
                        (nextFixture.matchweek
                          ? `${tr(lang, "MW", "นัดที่")} ${formatInt(nextFixture.matchweek)}`
                          : nextFixture.competition)}
                    </div>
                  </div>
                </div>
                <span
                  className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {nextFixture.venue === "H"
                    ? tr(lang, "Home", "เหย้า")
                    : nextFixture.venue === "A"
                      ? tr(lang, "Away", "เยือน")
                      : tr(lang, "Neutral", "สนามกลาง")}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <Calendar size={12} className="text-[var(--text-muted)]" />
                  {formatBkkDate(nextFixture.date, lang, nextFixture.timeUtc, nextFixture.timeBkk)}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-text)]">
                  <Clock size={12} />
                  {formatBkkTime(nextFixture.timeBkk)} {tr(lang, "BKK", "เวลาไทย")}
                </span>
              </div>
            </button>
          ) : (
            <div className="my-auto py-4 text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "All scheduled fixtures for this season filter have been completed.",
                "โปรแกรมแข่งขันทั้งหมดในฤดูกาลนี้แข่งขันครบแล้ว"
              )}
            </div>
          )}
        </div>
      </div>

      {/* Filters Row */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
            <Filter size={13} />
            {tr(lang, "Filters", "ตัวกรอง")}
          </span>

          {/* Venue pills */}
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
            {(["all", "H", "A", "N"] as VenueFilter[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVenueFilter(v)}
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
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
            {(["all", "W", "D", "L", "upcoming"] as ResultFilter[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setResultFilter(r)}
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                style={
                  resultFilter === r
                    ? { backgroundColor: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {r === "all"
                  ? tr(lang, "All", "ทั้งหมด")
                  : r === "upcoming"
                    ? tr(lang, "Upcoming", "ยังไม่แข่ง")
                    : r}
              </button>
            ))}
          </div>

          {/* Sort */}
          <select
            aria-label={tr(lang, "Sort order", "เรียงลำดับ")}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            className="rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold focus:border-[var(--brand)] focus:outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            <option value="newest">{tr(lang, "Newest first", "ล่าสุดก่อน")}</option>
            <option value="oldest">{tr(lang, "Oldest first", "เก่าสุดก่อน")}</option>
          </select>
        </div>

        {/* Opponent search */}
        <div className="relative w-full sm:w-60">
          <Search
            size={13}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(lang, "Filter opponent or round...", "ค้นหาคู่แข่งหรือรอบแข่ง...")}
            className="w-full rounded-lg border py-1.5 pl-8 pr-3 text-xs focus:border-[var(--brand)] focus:outline-none"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          />
        </div>
      </div>

      {/* Match Cards List */}
      {filteredMatches.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-[var(--text-muted)]">
          {tr(
            lang,
            "No matches found matching the current filters.",
            "ไม่พบแมตช์ตามเงื่อนไขตัวกรองที่เลือก"
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredMatches.map((m) => {
            const res = computeResultForMatch(m);
            const resStyle = getResultStyles(res);
            const comp = getMatchComp(m);
            const compMeta = COMP_META[comp];
            const oppLabel =
              lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName;
            const isPlayed = m.status === "played" && m.gf !== null && m.ga !== null;

            return (
              <button
                key={m.id}
                type="button"
                disabled={!m.hasDetail}
                onClick={() => {
                  if (m.hasDetail) openMatch(m.id);
                }}
                className={`card-surface group flex flex-col gap-3 p-4 text-left transition-all ${
                  m.hasDetail
                    ? "hover:-translate-y-0.5 hover:border-[var(--brand)] hover:shadow-md cursor-pointer"
                    : "cursor-default"
                }`}
              >
                {/* Top Meta Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: compMeta.color }}
                    >
                      {getCompLabel(comp, lang, true)}
                    </span>
                    <span className="font-medium text-[var(--text-muted)]">
                      {m.round ||
                        (m.matchweek
                          ? `${tr(lang, "MW", "นัดที่")} ${formatInt(m.matchweek)}`
                          : m.competition)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 tabular-nums text-[var(--text-muted)]">
                    <span>{formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}</span>
                    {m.timeBkk && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)]">
                        <Clock size={11} />
                        {formatBkkTime(m.timeBkk)} ICT
                      </span>
                    )}
                  </div>
                </div>

                {/* Main Score & Opponent Row */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                      style={{
                        backgroundColor: isPlayed ? resStyle.bg : "var(--bg-secondary)",
                        color: isPlayed ? resStyle.color : "var(--text-muted)",
                      }}
                    >
                      {isPlayed ? resStyle.label : m.venue}
                    </span>

                    {m.opponentLogo && (
                      <img
                        src={m.opponentLogo}
                        alt={oppLabel}
                        width={28}
                        height={28}
                        className="h-7 w-7 shrink-0 object-contain"
                      />
                    )}

                    <div className="min-w-0">
                      <div className="truncate font-display text-base font-bold text-[var(--text)] group-hover:text-[var(--brand-text)] transition-colors">
                        {oppLabel}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <MapPin size={10} />
                        <span>
                          {m.venue === "H"
                            ? tr(lang, "Home", "เหย้า")
                            : m.venue === "A"
                              ? tr(lang, "Away", "เยือน")
                              : tr(lang, "Neutral", "สนามกลาง")}
                        </span>
                        {m.formation && <span>· {m.formation}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    {isPlayed ? (
                      <div className="font-display text-2xl font-bold leading-none text-[var(--text)]">
                        {formatInt(m.gf)} – {formatInt(m.ga)}
                      </div>
                    ) : (
                      <div className="rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                        {m.status === "postponed"
                          ? tr(lang, "PPD", "เลื่อน")
                          : formatBkkTime(m.timeBkk)}
                      </div>
                    )}
                    {isPlayed && m.fotmobXg && (
                      <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        {t(lang, "match.fotmobXg")}<br />
                        {formatDecimal(m.venue === "A" ? m.fotmobXg.away : m.fotmobXg.home)} – {formatDecimal(m.venue === "A" ? m.fotmobXg.home : m.fotmobXg.away)}
                      </div>
                    )}
                    {(typeof m.xg === "number" || typeof m.xga === "number") && (
                      <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                        xG {formatDecimal(m.xg)} – {formatDecimal(m.xga)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Technical Details Strip */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] tabular-nums text-[var(--text-muted)]"
                  style={{ borderColor: "var(--border-light)" }}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      {tr(lang, "Poss", "ครองบอล")}:{" "}
                      <strong className="text-[var(--text-secondary)]">
                        {typeof m.possession === "number" ? formatPercent(m.possession) : "—"}
                      </strong>
                    </span>
                    <span>
                      {tr(lang, "Shots", "ยิง")}:{" "}
                      <strong className="text-[var(--text-secondary)]">
                        {formatCountOrDecimal(m.shots)} / {formatCountOrDecimal(m.shotsAgainst)}
                      </strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {typeof m.attendance === "number" && (
                      <span className="inline-flex items-center gap-1">
                        <Users size={11} />
                        {formatInt(m.attendance)}
                      </span>
                    )}
                    {m.referee && <span className="truncate max-w-[140px]">{m.referee}</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={modalMatchIds}
        onSelectMatch={openMatch}
        onClose={closeMatch}
      />
    </div>
  );
}
