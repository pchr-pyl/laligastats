"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { COMP_ORDER, getCompLabel, type CompGroup } from "@/lib/competitions";
import { fetchClubDossier, fetchClubs, fetchManifest } from "@/lib/data";
import {
  formatBkkDate,
  formatBkkTime,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
} from "@/lib/format";
import { t } from "@/lib/i18n";
import { clubVars } from "@/lib/dx/theme";
import { Crest, Notice, Roll, Words } from "@/components/dx/bits";
import { Pills, Skeleton } from "@/components/dx/kit";
import type { ClubDossierData, ClubInfo, ManifestData } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  filterMatchesByComp,
  formatSeasonShort,
  formatSeasonStartYear,
  getClubDisplayName,
  getSeasonRowsForComp,
  sortSeasonsAsc,
  tr,
  type ExtendedClubMatchRow,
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
}

const CLUB_SUBTABS: SubTabDef[] = [
  { id: "overview", suffix: "", labelEn: "Overview", labelTh: "ภาพรวม" },
  { id: "matches", suffix: "/matches", labelEn: "Scores & Fixtures", labelTh: "ผลแข่งและโปรแกรม" },
  { id: "season", suffix: "/season", labelEn: "Season detail", labelTh: "เจาะลึกรายฤดูกาล" },
  { id: "attack", suffix: "/attack", labelEn: "Attack", labelTh: "เกมรุก" },
  { id: "defense", suffix: "/defense", labelEn: "Defense", labelTh: "เกมรับ" },
  { id: "misc", suffix: "/misc", labelEn: "Miscellaneous", labelTh: "วินัยและอื่นๆ" },
  { id: "squad", suffix: "/squad", labelEn: "Squad", labelTh: "ขุมกำลัง" },
  { id: "managers", suffix: "/managers", labelEn: "Managers", labelTh: "ผู้จัดการทีม" },
  { id: "compare", suffix: "/compare", labelEn: "Compare", labelTh: "เทียบข้ามฤดูกาล" },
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
  const bgRgb: [number, number, number] = theme === "dark" ? [42, 19, 19] : [246, 243, 241];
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
  return theme === "dark" ? "#fcf5f3" : "#2a0b0c";
}

function ordinal(n: number, lang: string): string {
  if (lang === "th") return "";
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return s[(v - 20) % 10] ?? s[v] ?? s[0];
}

export interface ClubShellProps {
  slug: string;
  children: React.ReactNode;
}

export function ClubShell({ slug, children }: ClubShellProps) {
  const pathname = usePathname() || `/${slug}`;
  const router = useRouter();
  const lang = useAppStore((s) => s.lang);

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

  const normalizedPath =
    pathname.endsWith("/") && pathname !== "/" ? pathname.slice(0, -1) : pathname;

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
      router.push(`/${nextSlug}${activeSubTab.suffix}/`);
    },
    [activeSubTab.suffix, router, slug]
  );

  const clubInfo = useMemo(() => {
    if (dossier?.club) return dossier.club;
    return clubs.find((c) => c.slug === slug) ?? null;
  }, [clubs, dossier?.club, slug]);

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

  const compCounts = useMemo<Partial<Record<CompGroup, number>>>(() => {
    const counts: Partial<Record<CompGroup, number>> = {};
    if (!dossier?.matches || dossier.matches.length === 0) return counts;
    for (const c of COMP_ORDER) {
      counts[c] = filterMatchesByComp(dossier.matches, c).length;
    }
    return counts;
  }, [dossier?.matches]);

  const latestLeagueRow = useMemo(() => {
    if (!dossier) return null;
    const rows = getSeasonRowsForComp(dossier, "laliga");
    return rows.length > 0 ? rows[rows.length - 1] : null;
  }, [dossier]);

  const nextMatch = useMemo(() => {
    if (!dossier?.matches?.length) return null;
    const upcoming = (dossier.matches as ExtendedClubMatchRow[])
      .filter(
        (m) =>
          m.season === latestSeason &&
          (m.status === "scheduled" || (m.gf === null && m.status !== "postponed"))
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0] ?? null;
  }, [dossier?.matches, latestSeason]);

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

  const smallHero = activeSubTab.id !== "overview";
  const isOverview = !smallHero;

  return (
    <ClubDossierContext.Provider value={ctxValue}>
      <div className="dx" style={clubVars(clubInfo?.color)}>
        {/* Full-bleed club-colored hero */}
        <section className="dx-clubhero" data-small={smallHero || undefined}>
          <span className="dx-clubhero-crest" aria-hidden="true">
            <Crest slug={slug} src={clubInfo?.logo} size={420} />
          </span>

          <div className="dx-wrap dx-clubhero-in">
            <div className="dx-clubhero-top">
              <div className="dx-clubhero-eyebrow">
                <span>
                  {tr(
                    lang,
                    `LA LIGA CLUB DOSSIER · ${coverageRangeLabel}`,
                    `แฟ้มข้อมูลสโมสรลาลีกา · ${coverageRangeLabel}`
                  )}
                </span>
                {clubInfo && !clubInfo.inCurrentSeason && (
                  <span className="dx-clubhero-badge">
                    {tr(lang, "Historical", "สโมสรในอดีต")}
                  </span>
                )}
              </div>

              <label className="dx-inl">
                <span className="dx-sr">{tr(lang, "Switch club", "เปลี่ยนสโมสร")}</span>
                <select
                  aria-label={tr(lang, "Switch club", "เปลี่ยนสโมสร")}
                  value={slug}
                  onChange={(e) => handleSwitchClub(e.target.value)}
                  className="dx-select dx-clubhero-select"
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
                  {clubs.length === 0 && <option value={slug}>{clubDisplayName}</option>}
                </select>
              </label>
            </div>

            <h1>
              <Words text={clubDisplayName} />
            </h1>

            <div className="dx-clubhero-meta">
              {clubInfo?.stadium && (
                <span>
                  {lang === "th" && clubInfo.stadiumTh ? clubInfo.stadiumTh : clubInfo.stadium}
                  {clubInfo.city ? ` · ${clubInfo.city}` : ""}
                </span>
              )}
              {clubInfo?.seasons && clubInfo.seasons.length > 0 && (
                <span>
                  {formatInt(clubInfo.seasons.length)}{" "}
                  {tr(lang, "La Liga seasons tracked", "ฤดูกาลลาลีกาในฐานข้อมูล")}
                </span>
              )}
            </div>

            {latestLeagueRow && (
              <p className="dx-clubhero-rank">
                {lang === "th" && latestLeagueRow.rank != null && <small>อันดับ</small>}
                {latestLeagueRow.rank != null ? (
                  <>
                    <Roll value={latestLeagueRow.rank} />
                    <sup>{ordinal(latestLeagueRow.rank, lang)}</sup>
                  </>
                ) : (
                  <span>—</span>
                )}
                <small className="dx-clubhero-s">{latestLeagueRow.season}</small>
              </p>
            )}

            {isOverview && latestLeagueRow && (
              <dl className="dx-facts">
                <div>
                  <dt>{tr(lang, "Points", "คะแนน")}</dt>
                  <dd>{formatInt(latestLeagueRow.pts)}</dd>
                </div>
                <div>
                  <dt>{tr(lang, "Won, drawn, lost", "ชนะ เสมอ แพ้")}</dt>
                  <dd>
                    {formatInt(latestLeagueRow.w)}–{formatInt(latestLeagueRow.d)}–{formatInt(latestLeagueRow.l)}
                  </dd>
                </div>
                <div>
                  <dt>{tr(lang, "Goals", "ประตูได้เสีย")}</dt>
                  <dd>
                    {formatInt(latestLeagueRow.gf)}:{formatInt(latestLeagueRow.ga)}
                  </dd>
                </div>
                <div>
                  <dt>{tr(lang, "Goal difference", "ผลต่าง")}</dt>
                  <dd>{formatSignedInt(latestLeagueRow.gd)}</dd>
                </div>
                <div>
                  <dt>{tr(lang, "Points / match", "แต้ม/นัด")}</dt>
                  <dd>{formatDecimal(latestLeagueRow.ppg)}</dd>
                </div>
                <div>
                  <dt>{tr(lang, "Win %", "ชนะ %")}</dt>
                  <dd>{formatPercent(latestLeagueRow.winPct)}</dd>
                </div>
              </dl>
            )}

            {isOverview && nextMatch && (
              <p className="dx-nextup">
                <span>{tr(lang, "Next", "นัดต่อไป")}</span>
                <Crest slug={nextMatch.opponentSlug} src={nextMatch.opponentLogo} size={24} />
                <b>
                  {lang === "th" && nextMatch.opponentNameTh
                    ? nextMatch.opponentNameTh
                    : nextMatch.opponentName}
                </b>
                <span>
                  {nextMatch.venue === "H"
                    ? tr(lang, "at home", "เหย้า")
                    : nextMatch.venue === "A"
                      ? tr(lang, "away", "เยือน")
                      : tr(lang, "neutral", "สนามกลาง")}
                </span>
                <span>
                  {formatBkkDate(nextMatch.date, lang, nextMatch.timeUtc, nextMatch.timeBkk)}
                  {nextMatch.timeBkk || nextMatch.timeUtc
                    ? ` · ${formatBkkTime(nextMatch.timeBkk ?? `${nextMatch.timeUtc} UTC`)}`
                    : ""}
                </span>
              </p>
            )}
          </div>
        </section>

        {/* Sticky 9-tab club navigation */}
        <nav
          className="dx-subnav"
          aria-label={tr(lang, "Club dossier sections", "หมวดหมู่ข้อมูลสโมสร")}
        >
          <div>
            {CLUB_SUBTABS.map((tab) => {
              const isActive = activeSubTab.id === tab.id;
              const href = `/${slug}${tab.suffix}/`;
              return (
                <Link
                  key={tab.id}
                  prefetch={false}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                >
                  {lang === "th" ? tab.labelTh : tab.labelEn}
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Shared Competition Filter Strip */}
        <div className="dx-wrap dx-compbar">
          <Pills
            label={tr(lang, "Competition filter", "ตัวกรองรายการแข่งขัน")}
            value={compGroup}
            onChange={setCompGroup}
            options={COMP_ORDER.map((c) => {
              const cnt = compCounts[c];
              return {
                v: c,
                label:
                  cnt !== undefined
                    ? `${getCompLabel(c, lang, true)} (${formatInt(cnt)})`
                    : getCompLabel(c, lang, true),
                off: cnt === 0 && c !== compGroup,
              };
            })}
          />
          {manifest?.updatedAt && (
            <span className="dx-compbar-upd">
              {t(lang, "common.updated")}: {manifest.updatedAt.slice(0, 10)}
            </span>
          )}
        </div>

        {/* Loading / Error / Page Content */}
        {loading ? (
          <div className="dx-wrap py-6">
            <Skeleton h={720} label={t(lang, "common.loading")} />
          </div>
        ) : error || !dossier ? (
          <div className="dx-wrap py-6">
            <Notice
              title={t(lang, "common.error")}
              body={
                error ||
                tr(
                  lang,
                  `Club dossier data for "${slug}" is not yet available.`,
                  `ยังไม่มีไฟล์ข้อมูลสำหรับสโมสร "${slug}" ในขณะนี้`
                )
              }
              action={
                <button type="button" className="dx-btn dx-btn-solid" onClick={reload}>
                  {t(lang, "common.retry")}
                </button>
              }
            />
          </div>
        ) : (
          <div className="dx-wrap dx-stack dx-viewin">{children}</div>
        )}

        {/* Attribution footer note */}
        <p className="dx-wrap dx-note" style={{ paddingBottom: "2.5rem" }}>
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
