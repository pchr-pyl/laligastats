"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Globe, Link2, RefreshCw } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { fetchEurope, fetchManifest } from "@/lib/data";
import { formatInt, formatPercent } from "@/lib/format";
import { KpiCard } from "@/components/KpiCard";
import { EuropeSpotlight } from "@/components/europe/EuropeSpotlight";
import { EuropeMatrixAndTrophies } from "@/components/europe/EuropeMatrixAndTrophies";
import type { EuropeData, ManifestData } from "@/lib/types";

const QUICK_JUMP_PILLS = [
  { id: "season-spotlight", en: "Season Spotlight", th: "เจาะลึกรายฤดูกาล" },
  { id: "all-seasons-matrix", en: "All-Seasons Matrix", th: "เมทริกซ์ทุกฤดูกาล" },
  { id: "finals-trophies", en: "Finals & Trophies", th: "แชมป์และนัดชิงฯ" },
  { id: "all-time-leaderboard", en: "All-Time Leaderboard", th: "ทำเนียบผลงานรวม" },
];

export default function EuropePage() {
  const lang = useAppStore((s) => s.lang);

  const [data, setData] = useState<EuropeData | null>(null);
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([fetchEurope(), fetchManifest().catch(() => null)])
      .then(([eur, man]) => {
        if (cancelled) return;
        setData(eur);
        setManifest(man);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load European data");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const allCampaigns = useMemo(() => {
    if (!data) return [];
    const merged = [
      ...(data.currentCampaigns ?? []),
      ...(data.historicalCampaigns ?? []),
    ];
    const seen = new Set<string>();
    return merged.filter((c) => {
      const key = `${c.season}-${c.competition}-${c.clubSlug}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data]);

  const seasons = useMemo(() => {
    const set = new Set<string>();
    if (data?.season) set.add(data.season);
    for (const c of allCampaigns) set.add(c.season);
    return Array.from(set).sort();
  }, [data, allCampaigns]);

  const coverageFrom = manifest?.coverageFrom || data?.coverageFrom || "2014-2015";
  const latestSeason = data?.season || manifest?.latestSeason || "2026-2027";
  const shortSeason = (s: string) => {
    const p = s.split("-");
    return p.length === 2 && p[0].length === 4 && p[1].length === 4 ? `${p[0]}/${p[1].slice(2)}` : s;
  };
  const coverageStartLabel = shortSeason(coverageFrom);
  const latestShortLabel = shortSeason(latestSeason).slice(2);

  // 4 Hero KPIs
  const heroKpis = useMemo(() => {
    const trophies = (data?.trophiesAndFinals ?? []).filter((t) => !t.isRunnerUp);
    let ucl = 0;
    let uel = 0;
    let uecl = 0;
    let sc = 0;
    for (const tr of trophies) {
      const v = tr.competition.toLowerCase();
      if (v.includes("super")) sc += 1;
      else if (v.includes("conference") || v === "uecl") uecl += 1;
      else if (v.includes("europa") || v === "uel") uel += 1;
      else ucl += 1;
    }

    const uniqueClubs = new Set(allCampaigns.map((c) => c.clubSlug)).size;
    const totalMp = allCampaigns.reduce((s, c) => s + c.mp, 0);
    const totalW = allCampaigns.reduce((s, c) => s + c.w, 0);
    const combinedWinRate = totalMp > 0 ? (totalW / totalMp) * 100 : 0;

    const currentClubs = (data?.currentCampaigns ?? []).filter(
      (c) => !c.competition.toLowerCase().includes("super")
    );
    const activeCount = currentClubs.filter((c) => c.status === "active").length;
    const totalCurrent = currentClubs.length;

    return {
      totalTrophies: trophies.length,
      breakdown: `UCL ${formatInt(ucl)} · UEL ${formatInt(uel)} · UECL ${formatInt(uecl)} · SC ${formatInt(sc)}`,
      uniqueClubs,
      combinedWinRate,
      totalMp,
      activeCount,
      totalCurrent,
    };
  }, [data, allCampaigns]);

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      {/* Hero Banner */}
      <section className="card-surface mb-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                lang === "en" ? "uppercase tracking-wider" : ""
              }`}
              style={{
                backgroundColor: "var(--info-soft)",
                color: "var(--info-text)",
              }}
            >
              <Globe size={13} />
              <span>
                {lang === "th"
                  ? `ฟุตบอลยุโรป · ${coverageStartLabel}–${latestShortLabel}`
                  : `UEFA Tracker · ${coverageStartLabel}–${latestShortLabel}`}
              </span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
              {lang === "th"
                ? "สโมสรสเปนในเวทียุโรป"
                : "Spanish Clubs in Europe"}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-[var(--text-secondary)]">
              {lang === "th"
                ? `ติดตามผลงานตัวแทนลาลีกาใน UEFA Champions League, Europa League, Conference League และ Super Cup ตั้งแต่ฤดูกาล ${coverageStartLabel}`
                : `Track La Liga clubs across the UEFA Champions League, Europa League, Conference League & Super Cup since ${coverageStartLabel}.`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {copiedLink ? <Check size={14} className="text-[var(--success)]" /> : <Link2 size={14} />}
            <span>
              {copiedLink
                ? lang === "th"
                  ? "คัดลอกลิงก์แล้ว!"
                  : "Link copied!"
                : lang === "th"
                  ? "คัดลอกลิงก์"
                  : "Copy link"}
            </span>
          </button>
        </div>

        {/* 4 KPI Cards */}
        {!loading && data && (
          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={lang === "th" ? "แชมป์ฟุตบอลยุโรป" : "European Trophies"}
              title={lang === "th" ? "สโมสรสเปนครองความยิ่งใหญ่" : "Spanish UEFA Titles"}
              value={formatInt(heroKpis.totalTrophies)}
              subtitle={heroKpis.breakdown}
              accentColor="var(--warning)"
            />
            <KpiCard
              label={lang === "th" ? "สโมสรสเปนในยุโรป" : "Spanish Clubs in Europe"}
              title={lang === "th" ? `ตั้งแต่ ${coverageFrom}` : `Since ${coverageFrom}`}
              value={formatInt(heroKpis.uniqueClubs)}
              subtitle={
                lang === "th"
                  ? `รวม ${formatInt(allCampaigns.length)} แคมเปญยุโรป`
                  : `${formatInt(allCampaigns.length)} total campaigns tracked`
              }
              accentColor="var(--info)"
            />
            <KpiCard
              label={lang === "th" ? "อัตราชนะรวม" : "Combined Win Rate"}
              title={lang === "th" ? "ผลงานทุกถ้วยยุโรป" : "All UEFA Competitions"}
              value={formatPercent(heroKpis.combinedWinRate)}
              subtitle={
                lang === "th"
                  ? `จากทั้งหมด ${formatInt(heroKpis.totalMp)} นัด`
                  : `Across ${formatInt(heroKpis.totalMp)} European matches`
              }
              accentColor="var(--success)"
            />
            <KpiCard
              label={lang === "th" ? "ตัวแทนฤดูกาล 26/27" : "Active 26/27"}
              title={lang === "th" ? "ทีมที่ยังอยู่ในเส้นทาง" : "Clubs Still Alive"}
              value={`${formatInt(heroKpis.activeCount)}/${formatInt(heroKpis.totalCurrent)}`}
              subtitle={
                lang === "th"
                  ? `ฤดูกาล ${latestSeason}`
                  : `${latestSeason} UEFA season`
              }
              accentColor="var(--brand)"
            />
          </div>
        )}

        {/* Quick-Jump Pills */}
        <nav
          aria-label="Europe sections"
          className="mt-4 flex flex-wrap gap-1.5 border-t pt-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          {QUICK_JUMP_PILLS.map((pill) => (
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
        </nav>
      </section>

      {loading && (
        <div className="card-surface flex min-h-[240px] items-center justify-center p-10 text-sm text-[var(--text-muted)]">
          <RefreshCw size={18} className="mr-2 animate-spin text-[var(--brand)]" />
          <span>{lang === "th" ? "กำลังโหลดข้อมูลฟุตบอลยุโรป..." : "Loading European campaigns..."}</span>
        </div>
      )}

      {!loading && error && (
        <div className="card-surface p-8 text-center text-sm font-semibold text-[var(--danger)]">
          {error}
        </div>
      )}

      {!loading && !error && data && (
        <div className="space-y-6">
          <EuropeSpotlight
            lang={lang}
            allCampaigns={allCampaigns}
            seasons={seasons}
            latestSeason={latestSeason}
            fixtures={data.matches ?? []}
          />

          <EuropeMatrixAndTrophies
            lang={lang}
            allCampaigns={allCampaigns}
            trophiesAndFinals={data.trophiesAndFinals ?? []}
            seasons={seasons}
          />
        </div>
      )}
    </div>
  );
}
