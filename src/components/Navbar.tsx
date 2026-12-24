"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeftRight, ArrowRight, ChevronDown, Menu, Moon, Sun, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { t } from "@/lib/i18n";
import { fetchClubs } from "@/lib/data";
import { EPL_SITE_ORIGIN } from "@/lib/site";
import type { ClubInfo } from "@/lib/types";

export interface NavbarProps {
  clubSwitcher?: React.ReactNode;
}

interface NavItem {
  href: string;
  labelKey: string;
  exact?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", labelKey: "nav.allClubs", exact: true },
  { href: "/europe", labelKey: "nav.europe" },
  { href: "/insights", labelKey: "nav.insights" },
  { href: "/players-compare", labelKey: "nav.comparePlayers" },
  { href: "/clubs-compare", labelKey: "nav.compareClubs" },
  { href: "/tactical-board", labelKey: "nav.tacticalBoard" },
];

function LaLigaEmblem() {
  const [imgError, setImgError] = useState(false);

  if (!imgError) {
    return (
      <img
        src="/logos/laliga.svg"
        alt=""
        width={34}
        height={34}
        onError={() => setImgError(true)}
        className="h-[34px] w-[34px] max-[360px]:h-7 max-[360px]:w-7 rounded-lg object-contain shrink-0"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-[34px] w-[34px] max-[360px]:h-7 max-[360px]:w-7 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold text-white shadow-xs"
      style={{ backgroundColor: "var(--brand)" }}
    >
      LL
    </span>
  );
}

export function Navbar({ clubSwitcher }: NavbarProps) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [clubs, setClubs] = useState<ClubInfo[]>([]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (clubSwitcher !== undefined) return;
    let cancelled = false;
    fetchClubs()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) {
          const sorted = [...list].sort((a, b) => {
            if (a.inCurrentSeason !== b.inCurrentSeason) {
              return a.inCurrentSeason ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
          });
          setClubs(sorted);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [clubSwitcher]);

  const normalizedPath = pathname.endsWith("/") && pathname !== "/"
    ? pathname.slice(0, -1)
    : pathname;

  const isNavActive = (item: NavItem) => {
    if (item.exact) {
      return normalizedPath === "/";
    }
    return normalizedPath === item.href || normalizedPath.startsWith(`${item.href}/`);
  };

  const currentSlug = clubs.find((c) => normalizedPath === `/${c.slug}`)?.slug ?? "";
  const currentClubs = clubs.filter((c) => c.inCurrentSeason);
  const historicalClubs = clubs.filter((c) => !c.inCurrentSeason);

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md transition-colors"
      style={{
        backgroundColor: "color-mix(in srgb, var(--surface) 92%, transparent)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 max-[360px]:gap-1.5 max-[360px]:px-2">
        {/* Brand Emblem + Title */}
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 max-[360px]:gap-1.5 shrink-0"
        >
          <LaLigaEmblem />
          <div className="leading-tight">
            <div className="font-display text-[17px] max-[360px]:text-[14px] font-bold tracking-tight text-[var(--text)] group-hover:text-[var(--brand-text)] transition-colors whitespace-nowrap">
              <span className="max-[360px]:hidden">{t(lang, "brand.title")}</span>
              <span className="hidden max-[360px]:inline">La Liga</span>
            </div>
            <div className="hidden text-[11px] font-medium text-[var(--text-muted)] sm:block">
              {t(lang, "brand.subtitle")}
            </div>
          </div>
        </Link>

        {/* Center Navigation Pills */}
        <nav
          aria-label="Primary navigation"
          className="hidden xl:flex items-center gap-1 rounded-full border p-1"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-light)",
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all whitespace-nowrap"
                style={
                  active
                    ? {
                        backgroundColor: "var(--brand-fill)",
                        color: "#ffffff",
                        boxShadow: "0 1px 3px rgba(200, 30, 26, 0.28)",
                      }
                    : {
                        color: "var(--text-secondary)",
                      }
                }
              >
                {t(lang, item.labelKey)}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls: Club Switcher + Lang Pill + Theme Button */}
        <div className="flex items-center gap-2 max-[360px]:gap-1 shrink-0">
          {clubSwitcher !== undefined ? (
            <div className="hidden md:block">{clubSwitcher}</div>
          ) : clubs.length > 0 ? (
            <div className="relative hidden md:block">
              <select
                aria-label={t(lang, "nav.switchClub")}
                value={currentSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  if (slug) {
                    router.push(`/${slug}/`);
                  }
                }}
                className="h-9 max-w-[175px] appearance-none rounded-full border pl-3 pr-8 text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                <option value="">{t(lang, "nav.switchClub")}</option>
                {currentClubs.length > 0 && (
                  <optgroup label={t(lang, "home.currentClubs")}>
                    {currentClubs.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {lang === "th" && c.nameTh ? c.nameTh : c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {historicalClubs.length > 0 && (
                  <optgroup label={t(lang, "home.historicalClubs")}>
                    {historicalClubs.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {lang === "th" && c.nameTh ? c.nameTh : c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
            </div>
          ) : null}

          {/* Sister Site: Premier League Switch */}
          <a
            href={EPL_SITE_ORIGIN}
            aria-label={t(lang, "nav.switchToEpl")}
            title={t(lang, "nav.switchToEpl")}
            className="hidden sm:inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] px-3 text-xs font-semibold whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:border-[var(--brand)] hover:bg-[var(--surface)] hover:text-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-1"
          >
            <ArrowLeftRight size={13} className="shrink-0" aria-hidden="true" />
            <span className="min-[1360px]:hidden">{t(lang, "nav.eplShort")}</span>
            <span className="hidden min-[1360px]:inline">{t(lang, "nav.eplLabel")}</span>
          </a>

          {/* ไทย / EN Segmented Pill Toggle */}
          <div
            role="group"
            aria-label={lang === "th" ? "สลับภาษา" : "Language switch"}
            className="inline-flex items-center rounded-full border p-0.5 text-xs font-semibold max-[360px]:text-[11px]"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <button
              type="button"
              onClick={() => setLang("th")}
              aria-pressed={lang === "th"}
              className="rounded-full px-2.5 py-1 max-[360px]:px-2 transition-all cursor-pointer"
              style={
                lang === "th"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)", boxShadow: "var(--shadow-sm)" }
                  : { color: "var(--text-secondary)" }
              }
            >
              ไทย
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className="rounded-full px-2.5 py-1 max-[360px]:px-2 transition-all cursor-pointer"
              style={
                lang === "en"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)", boxShadow: "var(--shadow-sm)" }
                  : { color: "var(--text-secondary)" }
              }
            >
              EN
            </button>
          </div>

          {/* Dark / Light Circular Button */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t(lang, "nav.toggleTheme")}
            title={t(lang, "nav.toggleTheme")}
            className="inline-flex h-9 w-9 max-[360px]:h-8 max-[360px]:w-8 shrink-0 items-center justify-center rounded-full border transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text-secondary)",
            }}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={lang === "th" ? "เปิดหรือปิดเมนูนำทาง" : "Toggle navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            className="inline-flex h-9 w-9 max-[360px]:h-8 max-[360px]:w-8 shrink-0 items-center justify-center rounded-full border xl:hidden cursor-pointer"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Expandable Nav Drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t px-4 py-3 xl:hidden"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex flex-wrap gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors"
                  style={
                    active
                      ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                      : {
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-secondary)",
                        }
                  }
                >
                  {t(lang, item.labelKey)}
                </Link>
              );
            })}
          </div>
          {clubs.length > 0 && clubSwitcher === undefined && (
            <div className="mt-3 md:hidden">
              <select
                aria-label={t(lang, "nav.switchClub")}
                value={currentSlug}
                onChange={(e) => {
                  const slug = e.target.value;
                  if (slug) {
                    setMobileOpen(false);
                    router.push(`/${slug}/`);
                  }
                }}
                className="h-9 w-full rounded-lg border px-3 text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                <option value="">{t(lang, "nav.switchClub")}</option>
                {currentClubs.length > 0 && (
                  <optgroup label={t(lang, "home.currentClubs")}>
                    {currentClubs.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {lang === "th" && c.nameTh ? c.nameTh : c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {historicalClubs.length > 0 && (
                  <optgroup label={t(lang, "home.historicalClubs")}>
                    {historicalClubs.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {lang === "th" && c.nameTh ? c.nameTh : c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          )}
          <div
            className="mt-3 border-t pt-3 sm:hidden"
            style={{ borderColor: "var(--border-light)" }}
          >
            <a
              href={EPL_SITE_ORIGIN}
              aria-label={t(lang, "nav.switchToEpl")}
              title={t(lang, "nav.switchToEpl")}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-1"
            >
              <span className="inline-flex items-center gap-2">
                <ArrowLeftRight size={14} className="shrink-0 text-[var(--brand)]" aria-hidden="true" />
                <span>{t(lang, "nav.eplLabel")}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                <span>eplstats.pages.dev</span>
                <ArrowRight size={13} aria-hidden="true" />
              </span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

export function SisterLeagueFooterLink() {
  const lang = useAppStore((s) => s.lang);

  return (
    <a
      href={EPL_SITE_ORIGIN}
      aria-label={t(lang, "nav.switchToEpl")}
      title={t(lang, "nav.switchToEpl")}
      className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--brand)] focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
    >
      <ArrowLeftRight size={12} className="shrink-0" aria-hidden="true" />
      <span>{t(lang, "nav.eplLabel")}</span>
    </a>
  );
}
