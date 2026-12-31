"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Menu, Moon, Sun } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { t } from "@/lib/i18n";
import { useClubs } from "@/lib/dx/client";
import { clubName } from "@/lib/dx/theme";
import { EPL_SITE_ORIGIN } from "@/lib/site";
import { Crest } from "@/components/dx/bits";
import { Sheet } from "@/components/dx/Sheet";
import { AllClubs } from "@/components/dx/AllClubs";

const NAV_ITEMS = [
  { href: "/", labelKey: "nav.allClubs" },
  { href: "/recap2026/", labelKey: "nav.recap2026" },
  { href: "/europe/", labelKey: "nav.europe" },
  { href: "/insights/", labelKey: "nav.insights" },
  { href: "/players-compare/", labelKey: "nav.comparePlayers" },
  { href: "/clubs-compare/", labelKey: "nav.compareClubs" },
  { href: "/tactical-board/", labelKey: "nav.tacticalBoard" },
];

export function Navbar() {
  const pathname = usePathname() || "/";
  const lang = useAppStore((s) => s.lang);
  const setLang = useAppStore((s) => s.setLang);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const openFeedback = useAppStore((s) => s.openFeedback);
  const [menu, setMenu] = useState(false);
  const { clubs } = useClubs();
  const strip = useRef<HTMLElement>(null);

  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  const current = clubs.find((c) => path.startsWith(`/${c.slug}/`))?.slug ?? null;
  const now = clubs
    .filter((c) => c.inCurrentSeason || c.slug === current)
    .sort((a, b) => a.name.localeCompare(b.name));

  useEffect(() => {
    const nav = strip.current;
    const el = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && el) nav.scrollLeft = el.offsetLeft - nav.clientWidth / 2 + el.clientWidth / 2;
  }, [current, clubs]);

  useEffect(() => setMenu(false), [pathname]);

  const links = NAV_ITEMS.map((n) => {
    const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
    return (
      <Link key={n.href} prefetch={false} href={n.href} aria-current={on ? "page" : undefined} onClick={() => setMenu(false)}>
        {t(lang, n.labelKey)}
      </Link>
    );
  });

  return (
    <header className="dx dx-top">
      <div className="dx-bar">
        <Link href="/" className="dx-brand" aria-label={t(lang, "brand.title")}>
          <img src="/logos/laliga.svg" width={42} height={32} alt="" />
          <span>{t(lang, "brand.title")}</span>
        </Link>
        <nav className="dx-nav" aria-label={lang === "th" ? "เมนูหลัก" : "Primary navigation"}>{links}</nav>
        <div className="dx-tools">
          <a
            href={EPL_SITE_ORIGIN}
            className="dx-tool dx-tool-epl"
            aria-label={t(lang, "nav.switchToEpl")}
            title={t(lang, "nav.switchToEpl")}
          >
            <ArrowLeftRight size={14} aria-hidden />
            <span>{t(lang, "nav.eplShort")}</span>
          </a>
          <button
            type="button"
            className="dx-tool"
            onClick={() => setLang(lang === "th" ? "en" : "th")}
            aria-label={lang === "th" ? "Switch to English" : "เปลี่ยนเป็นภาษาไทย"}
          >
            {lang === "th" ? "EN" : "ไทย"}
          </button>
          <button type="button" className="dx-tool" onClick={toggleTheme} aria-label={t(lang, "nav.toggleTheme")} title={t(lang, "nav.toggleTheme")}>
            {theme === "dark" ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
          </button>
          <button type="button" className="dx-tool" onClick={() => setMenu(true)} aria-label={lang === "th" ? "เปิดเมนู" : "Open menu"} aria-haspopup="dialog">
            <Menu size={19} aria-hidden />
          </button>
        </div>
      </div>
      <nav ref={strip} className="dx-strip" aria-label={t(lang, "home.currentClubs")}>
        {now.map((c) => (
          <Link prefetch={false} key={c.slug} href={`/${c.slug}/`} title={clubName(c, lang)} aria-label={clubName(c, lang)} aria-current={current === c.slug ? "page" : undefined}>
            <Crest slug={c.slug} size={26} />
          </Link>
        ))}
      </nav>
      <Sheet side open={menu} onClose={() => setMenu(false)} title={lang === "th" ? "เมนู" : "Menu"}>
        <nav className="dx-menu" aria-label={lang === "th" ? "ทุกหน้า" : "All pages"}>
          {links}
          <a href={EPL_SITE_ORIGIN} aria-label={t(lang, "nav.switchToEpl")}>
            <ArrowLeftRight size={15} aria-hidden /> {t(lang, "nav.eplLabel")}
          </a>
          <button type="button" onClick={() => { setMenu(false); openFeedback(); }}>
            {lang === "th" ? "แจ้งปัญหาหรือเสนอแนะ" : "Send feedback"}
          </button>
        </nav>
        {menu && <AllClubs clubs={clubs} onPick={() => setMenu(false)} />}
      </Sheet>
    </header>
  );
}

export function SisterLeagueFooterLink() {
  const lang = useAppStore((s) => s.lang);
  return (
    <a href={EPL_SITE_ORIGIN} aria-label={t(lang, "nav.switchToEpl")} title={t(lang, "nav.switchToEpl")} className="inline-flex items-center gap-1">
      <ArrowLeftRight size={12} className="shrink-0" aria-hidden="true" />
      <span>{t(lang, "nav.eplLabel")}</span>
    </a>
  );
}
