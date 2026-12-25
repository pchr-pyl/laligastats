"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { fetchEurope, fetchManifest } from "@/lib/data";
import { formatInt, formatPercent } from "@/lib/format";
import { Notice } from "@/components/dx/bits";
import { Figures, Skeleton } from "@/components/dx/kit";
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
  const [retryTick, setRetryTick] = useState(0);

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
  }, [retryTick]);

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
    <div className="dx">
      <section className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <div className="dx-sechead">
            <p className="dx-hero-badge">
              <i aria-hidden data-live />
              {lang === "th"
                ? `ฟุตบอลยุโรป · ${coverageStartLabel}–${latestShortLabel}`
                : `UEFA TRACKER · ${coverageStartLabel}–${latestShortLabel}`}
            </p>
            <button type="button" className="dx-btn" onClick={handleCopyLink}>
              {copiedLink ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}
              <span aria-live="polite">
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
          <h1>
            {lang === "th" ? "สโมสรสเปนในเวทียุโรป" : "Spanish Clubs in Europe"}
          </h1>
          <p>
            {lang === "th"
              ? `ติดตามผลงานตัวแทนลาลีกาใน UEFA Champions League, Europa League, Conference League และ Super Cup ตั้งแต่ฤดูกาล ${coverageStartLabel}`
              : `Track La Liga clubs across the UEFA Champions League, Europa League, Conference League & Super Cup since ${coverageStartLabel}.`}
          </p>
        </div>
      </section>

      <nav className="dx-subnav" aria-label={lang === "th" ? "หัวข้อฟุตบอลยุโรป" : "Europe sections"}>
        <div>
          {QUICK_JUMP_PILLS.map((pill) => (
            <a key={pill.id} href={`#${pill.id}`}>
              {lang === "th" ? pill.th : pill.en}
            </a>
          ))}
        </div>
      </nav>

      {loading ? (
        <div className="dx-wrap py-6">
          <Skeleton
            h={560}
            label={lang === "th" ? "กำลังโหลดข้อมูลฟุตบอลยุโรป..." : "Loading European campaigns..."}
          />
        </div>
      ) : error || !data ? (
        <div className="dx-wrap py-6">
          <Notice
            title={lang === "th" ? "โหลดข้อมูลฟุตบอลยุโรปไม่สำเร็จ" : "Could not load European data"}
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
          <section>
            <h2>{lang === "th" ? "ภาพรวมผลงานยุโรป" : "European Summary"}</h2>
            <Figures
              items={[
                {
                  l: lang === "th" ? "แชมป์ฟุตบอลยุโรป" : "European Trophies",
                  v: formatInt(heroKpis.totalTrophies),
                  sub: heroKpis.breakdown,
                },
                {
                  l: lang === "th" ? "สโมสรสเปนในยุโรป" : "Spanish Clubs in Europe",
                  v: formatInt(heroKpis.uniqueClubs),
                  sub:
                    lang === "th"
                      ? `รวม ${formatInt(allCampaigns.length)} แคมเปญ (ตั้งแต่ ${coverageFrom})`
                      : `${formatInt(allCampaigns.length)} campaigns since ${coverageFrom}`,
                },
                {
                  l: lang === "th" ? "อัตราชนะรวม" : "Combined Win Rate",
                  v: formatPercent(heroKpis.combinedWinRate),
                  sub:
                    lang === "th"
                      ? `จากทั้งหมด ${formatInt(heroKpis.totalMp)} นัด`
                      : `Across ${formatInt(heroKpis.totalMp)} European matches`,
                },
                {
                  l: lang === "th" ? "ตัวแทนฤดูกาล 26/27" : "Active 26/27",
                  v: `${formatInt(heroKpis.activeCount)}/${formatInt(heroKpis.totalCurrent)}`,
                  sub:
                    lang === "th"
                      ? `ทีมที่ยังอยู่ในเส้นทาง · ${latestSeason}`
                      : `Clubs still alive · ${latestSeason}`,
                },
              ]}
            />
          </section>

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
