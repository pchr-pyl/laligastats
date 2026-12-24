"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Sparkles, RefreshCw, Share2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import {
  fetchClubs,
  fetchClubsCompare,
  fetchInsights,
  fetchLeagueMatchweek,
  fetchManifest,
} from "@/lib/data";
import {
  formatBkkTime,
  formatDateShort,
  formatDecimal,
  formatInt,
  formatSignedDecimal,
} from "@/lib/format";
import { KpiCard } from "@/components/KpiCard";
import { PowerQuadrantSection } from "@/components/insights/PowerQuadrantSection";
import { HeatmapAndHistorySection } from "@/components/insights/HeatmapAndHistorySection";
import { RacesAndTimingSection } from "@/components/insights/RacesAndTimingSection";
import { ForecastAndStorylinesSection } from "@/components/insights/ForecastAndStorylinesSection";
import type {
  ClubCompareEntry,
  ClubInfo,
  InsightsData,
  LeagueMatchweekData,
  ManifestData,
} from "@/lib/types";

function shortSeasonRange(from: string, to: string): string {
  const fmt = (s: string) => {
    const p = s.split("-");
    return p.length === 2 && p[0].length === 4 && p[1].length === 4
      ? `${p[0].slice(2)}/${p[1].slice(2)}`
      : s;
  };
  return `${fmt(from)}–${fmt(to)}`;
}

const ANCHOR_PILLS = [
  { id: "matchweek-pulse", en: "Matchweek Pulse", th: "สรุปประจำสัปดาห์" },
  { id: "power-quadrant", en: "Power Quadrant", th: "กราฟพลัง 20 ทีม" },
  { id: "club-comparisons", en: "Club Comparisons", th: "5 มุมเทียบทีม" },
  { id: "rank-heatmap", en: "Rank Heatmap", th: "แผนที่อันดับ" },
  { id: "start-vs-history", en: "Start vs History", th: "สตาร์ตเทียบอดีต" },
  { id: "manager-tracker", en: "Manager Tracker", th: "ผลงานกุนซือ" },
  { id: "races-xg-luck", en: "Races & xG Luck", th: "ไล่ล่าแต้ม & xG" },
  { id: "timing-drama", en: "Timing & Drama", th: "ช่วงเวลา & ดราม่า" },
  { id: "home-away-forecast", en: "Home/Away & Forecast", th: "เหย้า/เยือน & คาดการณ์" },
  { id: "player-leaders", en: "Player Leaders", th: "ผู้นำสถิตินักเตะ" },
];

export default function InsightsPage() {
  const lang = useAppStore((s) => s.lang);
  const season = useAppStore((s) => s.season);

  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [leagueMw, setLeagueMw] = useState<LeagueMatchweekData | null>(null);
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [clubs, setClubs] = useState<ClubInfo[]>([]);
  const [compareClubs, setCompareClubs] = useState<ClubCompareEntry[]>([]);
  const [scheduleTab, setScheduleTab] = useState<"next" | "results">("next");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      fetchInsights(),
      fetchLeagueMatchweek(season || "2026-2027").catch(() => null),
      fetchManifest().catch(() => null),
      fetchClubs().catch(() => []),
      fetchClubsCompare()
        .then((d) => d.clubs)
        .catch(() => []),
    ])
      .then(([ins, mw, man, clubList, cmpClubs]) => {
        if (cancelled) return;
        setInsights(ins);
        setLeagueMw(mw);
        setManifest(man);
        setClubs(clubList);
        setCompareClubs(cmpClubs);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load insights");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [season]);

  const clubsMap = useMemo(() => {
    const map: Record<string, ClubInfo> = {};
    for (const c of clubs) map[c.slug] = c;
    return map;
  }, [clubs]);

  const standings = useMemo(() => leagueMw?.standings ?? [], [leagueMw]);
  const coverageFrom = manifest?.coverageFrom || insights?.coverageFrom || "2014-2015";

  // Upcoming Schedule & Latest Results for Matchweek Pulse
  const scheduleData = useMemo(() => {
    const allFixtures = leagueMw?.fixtures ?? [];
    const latestMw = insights?.latestMatchweek ?? leagueMw?.latestMatchweek ?? 1;
    const nextMw = Math.min(38, latestMw + 1);

    const nextMatches = allFixtures
      .filter((f) => f.status === "scheduled" && f.matchweek === nextMw)
      .slice(0, 10);
    const fallbackNext =
      nextMatches.length > 0
        ? nextMatches
        : allFixtures.filter((f) => f.status === "scheduled").slice(0, 10);

    const recentResults = allFixtures
      .filter((f) => f.status === "played" && f.matchweek === latestMw)
      .slice(0, 10);
    const fallbackResults =
      recentResults.length > 0
        ? recentResults
        : allFixtures.filter((f) => f.status === "played").slice(-10).reverse();

    return {
      latestMw,
      nextMw: fallbackNext[0]?.matchweek ?? nextMw,
      nextMatches: fallbackNext,
      recentResults: fallbackResults,
    };
  }, [leagueMw, insights]);

  // Derive 5 Weekly Briefing Cards
  const briefingCards = useMemo(() => {
    if (!insights) return null;

    // 1. Title Pace
    const leader = standings[0] ?? null;
    const leaderProj =
      insights.projections?.find((p) => p.slug === leader?.slug) ??
      insights.projections?.[0];
    const titleClubName =
      lang === "th" && (leader?.nameTh || leaderProj?.nameTh)
        ? leader?.nameTh || leaderProj?.nameTh || leader?.club || "—"
        : leader?.club || leaderProj?.name || "—";

    // 2. xG Extremes
    const xgSorted = [...(insights.xgLuck ?? [])].sort(
      (a, b) => (b.attackLuck ?? 0) - (a.attackLuck ?? 0)
    );
    const xgOver = xgSorted[0];
    const xgUnder = xgSorted[xgSorted.length - 1];

    // 3. Hottest Form (Last 5)
    const hottest = [...(insights.formAndStreaks ?? [])].sort(
      (a, b) => b.last5Pts - a.last5Pts || b.unbeatenRun - a.unbeatenRun
    )[0];

    // 4. Pichichi Leader
    const pichichi = insights.playerLeaders?.scorers?.[0];

    // 5. Marquee Next Fixture
    const scheduled = (leagueMw?.fixtures ?? []).filter(
      (f) => f.status === "scheduled"
    );
    const rankMap = new Map(standings.map((s) => [s.slug, s.rank]));
    const marquee = [...scheduled].sort((a, b) => {
      const scoreA = (rankMap.get(a.homeSlug) ?? 15) + (rankMap.get(a.awaySlug) ?? 15);
      const scoreB = (rankMap.get(b.homeSlug) ?? 15) + (rankMap.get(b.awaySlug) ?? 15);
      return scoreA - scoreB;
    })[0];

    return {
      titlePace: {
        title: titleClubName,
        value: leader ? `${formatDecimal(leader.ppg)} PPG` : formatDecimal(leaderProj?.projectedPts),
        subtitle: leaderProj
          ? lang === "th"
            ? `คาดจบ ${formatDecimal(leaderProj.projectedPts)} แต้ม`
            : `Pace: ${formatDecimal(leaderProj.projectedPts)} pts`
          : undefined,
        logo: leader?.logo || leaderProj?.logo,
        href: leader ? `/${leader.slug}/` : undefined,
      },
      xgExtremes: {
        title: xgOver
          ? lang === "th" && xgOver.nameTh
            ? xgOver.nameTh
            : xgOver.name
          : "—",
        value: xgOver ? formatSignedDecimal(xgOver.attackLuck) : "—",
        subtitle: xgUnder
          ? lang === "th"
            ? `ต่ำสุด: ${xgUnder.nameTh || xgUnder.name} (${formatSignedDecimal(xgUnder.attackLuck)})`
            : `${xgUnder.name} (${formatSignedDecimal(xgUnder.attackLuck)})`
          : undefined,
        logo: xgOver?.logo,
      },
      hottestForm: {
        title: hottest
          ? lang === "th" && hottest.nameTh
            ? hottest.nameTh
            : hottest.name
          : "—",
        value: hottest ? `${formatInt(hottest.last5Pts)}/15` : "—",
        subtitle: hottest
          ? `${hottest.form.slice(-5).join("")} · ${hottest.currentStreak}`
          : undefined,
        logo: hottest?.logo,
        href: hottest ? `/${hottest.slug}/` : undefined,
      },
      pichichi: {
        title: pichichi ? pichichi.name : "—",
        value: pichichi ? `${formatInt(pichichi.value)} G` : "—",
        subtitle: pichichi
          ? `${pichichi.clubName}${pichichi.per90 != null ? ` · ${formatDecimal(pichichi.per90)}/90` : ""}`
          : undefined,
        logo: pichichi?.clubLogo,
        href: pichichi
          ? `/players-compare/?a=${encodeURIComponent(pichichi.playerId)}`
          : "/players-compare/",
      },
      marquee: {
        title: marquee
          ? `${marquee.homeShort || marquee.homeName} vs ${marquee.awayShort || marquee.awayName}`
          : lang === "th"
            ? "บาร์เซโลนา vs เรอัล มาดริด"
            : "Barcelona vs Real Madrid",
        value: marquee
          ? formatBkkTime(marquee.timeBkk || marquee.timeUtc)
          : "MW",
        subtitle: marquee
          ? `${formatDateShort(marquee.date, lang)} · ${lang === "th" ? "เวลาไทย (ICT)" : "BKK Time"}`
          : lang === "th"
            ? "เปรียบเทียบสโมสรคู่เดือด"
            : "Compare headline clubs",
        logo: marquee?.homeLogo,
        href: marquee
          ? `/clubs-compare/?clubs=${encodeURIComponent(`${marquee.homeSlug},${marquee.awaySlug}`)}`
          : "/clubs-compare/?clubs=barcelona,real-madrid",
      },
    };
  }, [insights, standings, leagueMw, lang]);

  const coverageRangeShort = shortSeasonRange(coverageFrom, insights?.season || manifest?.latestSeason || "2026-2027");

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      {/* Hero Section */}
      <section className="card-surface mb-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                lang === "en" ? "uppercase tracking-wider" : ""
              }`}
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand-text)",
              }}
            >
              <Sparkles size={13} />
              <span>
                {lang === "th"
                  ? `ลาลีกา อินไซต์ · ${coverageRangeShort}`
                  : `La Liga Analytics · ${coverageRangeShort}`}
              </span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
              {lang === "th"
                ? "บทวิเคราะห์เจาะลึกลาลีกา (League Insights)"
                : "La Liga Analytics & Insights"}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-[var(--text-secondary)]">
              {lang === "th"
                ? "กราฟพลัง 20 สโมสร ดัชนีโชค xG แผนที่อันดับ ผลงานกุนซือ การไล่ล่าแต้ม ช่วงเวลาทำประตู คาดการณ์จบฤดูกาล และแคปชันพร้อมโพสต์ Facebook"
                : "20-club power quadrant, xG over/underperformance, rank heatmaps, manager trajectories, goal timing drama, 38-game projections, and ready-to-share Thai storylines."}
            </p>
          </div>
          {insights && (
            <div className="text-right text-xs text-[var(--text-muted)]">
              <div className="font-semibold text-[var(--text)]">
                {lang === "th"
                  ? `อัปเดตถึงสัปดาห์ที่ ${formatInt(insights.latestMatchweek)}`
                  : `Through Matchweek ${formatInt(insights.latestMatchweek)}`}
              </div>
              {insights.updatedAt && (
                <div className="mt-0.5 tabular-nums">
                  {formatDateShort(insights.updatedAt, lang)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 10 Anchor-Jump Pills + FB Storylines Jump Pill */}
        <nav
          aria-label="Insights sections"
          className="mt-4 flex flex-wrap items-center gap-1.5 border-t pt-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          {ANCHOR_PILLS.map((pill) => (
            <a
              key={pill.id}
              href={`#${pill.id}`}
              className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              {lang === "th" ? pill.th : pill.en}
            </a>
          ))}
          <a
            href="#fb-storylines"
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: "var(--brand-fill)" }}
          >
            <Share2 size={12} />
            <span>{lang === "th" ? "FB Storylines" : "FB Storylines"}</span>
          </a>
        </nav>
      </section>

      {loading && (
        <div className="space-y-6" aria-busy="true" aria-label={lang === "th" ? "กำลังโหลดข้อมูลวิเคราะห์ลาลีกา" : "Loading La Liga analytics"}>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={`ins-kpi-sk-${i}`} className="card-surface h-[108px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
            ))}
          </div>
          <div className="card-surface h-[180px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
          <div className="card-surface h-[420px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
        </div>
      )}

      {!loading && error && (
        <div className="card-surface p-8 text-center">
          <p className="text-sm font-semibold text-[var(--danger)]">{error}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "ตรวจสอบว่าได้สร้างไฟล์ /data/insights.json แล้ว"
              : "Verify /data/insights.json has been generated."}
          </p>
        </div>
      )}

      {!loading && insights && briefingCards && (
        <div className="space-y-6">
          {/* Matchweek Pulse: 5 Weekly Briefing Cards + Headline Bullets */}
          <section id="matchweek-pulse" className="scroll-mt-24 space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              <KpiCard
                label={lang === "th" ? "สปีดลุ้นแชมป์" : "Title Pace"}
                title={briefingCards.titlePace.title}
                value={briefingCards.titlePace.value}
                subtitle={briefingCards.titlePace.subtitle}
                clubLogo={briefingCards.titlePace.logo}
                href={briefingCards.titlePace.href}
                accentColor="var(--brand)"
              />
              <KpiCard
                label={lang === "th" ? "สุดขั้ว xG (GF-xG)" : "xG Extremes"}
                title={briefingCards.xgExtremes.title}
                value={briefingCards.xgExtremes.value}
                subtitle={briefingCards.xgExtremes.subtitle}
                clubLogo={briefingCards.xgExtremes.logo}
                accentColor="var(--info)"
              />
              <KpiCard
                label={lang === "th" ? "ฟอร์มแรงสุด (5 นัด)" : "Hottest Form (Last 5)"}
                title={briefingCards.hottestForm.title}
                value={briefingCards.hottestForm.value}
                subtitle={briefingCards.hottestForm.subtitle}
                clubLogo={briefingCards.hottestForm.logo}
                href={briefingCards.hottestForm.href}
                accentColor="var(--success)"
              />
              <KpiCard
                label={lang === "th" ? "ดาวซัลโว Pichichi" : "Pichichi Leader"}
                title={briefingCards.pichichi.title}
                value={briefingCards.pichichi.value}
                subtitle={briefingCards.pichichi.subtitle}
                clubLogo={briefingCards.pichichi.logo}
                href={briefingCards.pichichi.href}
                accentColor="var(--warning)"
              />
              <KpiCard
                label={lang === "th" ? "คู่บิ๊กแมตช์นัดถัดไป" : "Marquee Next Fixture"}
                title={briefingCards.marquee.title}
                value={briefingCards.marquee.value}
                subtitle={briefingCards.marquee.subtitle}
                clubLogo={briefingCards.marquee.logo}
                href={briefingCards.marquee.href}
                accentColor="#9333ea"
              />
            </div>

            {/* Weekly Briefing Bullets */}
            {insights.weeklyBriefing && (
              <div className="card-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[var(--text)]">
                    {lang === "th"
                      ? insights.weeklyBriefing.headlineTh
                      : insights.weeklyBriefing.headlineEn}
                  </h2>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    MW {formatInt(insights.weeklyBriefing.matchweek)}
                  </span>
                </div>
                <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                  {(lang === "th"
                    ? insights.weeklyBriefing.bulletsTh
                    : insights.weeklyBriefing.bulletsEn
                  ).map((bullet, idx) => (
                    <li
                      key={`${idx}-${bullet.slice(0, 16)}`}
                      className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs text-[var(--text-secondary)]"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border-light)",
                      }}
                    >
                      <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* Upcoming Schedule · MW (Next / Results toggle) */}
            {(scheduleData.nextMatches.length > 0 || scheduleData.recentResults.length > 0) && (
              <div className="card-surface p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[var(--text)]">
                      {scheduleTab === "next"
                        ? lang === "th"
                          ? `โปรแกรมสัปดาห์ถัดไป · MW ${formatInt(scheduleData.nextMw)} (เวลาไทย ICT)`
                          : `Upcoming Schedule · MW ${formatInt(scheduleData.nextMw)} (BKK Time)`
                        : lang === "th"
                          ? `ผลการแข่งขันล่าสุด · MW ${formatInt(scheduleData.latestMw)}`
                          : `Latest Results · MW ${formatInt(scheduleData.latestMw)}`}
                    </h3>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {lang === "th"
                        ? "คลิกคู่แข่งขันเพื่อเปิดเปรียบเทียบสโมสรแบบเจาะลึก"
                        : "Click any fixture to open a head-to-head club comparison"}
                    </p>
                  </div>
                  <div
                    className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setScheduleTab("next")}
                      className="rounded-md px-3 py-1 cursor-pointer"
                      style={
                        scheduleTab === "next"
                          ? { backgroundColor: "var(--surface)", color: "var(--brand)" }
                          : { color: "var(--text-muted)" }
                      }
                    >
                      {lang === "th" ? "นัดถัดไป" : "Next"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleTab("results")}
                      className="rounded-md px-3 py-1 cursor-pointer"
                      style={
                        scheduleTab === "results"
                          ? { backgroundColor: "var(--surface)", color: "var(--brand)" }
                          : { color: "var(--text-muted)" }
                      }
                    >
                      {lang === "th" ? "ผลแข่ง" : "Results"}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {(scheduleTab === "next"
                    ? scheduleData.nextMatches
                    : scheduleData.recentResults
                  ).map((m) => (
                    <Link
                      key={m.id}
                      href={`/clubs-compare/?clubs=${encodeURIComponent(`${m.homeSlug},${m.awaySlug}`)}`}
                      className="flex flex-col justify-between gap-1.5 rounded-xl border p-2.5 text-xs transition-colors hover:border-[var(--brand)]"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>{formatDateShort(m.date, lang)}</span>
                        <span className="font-semibold text-[var(--brand-text)]">
                          {scheduleTab === "next"
                            ? `${formatBkkTime(m.timeBkk || m.timeUtc)} ICT`
                            : "FT"}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--text)]">
                            {m.homeLogo && (
                              <img src={m.homeLogo} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                            )}
                            <span className="truncate">
                              {lang === "th" && m.homeNameTh ? m.homeNameTh : m.homeShort || m.homeName}
                            </span>
                          </span>
                          {scheduleTab === "results" && (
                            <span className="font-display font-bold tabular-nums text-[var(--text)]">
                              {formatInt(m.homeGoals)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--text)]">
                            {m.awayLogo && (
                              <img src={m.awayLogo} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
                            )}
                            <span className="truncate">
                              {lang === "th" && m.awayNameTh ? m.awayNameTh : m.awayShort || m.awayName}
                            </span>
                          </span>
                          {scheduleTab === "results" && (
                            <span className="font-display font-bold tabular-nums text-[var(--text)]">
                              {formatInt(m.awayGoals)}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Power Quadrant + Five More Ways to Compare */}
          <PowerQuadrantSection
            lang={lang}
            insights={insights}
            standings={standings}
            clubsMap={clubsMap}
            compareClubs={compareClubs}
          />

          {/* Rank Heatmap + Start vs History + Manager Tracker */}
          <HeatmapAndHistorySection
            lang={lang}
            insights={insights}
            standings={standings}
            clubsMap={clubsMap}
          />

          {/* Points Race + Finishing vs xG + Goal Timing + Clutch + Form/Streaks */}
          <RacesAndTimingSection
            lang={lang}
            insights={insights}
            standings={standings}
            clubsMap={clubsMap}
          />

          {/* Home/Away Splits + Projected Standings + Player Leaders + FB Storylines */}
          <ForecastAndStorylinesSection
            lang={lang}
            insights={insights}
            standings={standings}
            coverageFrom={coverageFrom}
          />
        </div>
      )}
    </div>
  );
}
