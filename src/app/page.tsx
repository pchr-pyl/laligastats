"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart2,
  Calendar,
  ChevronDown,
  GitCompareArrows,
  ListOrdered,
  RefreshCw,
  Trophy,
} from "lucide-react";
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
import { KpiCard } from "@/components/KpiCard";
import { StandingsTable } from "@/components/StandingsTable";
import { RoundMatches } from "@/components/RoundMatches";
import { ClubDirectory } from "@/components/ClubDirectory";
import { MatchDetailModal } from "@/components/MatchDetailModal";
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
  }, [season, retryTick]);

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

  return (
    <div className="space-y-5 sm:space-y-7">
      <link rel="canonical" href="https://laligastats.pages.dev/" />
      {/* Compact Editorial Hero Section */}
      <section
        className="card-surface relative overflow-hidden p-4 sm:p-6"
        style={{
          background:
            "linear-gradient(135deg, var(--surface) 0%, var(--surface) 64%, var(--brand-soft) 100%)",
        }}
      >
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-1.5 sm:space-y-2">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-[11px] font-bold sm:px-3 sm:py-1 ${
                lang === "en" ? "tracking-[0.08em] uppercase" : ""
              }`}
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: isSeasonInProgress ? "var(--brand-text)" : "var(--success-text)",
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: isSeasonInProgress ? "var(--brand-fill)" : "var(--success-fill)",
                }}
              />
              {isSeasonInProgress
                ? lang === "th"
                  ? `ลาลีกา · ${coverageBadgeRange} · กำลังแข่งขัน`
                  : `LA LIGA · ${coverageBadgeRange} · IN PROGRESS`
                : lang === "th"
                  ? `ลาลีกา · ${seasonShort} · จบฤดูกาล`
                  : `LA LIGA · ${seasonShort} · COMPLETED`}
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
              {lang === "th" ? `ลาลิก้า ${seasonShort}` : `La Liga ${seasonShort}`}
            </h1>

            <p className="hidden text-sm text-[var(--text-secondary)] sm:block">
              {lang === "th"
                ? "ศูนย์รวมสถิติลาลีกาสเปนแบบเจาะลึก ผลแข่งล่าสุด ตารางคะแนนย้อนเวลา วิเคราะห์ xG และข้อมูลทุกสโมสร"
                : "Spanish Primera División analytics: latest scores, matchweek time-travel standings, expected goals (xG), and full club dossiers."}
            </p>
          </div>

          {/* Season Picker + CTA Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select
                aria-label={lang === "th" ? "เลือกฤดูกาล" : "Select season"}
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="h-9 appearance-none rounded-full border pl-3.5 pr-8 text-xs font-bold sm:h-10 sm:pl-4 sm:pr-9 cursor-pointer"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                {availableSeasons.map((s) => (
                  <option key={s} value={s}>
                    {lang === "th" ? `ฤดูกาล ${s}` : `Season ${s}`}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] sm:right-3"
              />
            </div>

            <Link
              href="/insights/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:h-10 sm:px-4"
              style={{ backgroundColor: "var(--brand-fill)" }}
            >
              <BarChart2 size={14} />
              <span>{lang === "th" ? "เจาะลึกประจำสัปดาห์" : "Weekly Insights"}</span>
              <ArrowRight size={13} className="hidden sm:inline" />
            </Link>

            <Link
              href="/clubs-compare/"
              className="hidden h-10 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)] sm:inline-flex"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <GitCompareArrows size={14} />
              <span>{lang === "th" ? "เปรียบเทียบสโมสร" : "Compare Clubs"}</span>
            </Link>
          </div>
        </div>

        {/* 3 Crisp Quick-Jump Pills directly under Season Selector */}
        <nav
          aria-label={lang === "th" ? "ทางลัดหน้าแรก" : "Quick jump"}
          className="mt-3.5 flex flex-wrap items-center gap-2 border-t pt-3"
          style={{ borderColor: "var(--border-light)" }}
        >
          <a
            href="#latest-results"
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <Trophy size={12} style={{ color: "var(--brand)" }} />
            <span>{t(lang, "home.jumpResults")}</span>
          </a>
          <a
            href="#standings"
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <ListOrdered size={12} style={{ color: "var(--info)" }} />
            <span>{t(lang, "home.jumpStandings")}</span>
          </a>
          <a
            href="#fixtures"
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <Calendar size={12} style={{ color: "var(--success)" }} />
            <span>{t(lang, "home.jumpFixtures")}</span>
          </a>
        </nav>
      </section>

      {/* Loading / Error States (dimension-matched skeleton prevents CLS) */}
      {loading ? (
        <div className="space-y-5" aria-busy="true" aria-label={lang === "th" ? "กำลังโหลดข้อมูล" : "Loading"}>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div
              className="card-surface h-[680px] animate-pulse xl:col-span-7"
              style={{ backgroundColor: "var(--surface)" }}
            />
            <div
              className="card-surface h-[680px] animate-pulse xl:col-span-5"
              style={{ backgroundColor: "var(--surface)" }}
            />
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={`home-kpi-sk-${i}`}
                className="card-surface h-[108px] animate-pulse p-4"
                style={{ backgroundColor: "var(--surface)" }}
              />
            ))}
          </div>
        </div>
      ) : error || !leagueData ? (
        <div className="card-surface flex flex-col items-center justify-center gap-3 p-10 text-center">
          <p className="text-sm font-semibold text-[var(--text)]">
            {lang === "th" ? "ไม่สามารถโหลดข้อมูลลาลีกาได้" : "Could not load La Liga dataset"}
          </p>
          <p className="text-xs text-[var(--text-muted)]">{error}</p>
          <button
            type="button"
            onClick={() => setRetryTick((x) => x + 1)}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-fill)" }}
          >
            <RefreshCw size={13} />
            {lang === "th" ? "ลองใหม่อีกครั้ง" : "Retry"}
          </button>
        </div>
      ) : (
        <>
          {/* Primary Data Grid:
              Mobile (390px): Latest Results -> Standings -> Upcoming Fixtures
              Desktop (1440px): Standings (7 cols, 2 rows) alongside Latest Results + Upcoming Fixtures rail (5 cols) */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
            <div className="order-1 xl:order-2 xl:col-span-5">
              <RoundMatches
                mode="results"
                data={leagueData}
                selectedMw={selectedMw}
                clubsMap={clubsMap}
                onSelectMatch={handleOpenMatch}
              />
            </div>

            <div className="order-2 xl:order-1 xl:col-span-7 xl:row-span-2">
              <StandingsTable
                data={leagueData}
                selectedMw={selectedMw}
                onSelectMw={setSelectedMw}
                clubsMap={clubsMap}
              />
            </div>

            <div className="order-3 xl:order-3 xl:col-span-5">
              <RoundMatches
                mode="fixtures"
                data={leagueData}
                selectedMw={selectedMw}
                clubsMap={clubsMap}
                onSelectMatch={handleOpenMatch}
              />
            </div>
          </div>

          {/* Grouped KPI Stat Cards (after primary results/standings/fixtures) */}
          <section
            aria-label={lang === "th" ? "ตัวชี้วัดสำคัญลาลีกา" : "La Liga Key Metrics"}
            className="space-y-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                {lang === "th" ? "สถิติเด่นประจำฤดูกาล" : "Season Snapshot"}
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                {lang === "th" ? `อัปเดตถึงสัปดาห์ที่ ${selectedMw}` : `Through Matchweek ${selectedMw}`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-3.5">
              {kpiCards.map((card) => (
                <KpiCard
                  key={card.id}
                  label={card.label}
                  title={card.title}
                  value={card.value}
                  subtitle={card.subtitle}
                  clubLogo={card.clubLogo}
                  accentColor={card.accentColor}
                  href={card.href}
                />
              ))}
            </div>
          </section>

          {/* Explore Every Club Directory */}
          <ClubDirectory
            clubs={clubs}
            standings={leagueData.standings || activeStandings}
            seasonLabel={seasonShort}
          />
        </>
      )}

      {/* Match Detail Tactical Modal (shareable via /?match=<id>) */}
      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={modalMatchIds}
        onSelectMatch={handleSwitchMatch}
        onClose={handleCloseMatch}
      />
    </div>
  );
}
