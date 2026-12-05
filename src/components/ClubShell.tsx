"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronDown,
  GitCompareArrows,
  LayoutDashboard,
  MapPin,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Swords,
  UserCog,
  Users,
} from "lucide-react";
import { CompetitionTabs } from "@/components/CompetitionTabs";
import { COMP_ORDER, type CompGroup } from "@/lib/competitions";
import { fetchClubDossier, fetchClubs, fetchManifest } from "@/lib/data";
import { t } from "@/lib/i18n";
import type { ClubDossierData, ClubInfo, ManifestData } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  filterMatchesByComp,
  formatSeasonShort,
  formatSeasonStartYear,
  getClubAccent,
  getClubDisplayName,
  sortSeasonsAsc,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

export interface ClubDossierContextValue {
  slug: string;
  dossier: ClubDossierData | null;
  clubs: ClubInfo[];
  manifest: ManifestData | null;
  compGroup: CompGroup;
  setCompGroup: (comp: CompGroup) => void;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

const ClubDossierContext = createContext<ClubDossierContextValue | null>(null);

export function useClubDossier(): ClubDossierContextValue {
  const ctx = useContext(ClubDossierContext);
  if (!ctx) {
    throw new Error("useClubDossier must be used within ClubShell");
  }
  return ctx;
}

interface SubTabDef {
  id: string;
  suffix: string;
  labelEn: string;
  labelTh: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const CLUB_SUBTABS: SubTabDef[] = [
  { id: "overview", suffix: "", labelEn: "Overview", labelTh: "ภาพรวม", icon: LayoutDashboard },
  {
    id: "matches",
    suffix: "/matches",
    labelEn: "Scores & Fixtures",
    labelTh: "ผลแข่งและโปรแกรม",
    icon: CalendarDays,
  },
  {
    id: "season",
    suffix: "/season",
    labelEn: "Season detail",
    labelTh: "เจาะลึกรายฤดูกาล",
    icon: BarChart3,
  },
  { id: "attack", suffix: "/attack", labelEn: "Attack", labelTh: "เกมรุก", icon: Swords },
  { id: "defense", suffix: "/defense", labelEn: "Defense", labelTh: "เกมรับ", icon: Shield },
  {
    id: "misc",
    suffix: "/misc",
    labelEn: "Miscellaneous",
    labelTh: "วินัยและอื่นๆ",
    icon: SlidersHorizontal,
  },
  { id: "squad", suffix: "/squad", labelEn: "Squad", labelTh: "ขุมกำลัง", icon: Users },
  { id: "managers", suffix: "/managers", labelEn: "Managers", labelTh: "ผู้จัดการทีม", icon: UserCog },
  {
    id: "compare",
    suffix: "/compare",
    labelEn: "Compare",
    labelTh: "เทียบข้ามฤดูกาล",
    icon: GitCompareArrows,
  },
];

function ClubCrest({
  logo,
  name,
  shortName,
  accent,
}: {
  logo?: string;
  name: string;
  shortName?: string;
  accent: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logo]);

  if (logo && !failed) {
    return (
      <div
        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border p-2 shadow-xs sm:h-[72px] sm:w-[72px]"
        style={{
          backgroundColor: "var(--surface-elevated)",
          borderColor: "var(--border)",
        }}
      >
        <img
          src={logo}
          alt={name}
          width={56}
          height={56}
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold text-white shadow-xs sm:h-[72px] sm:w-[72px]"
      style={{ backgroundColor: accent }}
    >
      {(shortName || name.slice(0, 3)).toUpperCase()}
    </div>
  );
}

export interface ClubShellProps {
  slug: string;
  children: React.ReactNode;
}

export function ClubShell({ slug, children }: ClubShellProps) {
  const pathname = usePathname() || `/${slug}`;
  const router = useRouter();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const [dossier, setDossier] = useState<ClubDossierData | null>(null);
  const [clubs, setClubs] = useState<ClubInfo[]>([]);
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [compGroup, setCompGroup] = useState<CompGroup>("laliga");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setReloadTick((v) => v + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.allSettled([
      fetchClubDossier(slug),
      fetchClubs(),
      fetchManifest(),
    ]).then(([dossierRes, clubsRes, manifestRes]) => {
      if (cancelled) return;
      if (clubsRes.status === "fulfilled") {
        const sorted = [...clubsRes.value].sort((a, b) => {
          if (a.inCurrentSeason !== b.inCurrentSeason) {
            return a.inCurrentSeason ? -1 : 1;
          }
          return a.name.localeCompare(b.name);
        });
        setClubs(sorted);
      }
      if (manifestRes.status === "fulfilled") {
        setManifest(manifestRes.value);
      }
      if (dossierRes.status === "fulfilled") {
        const loaded = dossierRes.value;
        setDossier(loaded);
        // Reset cup/europe filter when switching to a club without matches in that comp
        setCompGroup((prevComp) => {
          if (prevComp === "all" || prevComp === "laliga") return prevComp;
          const hasComp = filterMatchesByComp(loaded.matches || [], prevComp).length > 0;
          return hasComp ? prevComp : "laliga";
        });
      } else {
        setDossier(null);
        setError(
          dossierRes.reason instanceof Error
            ? dossierRes.reason.message
            : "Failed to load club dossier"
        );
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [slug, reloadTick]);

  // Normalized pathname without trailing slash
  const normalizedPath =
    pathname.endsWith("/") && pathname !== "/" ? pathname.slice(0, -1) : pathname;

  // Detect active sub-tab suffix so club switching preserves it
  const activeSubTab = useMemo(() => {
    for (const tab of CLUB_SUBTABS) {
      if (!tab.suffix) continue;
      if (
        normalizedPath === `/${slug}${tab.suffix}` ||
        normalizedPath.startsWith(`/${slug}${tab.suffix}/`)
      ) {
        return tab;
      }
    }
    return CLUB_SUBTABS[0];
  }, [normalizedPath, slug]);

  const handleSwitchClub = useCallback(
    (nextSlug: string) => {
      if (!nextSlug || nextSlug === slug) return;
      const target = `/${nextSlug}${activeSubTab.suffix}/`;
      router.push(target);
    },
    [activeSubTab.suffix, router, slug]
  );

  const clubInfo = useMemo(() => {
    if (dossier?.club) return dossier.club;
    return clubs.find((c) => c.slug === slug) ?? null;
  }, [clubs, dossier?.club, slug]);

  const accent = getClubAccent(clubInfo, theme);

  const oldestClubSeason = useMemo(() => {
    const avail = dossier?.availableSeasons || [];
    return avail.length > 0 ? sortSeasonsAsc(avail)[0] : null;
  }, [dossier?.availableSeasons]);

  const coverageFrom = manifest?.coverageFrom || oldestClubSeason || "2014-2015";
  const latestSeason = manifest?.latestSeason || dossier?.latestSeason || "2026-2027";
  const coverageRangeLabel = `${formatSeasonStartYear(coverageFrom)}–${formatSeasonShort(latestSeason)}`;

  const compCounts = useMemo<Partial<Record<CompGroup, number>> | undefined>(() => {
    if (!dossier?.matches || dossier.matches.length === 0) return undefined;
    const counts: Partial<Record<CompGroup, number>> = {};
    for (const c of COMP_ORDER) {
      counts[c] = filterMatchesByComp(dossier.matches, c).length;
    }
    return counts;
  }, [dossier?.matches]);

  const currentClubs = useMemo(() => clubs.filter((c) => c.inCurrentSeason), [clubs]);
  const historicalClubs = useMemo(() => clubs.filter((c) => !c.inCurrentSeason), [clubs]);

  const ctxValue = useMemo<ClubDossierContextValue>(
    () => ({
      slug,
      dossier,
      clubs,
      manifest,
      compGroup,
      setCompGroup,
      loading,
      error,
      reload,
    }),
    [clubs, compGroup, dossier, error, loading, manifest, reload, slug]
  );

  const clubDisplayName = clubInfo
    ? getClubDisplayName(clubInfo, lang)
    : slug
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");

  return (
    <ClubDossierContext.Provider value={ctxValue}>
      <div className="space-y-5">
        {/* Club Dossier Header Banner */}
        <section
          className="card-surface relative overflow-hidden p-5 sm:p-6"
          style={{
            borderTopWidth: "4px",
            borderTopStyle: "solid",
            borderTopColor: accent,
          }}
        >
          {/* Subtle corner radial wash */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-[0.08] blur-2xl"
            style={{ backgroundColor: accent }}
          />

          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <ClubCrest
                logo={clubInfo?.logo || `/logos/${slug}.svg`}
                name={clubDisplayName}
                shortName={clubInfo?.shortName}
                accent={accent}
              />

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em]"
                    style={{ color: accent }}
                  >
                    <Activity size={12} />
                    {tr(
                      lang,
                      `LA LIGA CLUB DOSSIER · ${coverageRangeLabel}`,
                      `แฟ้มข้อมูลสโมสรลาลีกา · ${coverageRangeLabel}`
                    )}
                  </span>
                  {clubInfo && !clubInfo.inCurrentSeason && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {tr(lang, "Historical", "สโมสรในอดีต")}
                    </span>
                  )}
                </div>

                <h1 className="mt-1 truncate font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
                  {clubDisplayName}
                </h1>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                  {clubInfo?.stadium && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-[var(--text-muted)]" />
                      {lang === "th" && clubInfo.stadiumTh
                        ? clubInfo.stadiumTh
                        : clubInfo.stadium}
                      {clubInfo.city ? ` · ${clubInfo.city}` : ""}
                    </span>
                  )}
                  {clubInfo?.seasons && clubInfo.seasons.length > 0 && (
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {clubInfo.seasons.length}{" "}
                      {tr(lang, "La Liga seasons tracked", "ฤดูกาลลาลีกาในฐานข้อมูล")}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Switch Club Dropdown */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative flex items-center">
                <span className="sr-only">
                  {tr(lang, "Switch club", "เปลี่ยนสโมสร")}
                </span>
                <select
                  aria-label={tr(lang, "Switch club", "เปลี่ยนสโมสร")}
                  value={slug}
                  onChange={(e) => handleSwitchClub(e.target.value)}
                  className="h-10 appearance-none rounded-xl border pl-3.5 pr-9 text-xs font-semibold transition-colors focus:border-[var(--brand)] focus:outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  {currentClubs.length > 0 && (
                    <optgroup label={t(lang, "home.currentClubs")}>
                      {currentClubs.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {getClubDisplayName(c, lang)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {historicalClubs.length > 0 && (
                    <optgroup label={t(lang, "home.historicalClubs")}>
                      {historicalClubs.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {getClubDisplayName(c, lang)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {clubs.length === 0 && (
                    <option value={slug}>{clubDisplayName}</option>
                  )}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-3 text-[var(--text-muted)]"
                />
              </label>
            </div>
          </div>

          {/* 9 Pill Sub-Tabs */}
          <nav
            aria-label={tr(lang, "Club dossier sections", "หมวดหมู่ข้อมูลสโมสร")}
            className="mt-5 flex items-center gap-1.5 overflow-x-auto border-t pt-4 pb-1"
            style={{ borderColor: "var(--border-light)" }}
          >
            {CLUB_SUBTABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSubTab.id === tab.id;
              const href = `/${slug}${tab.suffix}/`;
              return (
                <Link
                  key={tab.id}
                  href={href}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                  style={
                    isActive
                      ? {
                          backgroundColor: accent,
                          color: "#ffffff",
                          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.16)",
                        }
                      : {
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-secondary)",
                        }
                  }
                >
                  <Icon size={13} />
                  <span>{lang === "th" ? tab.labelTh : tab.labelEn}</span>
                </Link>
              );
            })}
          </nav>

          {/* Shared Competition Tabs Row */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <CompetitionTabs
              value={compGroup}
              onChange={setCompGroup}
              counts={compCounts}
            />
            {manifest?.updatedAt && (
              <span className="text-[11px] text-[var(--text-muted)]">
                {t(lang, "common.updated")}: {manifest.updatedAt.slice(0, 10)}
              </span>
            )}
          </div>
        </section>

        {/* Loading / Error / Page Content */}
        {loading ? (
          <div className="card-surface flex min-h-[280px] flex-col items-center justify-center gap-3 p-8 text-center">
            <div
              className="h-8 w-8 animate-spin rounded-full border-2 border-t-transparent"
              style={{ borderColor: accent, borderTopColor: "transparent" }}
            />
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t(lang, "common.loading")}
            </p>
          </div>
        ) : error || !dossier ? (
          <div className="card-surface flex min-h-[260px] flex-col items-center justify-center gap-3 p-8 text-center">
            <p className="font-display text-lg font-bold text-[var(--text)]">
              {t(lang, "common.error")}
            </p>
            <p className="max-w-md text-xs text-[var(--text-muted)]">
              {error ||
                tr(
                  lang,
                  `Club dossier data for "${slug}" is not yet available.`,
                  `ยังไม่มีไฟล์ข้อมูลสำหรับสโมสร "${slug}" ในขณะนี้`
                )}
            </p>
            <button
              type="button"
              onClick={reload}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: "var(--brand)" }}
            >
              <RefreshCw size={13} />
              <span>{t(lang, "common.retry")}</span>
            </button>
          </div>
        ) : (
          <div>{children}</div>
        )}

        {/* Subtle Club Dossier Data Attribution Footer */}
        <p className="pt-2 text-center text-[11px] text-[var(--text-muted)]">
          {tr(
            lang,
            `Data: fbref.com · xG from Understat (La Liga only, from ${formatSeasonStartYear(coverageFrom)})`,
            `ข้อมูล: fbref.com · ค่า xG จาก Understat (เฉพาะลาลีกา ตั้งแต่ฤดูกาล ${formatSeasonStartYear(coverageFrom)})`
          )}
        </p>
      </div>
    </ClubDossierContext.Provider>
  );
}
