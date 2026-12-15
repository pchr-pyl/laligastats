"use client";

import { t } from "@/lib/i18n";
import React, { useMemo } from "react";
import { Calendar, Clock, Sparkles } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { formatBkkTime, formatDateShort, formatDecimal, formatInt } from "@/lib/format";
import type {
  ClubInfo,
  LeagueMatchweekData,
  RoundMatchSummary,
} from "@/lib/types";

export interface RoundMatchesProps {
  data: LeagueMatchweekData;
  selectedMw: number;
  clubsMap?: Record<string, ClubInfo>;
  onSelectMatch: (matchId: string, matchIds: string[]) => void;
}

function getMatchesForMw(
  data: LeagueMatchweekData,
  mw: number
): RoundMatchSummary[] {
  const fromSnap = data.matchweeks?.[String(mw)]?.matches;
  if (Array.isArray(fromSnap) && fromSnap.length > 0) {
    return fromSnap;
  }
  return (data.fixtures || []).filter((m) => m.matchweek === mw);
}

function MatchRowCard({
  match,
  clubsMap,
  lang,
  onClick,
}: {
  match: RoundMatchSummary;
  clubsMap: Record<string, ClubInfo>;
  lang: "en" | "th";
  onClick: () => void;
}) {
  const homeClub = clubsMap[match.homeSlug];
  const awayClub = clubsMap[match.awaySlug];
  const homeName =
    lang === "th"
      ? match.homeNameTh || homeClub?.nameTh || match.homeName
      : match.homeName;
  const awayName =
    lang === "th"
      ? match.awayNameTh || awayClub?.nameTh || match.awayName
      : match.awayName;
  const homeLogo = match.homeLogo || homeClub?.logo;
  const awayLogo = match.awayLogo || awayClub?.logo;

  const isPlayed =
    match.status === "played" &&
    match.homeGoals !== null &&
    match.awayGoals !== null;
  const homeWon = isPlayed && (match.homeGoals ?? 0) > (match.awayGoals ?? 0);
  const awayWon = isPlayed && (match.awayGoals ?? 0) > (match.homeGoals ?? 0);
  const clickable = match.hasDetail === true;

  return (
    <button
      type="button"
      disabled={!clickable}
      title={
        clickable
          ? undefined
          : lang === "th"
            ? "ไม่มีรายงานรายละเอียดสำหรับแมตช์นี้"
            : "No detailed report for this match"
      }
      onClick={onClick}
      className={`grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
        clickable
          ? "group hover:border-[var(--brand)] hover:shadow-xs cursor-pointer"
          : "cursor-default"
      }`}
      style={{
        backgroundColor: "var(--bg)",
        borderColor: "var(--border-light)",
      }}
    >
      {/* Home Side */}
      <div className="flex min-w-0 items-center justify-end gap-2">
        <span
          className={`truncate text-right text-xs ${
            homeWon
              ? "font-bold text-[var(--text)]"
              : "font-medium text-[var(--text-secondary)]"
          }`}
        >
          {homeName}
        </span>
        {homeLogo && (
          <img
            src={homeLogo}
            alt={homeName}
            width={20}
            height={20}
            className="h-5 w-5 shrink-0 object-contain"
          />
        )}
      </div>

      {/* Center Score or Kickoff */}
      <div className="flex flex-col items-center">
        {isPlayed ? (
          <span
            className="inline-flex min-w-[54px] items-center justify-center rounded-lg border px-2 py-0.5 font-display text-sm font-bold tabular-nums text-[var(--text)] transition-colors group-hover:border-[var(--brand)] group-hover:text-[var(--brand)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            {formatInt(match.homeGoals)} – {formatInt(match.awayGoals)}
          </span>
        ) : (
          <span
            className="inline-flex min-w-[60px] items-center justify-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <Clock size={10} className="text-[var(--text-muted)]" />
            {match.timeBkk
              ? formatBkkTime(match.timeBkk)
              : match.timeUtc
                ? formatBkkTime(match.timeUtc)
                : "TBD"}
          </span>
        )}
        <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
          <span>{formatDateShort(match.date, lang)}</span>
          {match.hasTactical && (
            <span
              title={lang === "th" ? "มีข้อมูลแท็กติก" : "Tactical data available"}
              className="inline-flex items-center text-[var(--brand)]"
            >
              <Sparkles size={10} />
            </span>
          )}
        </div>
      </div>

      {isPlayed && match.fotmobXg && (
        <span className="col-span-3 row-start-2 text-center text-[11px] tabular-nums text-[var(--text-secondary)]">
          {t(lang, "match.fotmobXg")} {formatDecimal(match.fotmobXg.home)} – {formatDecimal(match.fotmobXg.away)}
        </span>
      )}

      {/* Away Side */}
      <div className="flex min-w-0 items-center justify-start gap-2">
        {awayLogo && (
          <img
            src={awayLogo}
            alt={awayName}
            width={20}
            height={20}
            className="h-5 w-5 shrink-0 object-contain"
          />
        )}
        <span
          className={`truncate text-left text-xs ${
            awayWon
              ? "font-bold text-[var(--text)]"
              : "font-medium text-[var(--text-secondary)]"
          }`}
        >
          {awayName}
        </span>
      </div>
    </button>
  );
}

export function RoundMatches({
  data,
  selectedMw,
  clubsMap = {},
  onSelectMatch,
}: RoundMatchesProps) {
  const lang = useAppStore((s) => s.lang);
  const totalMw = data.totalMatchweeks || 38;

  const { resultsMw, fixturesMw, resultsList, fixturesList } = useMemo(() => {
    const currentMatches = getMatchesForMw(data, selectedMw);
    const currentPlayedCount = currentMatches.filter(
      (m) => m.status === "played" && m.homeGoals !== null && m.awayGoals !== null
    ).length;

    // If selectedMw has played results and there is a next MW, show Results = selectedMw & Fixtures = selectedMw + 1.
    // Otherwise if selectedMw > 1, show Results = selectedMw - 1 & Fixtures = selectedMw.
    let resMw = selectedMw;
    let fixMw = Math.min(totalMw, selectedMw + 1);

    if (currentPlayedCount === 0 && selectedMw > 1) {
      resMw = selectedMw - 1;
      fixMw = selectedMw;
    } else if (selectedMw >= totalMw && selectedMw > 1) {
      resMw = selectedMw - 1;
      fixMw = selectedMw;
    }

    return {
      resultsMw: resMw,
      fixturesMw: fixMw,
      resultsList: getMatchesForMw(data, resMw),
      fixturesList: getMatchesForMw(data, fixMw),
    };
  }, [data, selectedMw, totalMw]);

  const totalGoals = useMemo(() => {
    return resultsList.reduce((acc, m) => {
      if (m.homeGoals !== null && m.awayGoals !== null) {
        return acc + m.homeGoals + m.awayGoals;
      }
      return acc;
    }, 0);
  }, [resultsList]);

  const resultsIds = useMemo(
    () => resultsList.filter((m) => m.hasDetail === true).map((m) => m.id),
    [resultsList]
  );
  const fixturesIds = useMemo(
    () => fixturesList.filter((m) => m.hasDetail === true).map((m) => m.id),
    [fixturesList]
  );

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Left: Results */}
      <div className="card-surface p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {lang === "th"
                ? `ผลการแข่งขัน · สัปดาห์ที่ ${resultsMw}`
                : `Results · Matchweek ${resultsMw}`}
            </h2>
          </div>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
            style={{
              backgroundColor: "var(--brand-soft)",
              color: "var(--brand)",
            }}
          >
            {formatInt(totalGoals)} {lang === "th" ? "ประตู" : "goals"}
          </span>
        </div>

        {resultsList.length === 0 ? (
          <div
            className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--text-muted)]"
            style={{ borderColor: "var(--border)" }}
          >
            {lang === "th" ? "ไม่มีผลการแข่งขันในสัปดาห์นี้" : "No results for this matchweek."}
          </div>
        ) : (
          <div className="space-y-2">
            {resultsList.map((m) => (
              <MatchRowCard
                key={m.id}
                match={m}
                clubsMap={clubsMap}
                lang={lang}
                onClick={() => onSelectMatch(m.id, resultsIds)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Right: Fixtures */}
      <div className="card-surface p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            {lang === "th"
              ? `โปรแกรมแข่งขัน · สัปดาห์ที่ ${fixturesMw}`
              : `Fixtures · Matchweek ${fixturesMw}`}
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Calendar size={11} />
            {lang === "th" ? "เวลาไทย (UTC+7)" : "BKK Time (UTC+7)"}
          </span>
        </div>

        {fixturesList.length === 0 ? (
          <div
            className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--text-muted)]"
            style={{ borderColor: "var(--border)" }}
          >
            {lang === "th" ? "ไม่มีโปรแกรมในสัปดาห์นี้" : "No fixtures scheduled for this matchweek."}
          </div>
        ) : (
          <div className="space-y-2">
            {fixturesList.map((m) => (
              <MatchRowCard
                key={m.id}
                match={m}
                clubsMap={clubsMap}
                lang={lang}
                onClick={() => onSelectMatch(m.id, fixturesIds)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
