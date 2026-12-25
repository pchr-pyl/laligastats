"use client";

import { t } from "@/lib/i18n";
import React, { useMemo } from "react";
import { Calendar, Clock, Sparkles } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import {
  formatBkkDate,
  formatBkkTime,
  formatDecimal,
  formatInt,
  resolveKickoffDate,
} from "@/lib/format";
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
  mode?: "both" | "results" | "fixtures";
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

function isMatchPlayed(m: RoundMatchSummary): boolean {
  return m.status === "played" && m.homeGoals !== null && m.awayGoals !== null;
}

function kickoffSortKey(m: RoundMatchSummary): number {
  const d = resolveKickoffDate(m.date, m.timeUtc, m.timeBkk);
  return d ? d.getTime() : 0;
}

function MatchRowCard({
  match,
  clubsMap,
  lang,
  onClick,
  showMwBadge = false,
}: {
  match: RoundMatchSummary;
  clubsMap: Record<string, ClubInfo>;
  lang: "en" | "th";
  onClick: () => void;
  showMwBadge?: boolean;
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

  const isPlayed = isMatchPlayed(match);
  const homeWon = isPlayed && (match.homeGoals ?? 0) > (match.awayGoals ?? 0);
  const awayWon = isPlayed && (match.awayGoals ?? 0) > (match.homeGoals ?? 0);
  const clickable = match.hasDetail === true;

  const bkkDateLabel = formatBkkDate(
    match.date,
    lang,
    match.timeUtc,
    match.timeBkk
  );
  const bkkTimeLabel = match.timeBkk
    ? formatBkkTime(match.timeBkk)
    : match.timeUtc
      ? formatBkkTime(`${match.timeUtc} UTC`)
      : null;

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
      className={`grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all sm:gap-2.5 sm:px-3 sm:py-2.5 ${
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
      <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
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
            alt=""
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
            className="inline-flex min-w-[52px] items-center justify-center rounded-lg border px-2 py-0.5 font-display text-sm font-bold tabular-nums text-[var(--text)] transition-colors group-hover:border-[var(--brand)] group-hover:text-[var(--brand)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            {formatInt(match.homeGoals)} – {formatInt(match.awayGoals)}
          </span>
        ) : (
          <span
            className="inline-flex min-w-[58px] items-center justify-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <Clock size={10} className="text-[var(--text-muted)]" />
            {bkkTimeLabel || "TBD"}
          </span>
        )}
        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)] whitespace-nowrap">
          {showMwBadge && (
            <span
              className="rounded px-1 py-px text-[10px] font-bold"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand-text)",
              }}
            >
              MW{match.matchweek}
            </span>
          )}
          <span>{bkkDateLabel}</span>
          {isPlayed && bkkTimeLabel && (
            <span className="hidden sm:inline">· {bkkTimeLabel}</span>
          )}
          {match.hasTactical && (
            <span
              title={lang === "th" ? "มีข้อมูลแท็กติก" : "Tactical data available"}
              className="inline-flex items-center text-[var(--brand-text)]"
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
      <div className="flex min-w-0 items-center justify-start gap-1.5 sm:gap-2">
        {awayLogo && (
          <img
            src={awayLogo}
            alt=""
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
  mode = "both",
}: RoundMatchesProps) {
  const lang = useAppStore((s) => s.lang);
  const totalMw = data.totalMatchweeks || 38;

  const {
    primaryResultsMw,
    primaryResults,
    recentPrevMw,
    recentPrevResults,
    fixturesMw,
    upcomingFixtures,
  } = useMemo(() => {
    const currentMatches = getMatchesForMw(data, selectedMw);
    const playedInSelected = currentMatches
      .filter(isMatchPlayed)
      .sort((a, b) => kickoffSortKey(b) - kickoffSortKey(a));
    const upcomingInSelected = currentMatches
      .filter((m) => !isMatchPlayed(m))
      .sort((a, b) => kickoffSortKey(a) - kickoffSortKey(b));

    // Case 1: Mixed / In-Progress Matchweek (e.g. MW16 has 1 completed FT + 9 scheduled)
    if (playedInSelected.length > 0 && upcomingInSelected.length > 0) {
      const prevMw = selectedMw > 1 ? selectedMw - 1 : null;
      const prevPlayed = prevMw
        ? getMatchesForMw(data, prevMw)
            .filter(isMatchPlayed)
            .sort((a, b) => kickoffSortKey(b) - kickoffSortKey(a))
        : [];
      return {
        primaryResultsMw: selectedMw,
        primaryResults: playedInSelected,
        recentPrevMw: prevPlayed.length > 0 ? prevMw : null,
        recentPrevResults: prevPlayed,
        fixturesMw: selectedMw,
        upcomingFixtures: upcomingInSelected,
      };
    }

    // Case 2: Fully Played Matchweek (e.g. MW15 or completed historical season)
    if (playedInSelected.length > 0 && upcomingInSelected.length === 0) {
      const nextMw = selectedMw < totalMw ? selectedMw + 1 : null;
      const nextUpcoming = nextMw
        ? getMatchesForMw(data, nextMw)
            .filter((m) => !isMatchPlayed(m))
            .sort((a, b) => kickoffSortKey(a) - kickoffSortKey(b))
        : [];
      return {
        primaryResultsMw: selectedMw,
        primaryResults: playedInSelected,
        recentPrevMw: null,
        recentPrevResults: [] as RoundMatchSummary[],
        fixturesMw: nextMw ?? selectedMw,
        upcomingFixtures: nextUpcoming,
      };
    }

    // Case 3: Fully Unplayed Matchweek
    const prevMw = selectedMw > 1 ? selectedMw - 1 : null;
    const prevPlayed = prevMw
      ? getMatchesForMw(data, prevMw)
          .filter(isMatchPlayed)
          .sort((a, b) => kickoffSortKey(b) - kickoffSortKey(a))
      : [];
    return {
      primaryResultsMw: prevMw ?? selectedMw,
      primaryResults: prevPlayed,
      recentPrevMw: null,
      recentPrevResults: [] as RoundMatchSummary[],
      fixturesMw: selectedMw,
      upcomingFixtures: upcomingInSelected,
    };
  }, [data, selectedMw, totalMw]);

  const allCompletedResults = useMemo(
    () => [...primaryResults, ...recentPrevResults],
    [primaryResults, recentPrevResults]
  );

  const totalGoals = useMemo(() => {
    return primaryResults.reduce((acc, m) => {
      if (m.homeGoals !== null && m.awayGoals !== null) {
        return acc + m.homeGoals + m.awayGoals;
      }
      return acc;
    }, 0);
  }, [primaryResults]);

  const resultsIds = useMemo(
    () => allCompletedResults.filter((m) => m.hasDetail === true).map((m) => m.id),
    [allCompletedResults]
  );
  const fixturesIds = useMemo(
    () => upcomingFixtures.filter((m) => m.hasDetail === true).map((m) => m.id),
    [upcomingFixtures]
  );

  const resultsCard = (
    <div id="latest-results" className="card-surface scroll-mt-20 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg font-bold text-[var(--text)]">
            {lang === "th"
              ? `ผลล่าสุด · สัปดาห์ที่ ${primaryResultsMw}`
              : `Latest Results · Matchweek ${primaryResultsMw}`}
          </h2>
        </div>
        <span
          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
          style={{
            backgroundColor: "var(--brand-soft)",
            color: "var(--brand-text)",
          }}
        >
          {formatInt(totalGoals)} {lang === "th" ? "ประตู" : "goals"}
        </span>
      </div>

      {primaryResults.length === 0 ? (
        <div
          className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--text-muted)]"
          style={{ borderColor: "var(--border)" }}
        >
          {lang === "th"
            ? "ยังไม่มีผลการแข่งขันที่จบแล้วในสัปดาห์นี้"
            : "No completed results for this matchweek yet."}
        </div>
      ) : (
        <div className="space-y-2">
          {primaryResults.map((m) => (
            <MatchRowCard
              key={m.id}
              match={m}
              clubsMap={clubsMap}
              lang={lang}
              showMwBadge={recentPrevResults.length > 0}
              onClick={() => onSelectMatch(m.id, resultsIds)}
            />
          ))}

          {recentPrevMw && recentPrevResults.length > 0 && (
            <div className="pt-2">
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>
                  {lang === "th"
                    ? `สัปดาห์ที่ ${recentPrevMw} (จบแล้ว)`
                    : `Matchweek ${recentPrevMw} · Completed`}
                </span>
                <span className="h-px flex-1 bg-[var(--border)]" />
              </div>
              <div className="space-y-2">
                {recentPrevResults.map((m) => (
                  <MatchRowCard
                    key={m.id}
                    match={m}
                    clubsMap={clubsMap}
                    lang={lang}
                    onClick={() => onSelectMatch(m.id, resultsIds)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const fixturesCard = (
    <div id="fixtures" className="card-surface scroll-mt-20 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-[var(--text)]">
          {lang === "th"
            ? `โปรแกรมแข่งขัน · สัปดาห์ที่ ${fixturesMw}`
            : `Upcoming Fixtures · Matchweek ${fixturesMw}`}
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
          <Calendar size={11} />
          {lang === "th" ? "เวลาไทย (ICT)" : "BKK Time (ICT)"}
        </span>
      </div>

      {upcomingFixtures.length === 0 ? (
        <div
          className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--text-muted)]"
          style={{ borderColor: "var(--border)" }}
        >
          {lang === "th"
            ? "ไม่มีโปรแกรมแข่งขันที่ยังไม่แข่งสำหรับสัปดาห์นี้"
            : "No upcoming fixtures remaining for this matchweek."}
        </div>
      ) : (
        <div className="space-y-2">
          {upcomingFixtures.map((m) => (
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
  );

  if (mode === "results") return resultsCard;
  if (mode === "fixtures") return fixturesCard;

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {resultsCard}
      {fixturesCard}
    </section>
  );
}
