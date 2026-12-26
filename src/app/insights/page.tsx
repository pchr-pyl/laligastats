"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import { clubVars } from "@/lib/dx/theme";
import { Crest, Notice, Tabs } from "@/components/dx/bits";
import { Skeleton } from "@/components/dx/kit";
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
  { id: "fb-storylines", en: "FB Storylines", th: "FB Storylines" },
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
  const [retryTick, setRetryTick] = useState(0);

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
  }, [season, retryTick]);

  const clubsMap = useMemo(() => {
    const map: Record<string, ClubInfo> = {};
    for (const c of clubs) map[c.slug] = c;
    return map;
  }, [clubs]);

  const standings = useMemo(() => leagueMw?.standings ?? [], [leagueMw]);
  const coverageFrom = manifest?.coverageFrom || insights?.coverageFrom || "2014-2015";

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

  const briefingCards = useMemo(() => {
    if (!insights) return null;

    const leader = standings[0] ?? null;
    const leaderProj =
      insights.projections?.find((p) => p.slug === leader?.slug) ??
      insights.projections?.[0];
    const titleClubName =
      lang === "th" && (leader?.nameTh || leaderProj?.nameTh)
        ? leader?.nameTh || leaderProj?.nameTh || leader?.club || "—"
        : leader?.club || leaderProj?.name || "—";

    const xgSorted = [...(insights.xgLuck ?? [])].sort(
      (a, b) => (b.attackLuck ?? 0) - (a.attackLuck ?? 0)
    );
    const xgOver = xgSorted[0];
    const xgUnder = xgSorted[xgSorted.length - 1];

    const hottest = [...(insights.formAndStreaks ?? [])].sort(
      (a, b) => b.last5Pts - a.last5Pts || b.unbeatenRun - a.unbeatenRun
    )[0];

    const pichichi = insights.playerLeaders?.scorers?.[0];

    const scheduled = (leagueMw?.fixtures ?? []).filter((f) => f.status === "scheduled");
    const rankMap = new Map(standings.map((s) => [s.slug, s.rank]));
    const marquee = [...scheduled].sort((a, b) => {
      const scoreA = (rankMap.get(a.homeSlug) ?? 15) + (rankMap.get(a.awaySlug) ?? 15);
      const scoreB = (rankMap.get(b.homeSlug) ?? 15) + (rankMap.get(b.awaySlug) ?? 15);
      return scoreA - scoreB;
    })[0];

    return [
      {
        id: "title-pace",
        label: lang === "th" ? "สปีดลุ้นแชมป์" : "Title Pace",
        title: titleClubName,
        value: leader ? `${formatDecimal(leader.ppg)}` : formatDecimal(leaderProj?.projectedPts),
        subtitle: leaderProj
          ? lang === "th"
            ? `PPG · คาดจบ ${formatDecimal(leaderProj.projectedPts)} แต้ม`
            : `PPG · Pace ${formatDecimal(leaderProj.projectedPts)} pts`
          : "PPG",
        logo: leader?.logo || leaderProj?.logo,
        slug: leader?.slug || leaderProj?.slug,
        href: leader ? `/${leader.slug}/` : "/insights/#home-away-forecast",
      },
      {
        id: "xg-extremes",
        label: lang === "th" ? "สุดขั้ว xG (GF−xG)" : "xG Extremes",
        title: xgOver
          ? lang === "th" && xgOver.nameTh
            ? xgOver.nameTh
            : xgOver.name
          : "—",
        value: xgOver ? formatSignedDecimal(xgOver.attackLuck) : "—",
        subtitle: xgUnder
          ? lang === "th"
            ? `ต่ำสุด: ${xgUnder.nameTh || xgUnder.name} (${formatSignedDecimal(xgUnder.attackLuck)})`
            : `Low: ${xgUnder.name} (${formatSignedDecimal(xgUnder.attackLuck)})`
          : "—",
        logo: xgOver?.logo,
        slug: xgOver?.slug,
        href: xgOver ? `/${xgOver.slug}/` : "#races-xg-luck",
      },
      {
        id: "hottest-form",
        label: lang === "th" ? "ฟอร์มแรงสุด (5 นัด)" : "Hottest Form (Last 5)",
        title: hottest
          ? lang === "th" && hottest.nameTh
            ? hottest.nameTh
            : hottest.name
          : "—",
        value: hottest ? `${formatInt(hottest.last5Pts)}/15` : "—",
        subtitle: hottest ? `${hottest.form.slice(-5).join("")} · ${hottest.currentStreak}` : "—",
        logo: hottest?.logo,
        slug: hottest?.slug,
        href: hottest ? `/${hottest.slug}/` : "#races-xg-luck",
      },
      {
        id: "pichichi",
        label: lang === "th" ? "ดาวซัลโว Pichichi" : "Pichichi Leader",
        title: pichichi ? pichichi.name : "—",
        value: pichichi ? `${formatInt(pichichi.value)}G` : "—",
        subtitle: pichichi
          ? `${pichichi.clubName}${pichichi.per90 != null ? ` · ${formatDecimal(pichichi.per90)}/90` : ""}`
          : "—",
        logo: pichichi?.clubLogo,
        slug: pichichi?.clubSlug,
        href: pichichi
          ? `/players-compare/?a=${encodeURIComponent(pichichi.playerId)}`
          : "/players-compare/",
      },
      {
        id: "marquee",
        label: lang === "th" ? "คู่บิ๊กแมตช์นัดถัดไป" : "Marquee Next Fixture",
        title: marquee
          ? `${marquee.homeShort || marquee.homeName} vs ${marquee.awayShort || marquee.awayName}`
          : lang === "th"
            ? "บาร์เซโลนา vs เรอัล มาดริด"
            : "Barcelona vs Real Madrid",
        value: marquee ? formatBkkTime(marquee.timeBkk || marquee.timeUtc) : "MW",
        subtitle: marquee
          ? `${formatDateShort(marquee.date, lang)} · ${lang === "th" ? "เวลาไทย (ICT)" : "BKK Time"}`
          : lang === "th"
            ? "เปรียบเทียบสโมสรคู่เดือด"
            : "Compare headline clubs",
        logo: marquee?.homeLogo,
        slug: marquee?.homeSlug,
        href: marquee
          ? `/clubs-compare/?clubs=${encodeURIComponent(`${marquee.homeSlug},${marquee.awaySlug}`)}`
          : "/clubs-compare/?clubs=barcelona,real-madrid",
      },
    ];
  }, [insights, standings, leagueMw, lang]);

  const coverageRangeShort = shortSeasonRange(
    coverageFrom,
    insights?.season || manifest?.latestSeason || "2026-2027"
  );

  return (
    <div className="dx">
      <section className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <div className="dx-sechead">
            <p className="dx-hero-badge">
              <i aria-hidden data-live />
              {lang === "th"
                ? `ลาลีกา อินไซต์ · ${coverageRangeShort}`
                : `LA LIGA ANALYTICS · ${coverageRangeShort}`}
            </p>
            {insights && (
              <p className="dx-board-n">
                {lang === "th"
                  ? `อัปเดตถึงสัปดาห์ที่ ${formatInt(insights.latestMatchweek)}`
                  : `Through Matchweek ${formatInt(insights.latestMatchweek)}`}
                {insights.updatedAt ? ` · ${formatDateShort(insights.updatedAt, lang)}` : ""}
              </p>
            )}
          </div>
          <h1>
            {lang === "th"
              ? "บทวิเคราะห์เจาะลึกลาลีกา"
              : "La Liga Analytics & Insights"}
          </h1>
          <p>
            {lang === "th"
              ? "กราฟพลัง 20 สโมสร ดัชนีโชค xG แผนที่อันดับ ผลงานกุนซือ การไล่ล่าแต้ม ช่วงเวลาทำประตู คาดการณ์จบฤดูกาล และแคปชันพร้อมโพสต์ Facebook"
              : "20-club power quadrant, xG over/underperformance, rank heatmaps, manager trajectories, goal timing drama, 38-game projections, and ready-to-share Thai storylines."}
          </p>
        </div>
      </section>

      <nav className="dx-subnav" aria-label={lang === "th" ? "หัวข้อบทวิเคราะห์" : "Insights sections"}>
        <div>
          {ANCHOR_PILLS.map((pill) => (
            <a key={pill.id} href={`#${pill.id}`}>
              {lang === "th" ? pill.th : pill.en}
            </a>
          ))}
        </div>
      </nav>

      {loading ? (
        <div className="dx-wrap py-6">
          <Skeleton
            h={720}
            label={lang === "th" ? "กำลังโหลดข้อมูลวิเคราะห์ลาลีกา..." : "Loading La Liga analytics..."}
          />
        </div>
      ) : error || !insights || !briefingCards ? (
        <div className="dx-wrap py-6">
          <Notice
            title={lang === "th" ? "โหลดข้อมูลบทวิเคราะห์ไม่สำเร็จ" : "Could not load Insights"}
            body={error ?? undefined}
            action={
              <button
                type="button"
                className="dx-btn dx-btn-solid"
                onClick={() => setRetryTick((x) => x + 1)}
              >
                {lang === "th" ? "ลองใหม่" : "Retry"}
              </button>
            }
          />
        </div>
      ) : (
        <div className="dx-wrap dx-stack">
          {/* Matchweek Pulse */}
          <section id="matchweek-pulse" className="scroll-mt-24">
            <h2>{lang === "th" ? "สรุปประจำสัปดาห์" : "Matchweek Pulse"}</h2>
            <ul className="dx-marks8">
              {briefingCards.map((card) => (
                <li key={card.id} style={clubVars(card.slug ? clubsMap[card.slug]?.color : null)}>
                  <Link prefetch={false} href={card.href}>
                    <Crest slug={card.slug} src={card.logo} size={42} />
                    <span>
                      <small>{card.label}</small>
                      <b>{card.title}</b>
                      <small>{card.subtitle}</small>
                    </span>
                    <em>{card.value}</em>
                  </Link>
                </li>
              ))}
            </ul>

            {insights.weeklyBriefing && (
              <div className="dx-gap-s">
                <div className="dx-sechead">
                  <h3>
                    {lang === "th"
                      ? insights.weeklyBriefing.headlineTh
                      : insights.weeklyBriefing.headlineEn}
                  </h3>
                  <span className="dx-badge">MW {formatInt(insights.weeklyBriefing.matchweek)}</span>
                </div>
                <ul className="dx-list">
                  {(lang === "th"
                    ? insights.weeklyBriefing.bulletsTh
                    : insights.weeklyBriefing.bulletsEn
                  ).map((bullet, idx) => (
                    <li key={`${idx}-${bullet.slice(0, 16)}`} className="dx-list-a">
                      <span className="dx-list-main">{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(scheduleData.nextMatches.length > 0 || scheduleData.recentResults.length > 0) && (
              <div className="dx-gap">
                <div className="dx-sechead">
                  <div>
                    <h3>
                      {scheduleTab === "next"
                        ? lang === "th"
                          ? `โปรแกรมสัปดาห์ถัดไป · MW ${formatInt(scheduleData.nextMw)} (เวลาไทย ICT)`
                          : `Upcoming Schedule · MW ${formatInt(scheduleData.nextMw)} (BKK Time)`
                        : lang === "th"
                          ? `ผลการแข่งขันล่าสุด · MW ${formatInt(scheduleData.latestMw)}`
                          : `Latest Results · MW ${formatInt(scheduleData.latestMw)}`}
                    </h3>
                    <p className="dx-lede">
                      {lang === "th"
                        ? "คลิกคู่แข่งขันเพื่อเปิดเปรียบเทียบสโมสรแบบเจาะลึก"
                        : "Click any fixture to open a head-to-head club comparison"}
                    </p>
                  </div>
                  <Tabs
                    label={lang === "th" ? "โปรแกรมหรือผลแข่ง" : "Schedule view"}
                    value={scheduleTab}
                    onChange={setScheduleTab}
                    options={[
                      { v: "next", label: lang === "th" ? "นัดถัดไป" : "Next" },
                      { v: "results", label: lang === "th" ? "ผลแข่ง" : "Results" },
                    ]}
                  />
                </div>

                <ul className="dx-list">
                  {(scheduleTab === "next"
                    ? scheduleData.nextMatches
                    : scheduleData.recentResults
                  ).map((m) => (
                    <li key={m.id}>
                      <Link
                        prefetch={false}
                        href={`/clubs-compare/?clubs=${encodeURIComponent(`${m.homeSlug},${m.awaySlug}`)}`}
                        className="dx-list-a"
                      >
                        <time dateTime={m.date}>{formatDateShort(m.date, lang)}</time>
                        <span className="dx-list-main">
                          <span className="dx-clublabel">
                            <Crest slug={m.homeSlug} src={m.homeLogo} size={22} />
                            <b>{lang === "th" && m.homeNameTh ? m.homeNameTh : m.homeShort || m.homeName}</b>
                            <span>vs</span>
                            <Crest slug={m.awaySlug} src={m.awayLogo} size={22} />
                            <b>{lang === "th" && m.awayNameTh ? m.awayNameTh : m.awayShort || m.awayName}</b>
                          </span>
                        </span>
                        <span className="dx-list-score">
                          {scheduleTab === "results"
                            ? `${formatInt(m.homeGoals)}–${formatInt(m.awayGoals)}`
                            : formatBkkTime(m.timeBkk || m.timeUtc)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <PowerQuadrantSection
            lang={lang}
            insights={insights}
            standings={standings}
            clubsMap={clubsMap}
            compareClubs={compareClubs}
          />

          <HeatmapAndHistorySection
            lang={lang}
            insights={insights}
            standings={standings}
            clubsMap={clubsMap}
          />

          <RacesAndTimingSection
            lang={lang}
            insights={insights}
            standings={standings}
            fixtures={leagueMw?.fixtures ?? []}
            clubsMap={clubsMap}
          />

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
