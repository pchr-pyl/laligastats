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

function parseHexRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const raw = m[1];
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g).toString(16).padStart(2, "0")}${clamp(b).toString(16).padStart(2, "0")}`;
}

function srgbRelLuminance([r, g, b]: [number, number, number]): number {
  const toLin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(lumA: number, lumB: number): number {
  const light = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (light + 0.05) / (dark + 0.05);
}

/** Pick #111827 or #ffffff foreground with highest WCAG AA contrast on bgHex. */
export function getContrastTextOnBg(bgHex: string): string {
  const rgb = parseHexRgb(bgHex);
  if (!rgb) return "#ffffff";
  const lum = srgbRelLuminance(rgb);
  const onWhite = contrastRatio(lum, 1.0);
  const onDark = contrastRatio(lum, srgbRelLuminance([17, 24, 39]));
  return onDark >= onWhite ? "#111827" : "#ffffff";
}

/** Darken (light mode) or lighten (dark mode) a club accent color until it meets >=4.5:1 against surface. */
export function getAccessibleAccentText(accentHex: string, theme: "light" | "dark"): string {
  const rgb = parseHexRgb(accentHex);
  if (!rgb) return "var(--brand-text)";
  // Check against worst-case surface in each theme (#f7f7f8 light, #201a1c dark elevated)
  const bgRgb: [number, number, number] = theme === "dark" ? [32, 26, 28] : [247, 247, 248];
  const bgLum = srgbRelLuminance(bgRgb);
  let cur: [number, number, number] = [...rgb];
  if (contrastRatio(srgbRelLuminance(cur), bgLum) >= 4.7) {
    return rgbToHex(cur[0], cur[1], cur[2]);
  }
  const target: [number, number, number] = theme === "dark" ? [255, 255, 255] : [0, 0, 0];
  for (let step = 1; step <= 20; step += 1) {
    const f = step / 20;
    const candidate: [number, number, number] = [
      rgb[0] + (target[0] - rgb[0]) * f,
      rgb[1] + (target[1] - rgb[1]) * f,
      rgb[2] + (target[2] - rgb[2]) * f,
    ];
    cur = candidate;
    if (contrastRatio(srgbRelLuminance(candidate), bgLum) >= 4.7) {
      return rgbToHex(candidate[0], candidate[1], candidate[2]);
    }
  }
  return theme === "dark" ? "#f5f2f2" : "#111827";
}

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
          alt=""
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
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold shadow-xs sm:h-[72px] sm:w-[72px]"
      style={{ backgroundColor: accent, color: getContrastTextOnBg(accent) }}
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
  const [domTheme, setDomTheme] = useState<"light" | "dark">(theme);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => {
      const attr = document.documentElement.getAttribute("data-theme");
      setDomTheme(attr === "dark" ? "dark" : "light");
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, [theme]);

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

  const accent = getClubAccent(clubInfo, domTheme);
  const accentText = useMemo(() => getAccessibleAccentText(accent, domTheme), [accent, domTheme]);
  const accentPillFg = useMemo(() => getContrastTextOnBg(accent), [accent]);
  const xgSourceLabel = useMemo(() => {
    const src = manifest?.sources;
    if (src && typeof src === "object" && !Array.isArray(src)) {
      const xg = (src as Record<string, unknown>).xg;
      if (typeof xg === "string" && xg.trim()) return xg.trim();
    }
    return "FotMob (Understat fallback)";
  }, [manifest?.sources]);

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
                    className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                      lang === "en" ? "uppercase tracking-[0.09em]" : ""
                    }`}
                    style={{ color: accentText }}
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
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        lang === "en" ? "uppercase tracking-wide" : ""
                      }`}
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {tr(lang, "Historical", "สโมสรในอดีต")}
                    </span>
                  )}
                </div>

                <h1 className="mt-1 truncate font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
                  {clubDisplayName}
                </h1>

                <div className="mt-1.5 flex min-h-[20px] flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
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
                  className="h-10 appearance-none rounded-xl border pl-3.5 pr-9 text-xs font-semibold transition-colors focus:border-[var(--brand)] cursor-pointer"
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

          {/* 9 Pill Sub-Tabs with right-edge scroll fade cue */}
          <div className="relative mt-5 border-t pt-4" style={{ borderColor: "var(--border-light)" }}>
            <nav
              aria-label={tr(lang, "Club dossier sections", "หมวดหมู่ข้อมูลสโมสร")}
              className="flex items-center gap-1.5 overflow-x-auto pb-1 pr-8 lg:pr-0"
            >
              {CLUB_SUBTABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeSubTab.id === tab.id;
                const href = `/${slug}${tab.suffix}/`;
                return (
                  <Link
                    key={tab.id}
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                    style={
                      isActive
                        ? {
                            backgroundColor: accent,
                            color: accentPillFg,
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
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 right-0 top-4 w-10 lg:hidden"
              style={{
                background: "linear-gradient(to left, var(--surface) 20%, transparent)",
              }}
            />
          </div>

          {/* Shared Competition Tabs Row */}
          <div className="mt-3.5 flex min-h-[38px] flex-wrap items-center justify-between gap-3">
            <CompetitionTabs
              value={compGroup}
              onChange={setCompGroup}
              counts={compCounts}
            />
            <span className="min-h-[16px] text-[11px] text-[var(--text-muted)]">
              {manifest?.updatedAt
                ? `${t(lang, "common.updated")}: ${manifest.updatedAt.slice(0, 10)}`
                : ""}
            </span>
          </div>
        </section>

        {/* Loading / Error / Page Content (dimension-matched skeleton prevents CLS) */}
        {loading ? (
          <div
            className="min-h-[1400px] space-y-5"
            aria-busy="true"
            aria-label={t(lang, "common.loading")}
          >
            <div className="card-surface h-[212px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={`club-kpi-sk-${i}`}
                  className="card-surface h-[108px] animate-pulse p-4"
                  style={{ backgroundColor: "var(--surface)" }}
                />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="card-surface h-[380px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
              <div className="card-surface h-[380px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
            </div>
            <div className="card-surface h-[460px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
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
              style={{ backgroundColor: "var(--brand-fill)" }}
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
            `Data: fbref.com · xG: ${xgSourceLabel} (La Liga only, from ${formatSeasonStartYear(coverageFrom)})`,
            `ข้อมูล: fbref.com · ค่า xG: ${xgSourceLabel} (เฉพาะลาลีกา ตั้งแต่ฤดูกาล ${formatSeasonStartYear(coverageFrom)})`
          )}
        </p>
      </div>
    </ClubDossierContext.Provider>
  );
}
