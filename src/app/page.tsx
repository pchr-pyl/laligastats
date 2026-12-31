"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  fetchClubs,
  fetchInsights,
  fetchLeagueMatchweek,
  fetchManifest,
} from "@/lib/data";
import {
  formatDecimal,
  formatInt,
  formatSignedDecimal,
} from "@/lib/format";
import { t } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { BestOf2026Modal } from "@/components/BestOf2026Modal";
import { AllClubs } from "@/components/dx/AllClubs";
import { Crest, ClubLink, Notice } from "@/components/dx/bits";
import { Skeleton } from "@/components/dx/kit";
import { Standings } from "@/components/dx/home/Standings";
import { Fixtures, Results, roundFor } from "@/components/dx/home/Round";
import { Leaders } from "@/components/dx/home/Leaders";
import { clubVars } from "@/lib/dx/theme";
import type {
  ClubInfo,
  InsightsData,
  LeagueMatchweekData,
  ManifestData,
  StandingsRow,
} from "@/lib/types";

function shortSeasonCode(season: string): string {
  const parts = season.split("-");
  if (parts.length === 2 && parts[0].length === 4 && parts[1].length === 4) {
    return `${parts[0].slice(2)}/${parts[1].slice(2)}`;
  }
  return season;
}

export default function HomePage() {
  const lang = useAppStore((s) => s.lang);
  const season = useAppStore((s) => s.season);
  const setSeason = useAppStore((s) => s.setSeason);

  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [clubs, setClubs] = useState<ClubInfo[]>([]);
  const [leagueData, setLeagueData] = useState<LeagueMatchweekData | null>(null);
  const [insightsData, setInsightsData] = useState<InsightsData | null>(null);
  const [selectedMw, setSelectedMw] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [urlSeasonChecked, setUrlSeasonChecked] = useState(false);

  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [modalMatchIds, setModalMatchIds] = useState<string[]>([]);
  const pushedMatchRef = useRef(false);
  const initialMwFromUrlRef = useRef<number | null>(null);

  // Sync URL query params (?match=, ?season=, ?mw=) on mount & popstate (Back button)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const readUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const urlMatch = params.get("match");
      setActiveMatchId(urlMatch && urlMatch.trim() ? urlMatch.trim() : null);

      const urlSeason = params.get("season");
      if (urlSeason && /^\d{4}-\d{4}$/.test(urlSeason)) {
        setSeason(urlSeason);
      }

      const urlMw = params.get("mw");
      if (urlMw) {
        const parsedMw = Number(urlMw);
        if (Number.isInteger(parsedMw) && parsedMw >= 1 && parsedMw <= 38) {
          initialMwFromUrlRef.current = parsedMw;
          setSelectedMw(parsedMw);
        }
      }
    };

    readUrl();

    const onPopState = () => {
      pushedMatchRef.current = false;
      const params = new URLSearchParams(window.location.search);
      const urlMatch = params.get("match");
      setActiveMatchId(urlMatch && urlMatch.trim() ? urlMatch.trim() : null);
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [setSeason]);

  // Validate ?season= strictly against manifest.availableSeasons before persisting to store
  useEffect(() => {
    if (urlSeasonChecked || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlSeason = params.get("season");
    if (!urlSeason) {
      setUrlSeasonChecked(true);
      return;
    }
    let cancelled = false;
    fetchManifest()
      .then((m) => {
        if (cancelled) return;
        const valid =
          m.availableSeasons && m.availableSeasons.length > 0
            ? m.availableSeasons
            : m.seasons || [];
        if (valid.includes(urlSeason)) {
          setSeason(urlSeason);
        } else if (m.latestSeason && !valid.includes(season)) {
          setSeason(m.latestSeason);
        }
        setUrlSeasonChecked(true);
      })
      .catch(() => {
        if (!cancelled) setUrlSeasonChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [season, setSeason, urlSeasonChecked]);

  useEffect(() => {
    if (!urlSeasonChecked) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      fetchManifest(),
      fetchClubs(),
      fetchLeagueMatchweek(season),
      fetchInsights().catch(() => null),
    ])
      .then(([m, c, l, ins]) => {
        if (cancelled) return;
        setManifest(m);
        setClubs(c);
        setLeagueData(l);
        setInsightsData(ins);
        const maxMw = l.latestMatchweek || m.latestMatchweek || 1;
        if (
          initialMwFromUrlRef.current !== null &&
          initialMwFromUrlRef.current <= maxMw
        ) {
          setSelectedMw(initialMwFromUrlRef.current);
          initialMwFromUrlRef.current = null;
        } else {
          setSelectedMw(maxMw);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load La Liga data");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [season, retryTick, urlSeasonChecked]);

  const buildMatchUrl = useCallback(
    (matchId: string | null) => {
      if (typeof window === "undefined") return "/";
      const url = new URL(window.location.href);
      const latestS = manifest?.latestSeason || "2026-2027";
      const latestM = leagueData?.latestMatchweek || manifest?.latestMatchweek || 1;

      if (season !== latestS) {
        url.searchParams.set("season", season);
      } else {
        url.searchParams.delete("season");
      }

      if (selectedMw !== latestM) {
        url.searchParams.set("mw", String(selectedMw));
      } else {
        url.searchParams.delete("mw");
      }

      if (matchId) {
        url.searchParams.set("match", matchId);
      } else {
        url.searchParams.delete("match");
      }

      return `${url.pathname}${url.search}${url.hash}`;
    },
    [leagueData?.latestMatchweek, manifest?.latestMatchweek, manifest?.latestSeason, season, selectedMw]
  );

  const handleOpenMatch = useCallback(
    (matchId: string, ids: string[]) => {
      setModalMatchIds(ids);
      setActiveMatchId(matchId);
      if (typeof window !== "undefined") {
        window.history.pushState({ matchId }, "", buildMatchUrl(matchId));
        pushedMatchRef.current = true;
      }
    },
    [buildMatchUrl]
  );

  const handleSwitchMatch = useCallback(
    (nextId: string) => {
      setActiveMatchId(nextId);
      if (typeof window !== "undefined") {
        window.history.replaceState({ matchId: nextId }, "", buildMatchUrl(nextId));
      }
    },
    [buildMatchUrl]
  );

  const handleCloseMatch = useCallback(() => {
    if (typeof window !== "undefined") {
      if (pushedMatchRef.current) {
        pushedMatchRef.current = false;
        window.history.back();
        return;
      }
      window.history.replaceState({}, "", buildMatchUrl(null));
    }
    setActiveMatchId(null);
  }, [buildMatchUrl]);

  const clubsMap = useMemo(() => {
    const map: Record<string, ClubInfo> = {};
    for (const c of clubs) {
      map[c.slug] = c;
    }
    return map;
  }, [clubs]);

  const activeStandings: StandingsRow[] = useMemo(() => {
    if (!leagueData) return [];
    return leagueData.matchweeks?.[String(selectedMw)]?.standings || leagueData.standings || [];
  }, [leagueData, selectedMw]);

  // Compute the 8 clickable KPI cards dynamically for the selected matchweek
  const kpiCards = useMemo(() => {
    if (!leagueData || activeStandings.length === 0) return [];

    const clubDisplayName = (row: StandingsRow) => {
      const c = clubsMap[row.slug];
      return lang === "th" ? row.nameTh || c?.nameTh || row.club : row.club;
    };
    const clubLogo = (row: StandingsRow) => row.logo || clubsMap[row.slug]?.logo || null;

    const leader = activeStandings[0];
    const bestAttack = [...activeStandings].sort((a, b) => b.gf - a.gf || b.pts - a.pts)[0];
    const bestDefence = [...activeStandings].sort((a, b) => a.ga - b.ga || b.pts - a.pts)[0];

    const withXg = activeStandings.filter(
      (r) => typeof r.xg === "number" && Number.isFinite(r.xg)
    );
    const mostXg =
      withXg.length > 0
        ? [...withXg].sort((a, b) => (b.xg ?? 0) - (a.xg ?? 0))[0]
        : null;

    const withDelta = activeStandings
      .map((r) => {
        const delta =
          typeof r.xpts === "number" && Number.isFinite(r.xpts)
            ? r.pts - r.xpts
            : typeof r.xgDiff === "number" && Number.isFinite(r.xgDiff)
              ? r.xgDiff
              : null;
        return { row: r, delta };
      })
      .filter((x): x is { row: StandingsRow; delta: number } => x.delta !== null);

    const overPerformer =
      withDelta.length > 0
        ? [...withDelta].sort((a, b) => b.delta - a.delta)[0]
        : null;
    const underPerformer =
      withDelta.length > 0
        ? [...withDelta].sort((a, b) => a.delta - b.delta)[0]
        : null;

    const mostCleanSheets = [...activeStandings].sort(
      (a, b) => (b.cleanSheets ?? 0) - (a.cleanSheets ?? 0) || a.ga - b.ga
    )[0];

    const isLatestSeasonView = season === (manifest?.latestSeason || "2026-2027");
    const topScorerKpi = Array.isArray(leagueData.kpis)
      ? leagueData.kpis.find(
          (k) =>
            k.id.toLowerCase().includes("scorer") ||
            k.labelEn.toLowerCase().includes("top scorer")
        )
      : undefined;

    const topScorerLeader = isLatestSeasonView
      ? insightsData?.playerLeaders?.scorers?.[0] || null
      : null;
    const topScorerClubSlug =
      topScorerKpi?.clubSlug || topScorerLeader?.clubSlug || null;
    const topScorerClubInfo = topScorerClubSlug
      ? clubsMap[topScorerClubSlug]
      : undefined;
    const topScorerLogo =
      topScorerKpi?.clubLogo ||
      topScorerLeader?.clubLogo ||
      topScorerClubInfo?.logo ||
      null;
    const topScorerClubLabel = topScorerClubInfo
      ? lang === "th"
        ? topScorerClubInfo.nameTh || topScorerClubInfo.name
        : topScorerClubInfo.name
      : topScorerLeader?.clubName || "";

    const topScorerTitle = topScorerKpi
      ? lang === "th"
        ? topScorerKpi.titleTh || topScorerKpi.titleEn
        : topScorerKpi.titleEn
      : topScorerLeader
        ? topScorerLeader.name
        : lang === "th"
          ? "ดูผู้นำสถิติ"
          : "View leaders";

    const topScorerValue = topScorerKpi
      ? typeof topScorerKpi.value === "number"
        ? `${formatInt(topScorerKpi.value)}G`
        : topScorerKpi.value
      : topScorerLeader
        ? `${formatInt(topScorerLeader.value)}G`
        : "—";

    const topScorerSubtitle = topScorerKpi
      ? lang === "th"
        ? topScorerKpi.subtitleTh || "ทุกรายการ"
        : topScorerKpi.subtitleEn || "All competitions"
      : topScorerLeader
        ? topScorerLeader.per90 !== null && topScorerLeader.per90 !== undefined
          ? `${topScorerClubLabel} · ${formatDecimal(topScorerLeader.per90)}/90`
          : topScorerClubLabel
        : lang === "th"
          ? "เปิดหน้าเจาะลึก"
          : "Open Insights";

    return [
      {
        id: "leader",
        label: lang === "th" ? "จ่าฝูงลาลีกา" : "Leader",
        title: clubDisplayName(leader),
        value: `${formatInt(leader.pts)}`,
        subtitle:
          lang === "th"
            ? `${formatInt(leader.w)} ชนะ · ${formatInt(leader.mp)} นัด`
            : `${formatInt(leader.w)}W · ${formatInt(leader.mp)} played`,
        clubLogo: clubLogo(leader),
        slug: leader.slug,
        accentColor: "#ff4b44",
        href: `/${leader.slug}/`,
      },
      {
        id: "best-attack",
        label: lang === "th" ? "เกมรุกยอดเยี่ยม" : "Best attack",
        title: clubDisplayName(bestAttack),
        value: formatInt(bestAttack.gf),
        subtitle:
          lang === "th"
            ? `${formatDecimal(bestAttack.mp > 0 ? bestAttack.gf / bestAttack.mp : 0)} ประตู/นัด`
            : `${formatDecimal(bestAttack.mp > 0 ? bestAttack.gf / bestAttack.mp : 0)} GF/match`,
        clubLogo: clubLogo(bestAttack),
        slug: bestAttack.slug,
        accentColor: "#16a34a",
        href: `/${bestAttack.slug}/`,
      },
      {
        id: "best-defence",
        label: lang === "th" ? "เกมรับเหนียวแน่น" : "Best defence",
        title: clubDisplayName(bestDefence),
        value: formatInt(bestDefence.ga),
        subtitle:
          lang === "th"
            ? `เสีย ${formatDecimal(bestDefence.mp > 0 ? bestDefence.ga / bestDefence.mp : 0)} ประตู/นัด`
            : `${formatDecimal(bestDefence.mp > 0 ? bestDefence.ga / bestDefence.mp : 0)} GA/match`,
        clubLogo: clubLogo(bestDefence),
        slug: bestDefence.slug,
        accentColor: "#2563eb",
        href: `/${bestDefence.slug}/`,
      },
      {
        id: "most-xg",
        label: lang === "th" ? "xG สูงสุด" : "Most xG",
        title: mostXg ? clubDisplayName(mostXg) : "—",
        value: mostXg ? formatDecimal(mostXg.xg) : "—",
        subtitle: mostXg
          ? lang === "th"
            ? `ยิงจริง ${formatInt(mostXg.gf)} ประตู`
            : `${formatInt(mostXg.gf)} actual goals`
          : lang === "th"
            ? "รอข้อมูล xG"
            : "Pending xG sync",
        clubLogo: mostXg ? clubLogo(mostXg) : null,
        slug: mostXg?.slug,
        accentColor: "#7c3aed",
        href: mostXg ? `/${mostXg.slug}/` : "/insights/",
      },
      {
        id: "over-performer",
        label: lang === "th" ? "ผลงานเหนือคาดสูงสุด" : "Biggest over-performer",
        title: overPerformer ? clubDisplayName(overPerformer.row) : "—",
        value: overPerformer ? formatSignedDecimal(overPerformer.delta) : "—",
        subtitle: lang === "th" ? "Pts − xPTS" : "Pts − xPTS",
        clubLogo: overPerformer ? clubLogo(overPerformer.row) : null,
        slug: overPerformer?.row.slug,
        accentColor: "#10b981",
        href: overPerformer ? `/${overPerformer.row.slug}/` : "/insights/",
      },
      {
        id: "under-performer",
        label: lang === "th" ? "ต่ำกว่าคาดมากที่สุด" : "Biggest under-performer",
        title: underPerformer ? clubDisplayName(underPerformer.row) : "—",
        value: underPerformer ? formatSignedDecimal(underPerformer.delta) : "—",
        subtitle: lang === "th" ? "Pts − xPTS" : "Pts − xPTS",
        clubLogo: underPerformer ? clubLogo(underPerformer.row) : null,
        slug: underPerformer?.row.slug,
        accentColor: "#dc2626",
        href: underPerformer ? `/${underPerformer.row.slug}/` : "/insights/",
      },
      {
        id: "clean-sheets",
        label: lang === "th" ? "คลีนชีตมากที่สุด" : "Most clean sheets",
        title: clubDisplayName(mostCleanSheets),
        value: formatInt(mostCleanSheets.cleanSheets ?? 0),
        subtitle:
          lang === "th"
            ? `จาก ${formatInt(mostCleanSheets.mp)} นัด`
            : `in ${formatInt(mostCleanSheets.mp)} matches`,
        clubLogo: clubLogo(mostCleanSheets),
        slug: mostCleanSheets.slug,
        accentColor: "#0891b2",
        href: `/${mostCleanSheets.slug}/`,
      },
      {
        id: "top-scorer",
        label: lang === "th" ? "ดาวซัลโว (ทุกรายการ)" : "Top scorer (all comps)",
        title: topScorerTitle,
        value: topScorerValue,
        subtitle: topScorerSubtitle,
        clubLogo: topScorerLogo,
        slug: topScorerClubSlug ?? undefined,
        accentColor: "#d97706",
        href: topScorerClubSlug ? `/${topScorerClubSlug}/` : "/insights/",
      },
    ];
  }, [activeStandings, clubsMap, insightsData, lang, leagueData, manifest?.latestSeason, season]);

  const coverageFrom = manifest?.coverageFrom || "2014-2015";
  const latestSeason = manifest?.latestSeason || "2026-2027";
  const coverageBadgeRange = `${shortSeasonCode(coverageFrom)}–${shortSeasonCode(latestSeason)}`;
  const seasonShort = shortSeasonCode(season);
  const availableSeasons =
    manifest?.availableSeasons && manifest.availableSeasons.length > 0
      ? manifest.availableSeasons
      : manifest?.seasons && manifest.seasons.length > 0
        ? manifest.seasons
        : [season];
  const isSeasonInProgress =
    season === latestSeason &&
    (leagueData ? (leagueData.latestMatchweek || 0) < (leagueData.totalMatchweeks || 38) : true);

  const round = leagueData ? roundFor(leagueData, selectedMw) : null;
  const latestMw = leagueData?.latestMatchweek || 1;

  return (
    <div className="dx">
      <link rel="canonical" href="https://laligastats.pages.dev/" />
      <section className="dx-hero">
        <div className="dx-wrap">
          <p className="dx-hero-badge">
            <i aria-hidden data-live={isSeasonInProgress || undefined} />
            {isSeasonInProgress
              ? lang === "th"
                ? `ลาลีกา · ${coverageBadgeRange} · กำลังแข่งขัน`
                : `LA LIGA · ${coverageBadgeRange} · IN PROGRESS`
              : lang === "th"
                ? `ลาลีกา · ${seasonShort} · จบฤดูกาล`
                : `LA LIGA · ${seasonShort} · COMPLETED`}
          </p>
          <div className="dx-hero-row">
            <h1>{lang === "th" ? `ลาลิก้า ${seasonShort}` : `La Liga ${seasonShort}`}</h1>
            <select
              className="dx-select"
              aria-label={lang === "th" ? "เลือกฤดูกาล" : "Select season"}
              value={season}
              onChange={(e) => setSeason(e.target.value)}
            >
              {availableSeasons.map((s) => (
                <option key={s} value={s}>
                  {lang === "th" ? `ฤดูกาล ${s}` : `Season ${s}`}
                </option>
              ))}
            </select>
          </div>
          <p className="dx-hero-lede">
            {lang === "th"
              ? "ศูนย์รวมสถิติลาลีกาสเปนแบบเจาะลึก ผลแข่งล่าสุด ตารางคะแนนย้อนเวลา วิเคราะห์ xG และข้อมูลทุกสโมสร"
              : "Spanish Primera División analytics: latest scores, matchweek time-travel standings, expected goals (xG), and full club dossiers."}
          </p>
          <nav className="dx-hero-links" aria-label={lang === "th" ? "ทางลัดหน้าแรก" : "Quick jump"}>
            <Link prefetch={false} href="/recap2026/" className="dx-hero-pill-recap">
              {lang === "th" ? "สรุปที่สุดปี 2026" : "Best of 2026"}
            </Link>
            <a href="#latest-results">{t(lang, "home.jumpResults")}</a>
            <a href="#standings">{t(lang, "home.jumpStandings")}</a>
            <a href="#fixtures">{t(lang, "home.jumpFixtures")}</a>
            <Link prefetch={false} href="/insights/">{lang === "th" ? "เจาะลึกประจำสัปดาห์" : "Weekly Insights"}</Link>
            <Link prefetch={false} href="/clubs-compare/">{lang === "th" ? "เปรียบเทียบสโมสร" : "Compare Clubs"}</Link>
          </nav>
        </div>
      </section>

      {loading ? (
        <Skeleton h={900} />
      ) : error || !leagueData || !round ? (
        <Notice
          title={lang === "th" ? "ไม่สามารถโหลดข้อมูลลาลีกาได้" : "Could not load La Liga dataset"}
          body={error ?? undefined}
          action={
            <button type="button" className="dx-btn dx-btn-solid" onClick={() => setRetryTick((x) => x + 1)}>
              {lang === "th" ? "ลองใหม่อีกครั้ง" : "Retry"}
            </button>
          }
        />
      ) : (
        <>
          <Results
            key={`${leagueData.season}-${selectedMw}`}
            round={round}
            clubsMap={clubsMap}
            onOpen={handleOpenMatch}
            bar={
              <div className="dx-weekbar">
                <button type="button" className="dx-tool" disabled={selectedMw <= 1} onClick={() => setSelectedMw(selectedMw - 1)} aria-label={lang === "th" ? "สัปดาห์ก่อนหน้า" : "Previous matchweek"}>
                  <ChevronLeft size={19} aria-hidden />
                </button>
                <p aria-live="polite">
                  <b>{lang === "th" ? `${season} สัปดาห์ที่ ${selectedMw}` : `${season}, matchweek ${selectedMw}`}</b>
                </p>
                <button type="button" className="dx-tool" disabled={selectedMw >= latestMw} onClick={() => setSelectedMw(selectedMw + 1)} aria-label={lang === "th" ? "สัปดาห์ถัดไป" : "Next matchweek"}>
                  <ChevronRight size={19} aria-hidden />
                </button>
                {selectedMw < latestMw && (
                  <button type="button" className="dx-tool" onClick={() => setSelectedMw(latestMw)}>
                    {lang === "th" ? "ล่าสุด" : "Latest"}
                  </button>
                )}
              </div>
            }
          />

          <div className="dx-wrap dx-main">
            <Standings data={leagueData} selectedMw={selectedMw} onSelectMw={setSelectedMw} clubsMap={clubsMap} />
            <Leaders season={leagueData.season} latest={latestSeason} insights={insightsData} clubsMap={clubsMap} />
          </div>

          <Fixtures round={round} clubsMap={clubsMap} onOpen={handleOpenMatch} />

          <section className="dx-wrap dx-directory" aria-label={lang === "th" ? "ตัวชี้วัดสำคัญลาลีกา" : "La Liga Key Metrics"}>
            <div className="dx-sechead">
              <h2>{lang === "th" ? "สถิติเด่นประจำฤดูกาล" : "Season Snapshot"}</h2>
              <p className="dx-note">{lang === "th" ? `อัปเดตถึงสัปดาห์ที่ ${selectedMw}` : `Through Matchweek ${selectedMw}`}</p>
            </div>
            <ul className="dx-marks8">
              {kpiCards.map((card) => (
                <li key={card.id} style={clubVars(card.slug ? clubsMap[card.slug]?.color : null)}>
                  <Link prefetch={false} href={card.href}>
                    <Crest slug={card.slug} src={card.clubLogo} size={44} />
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
          </section>

          <section className="dx-wrap dx-directory" id="clubs">
            <h2>{lang === "th" ? "สำรวจทุกสโมสรลาลีกา" : "Explore Every Club"}</h2>
            <p className="dx-lede">
              {lang === "th"
                ? "คลิกเพื่อดูข้อมูลเจาะลึก 9 แท็บ ทั้งผลงาน ขุมกำลัง ค่าเหนื่อย และสถิติผู้จัดการทีม"
                : "Open full 9-tab club dossiers covering seasons, matches, attack, defense, squad, wages & managers."}
            </p>
            <AllClubs clubs={clubs} standings={activeStandings} season={season} seasonLabel={shortSeasonCode(season)} />
          </section>
        </>
      )}

      {/* Match Detail Tactical Modal (shareable via /?match=<id>) */}
      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={modalMatchIds}
        onSelectMatch={handleSwitchMatch}
        onClose={handleCloseMatch}
      />

      {/* Best of 2026 Calendar-Year Recap Modal (session-dismissible) */}
      <BestOf2026Modal suppress={Boolean(activeMatchId)} />
    </div>
  );
}
