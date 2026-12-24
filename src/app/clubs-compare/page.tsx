"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Plus, RefreshCw, Share2, Trash2, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { fetchClubsCompare, fetchClubDossier, fetchManifest } from "@/lib/data";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import { ClubCompareCharts } from "@/components/compare/ClubCompareCharts";
import { ClubWageEfficiency } from "@/components/compare/ClubWageEfficiency";
import type {
  ClubCompareEntry,
  ClubsCompareData,
  ClubDossierData,
  ManifestData,
} from "@/lib/types";

const MAX_CLUBS = 8;

const DEFAULT_LALIGA_PRESETS = [
  {
    id: "el-clasico",
    labelEn: "El Clásico",
    labelTh: "เอล กลาซิโก",
    slugs: ["barcelona", "real-madrid"],
  },
  {
    id: "top-4",
    labelEn: "Top 4 (26/27)",
    labelTh: "ท็อป 4 (26/27)",
    slugs: [] as string[],
  },
  {
    id: "big-3",
    labelEn: "Big 3",
    labelTh: "บิ๊ก 3 สเปน",
    slugs: ["barcelona", "real-madrid", "atletico-madrid"],
  },
  {
    id: "basque-derby",
    labelEn: "Basque Derby",
    labelTh: "ดาร์บี้แคว้นบาสก์",
    slugs: ["athletic-club", "real-sociedad"],
  },
  {
    id: "seville-derby",
    labelEn: "Seville Derby",
    labelTh: "เซบียา ดาร์บี้",
    slugs: ["sevilla", "real-betis"],
  },
];

export default function ClubsComparePage() {
  const lang = useAppStore((s) => s.lang);
  const storeSeason = useAppStore((s) => s.season);

  const [data, setData] = useState<ClubsCompareData | null>(null);
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [dossiers, setDossiers] = useState<Record<string, ClubDossierData | undefined>>({});
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([
    "barcelona",
    "real-madrid",
  ]);
  const [selectedSeason, setSelectedSeason] = useState<string>(storeSeason || "2026-2027");
  const [perMatch, setPerMatch] = useState<boolean>(false);
  const [addDropdown, setAddDropdown] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([fetchClubsCompare(), fetchManifest().catch(() => null)])
      .then(([cmp, man]) => {
        if (cancelled) return;
        setData(cmp);
        setManifest(man);
        if (cmp.season) setSelectedSeason(cmp.season);

        // Read URL query params if present
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const clubsParam = params.get("clubs");
          const modeParam = params.get("mode");
          if (modeParam === "per90" || modeParam === "perMatch") {
            setPerMatch(true);
          }
          if (clubsParam) {
            const validSlugs = new Set(cmp.clubs.map((c) => c.slug));
            const parsed = clubsParam
              .split(",")
              .map((s) => s.trim())
              .filter((s) => validSlugs.has(s))
              .slice(0, MAX_CLUBS);
            if (parsed.length > 0) {
              setSelectedSlugs(parsed);
              return;
            }
          }
        }

        // Ensure default slugs exist in dataset
        const validSet = new Set(cmp.clubs.map((c) => c.slug));
        const fallback = ["barcelona", "real-madrid"].filter((s) => validSet.has(s));
        if (fallback.length > 0) {
          setSelectedSlugs(fallback);
        } else {
          setSelectedSlugs(cmp.clubs.slice(0, 2).map((c) => c.slug));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load club comparison");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const clubs = useMemo(() => data?.clubs ?? [], [data]);

  // Lazily fetch real 13-season club dossiers for selected clubs so multi-season charts show exact per-season stats and Segunda gaps
  useEffect(() => {
    let cancelled = false;
    const missing = selectedSlugs.filter((slug) => !dossiers[slug]);
    if (missing.length === 0) return;

    Promise.all(
      missing.map((slug) =>
        fetchClubDossier(slug)
          .then((d) => [slug, d] as const)
          .catch(() => null)
      )
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, ClubDossierData> = {};
      for (const item of results) {
        if (item) updates[item[0]] = item[1];
      }
      if (Object.keys(updates).length > 0) {
        setDossiers((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedSlugs, dossiers]);

  const availableSeasons = useMemo(() => {
    if (manifest?.seasons?.length) return [...manifest.seasons].sort();
    const set = new Set<string>();
    if (data?.season) set.add(data.season);
    for (const c of clubs) {
      for (const h of c.seasonHistory ?? []) set.add(h.season);
    }
    return Array.from(set).sort();
  }, [manifest, data, clubs]);

  const presets = useMemo(() => {
    const valid = new Set(clubs.map((c) => c.slug));
    if (data?.presets?.length) {
      const fromData = data.presets
        .map((p) => ({
          ...p,
          slugs: p.slugs.filter((s) => valid.has(s)),
        }))
        .filter((p) => p.slugs.length >= 2);
      if (fromData.length > 0) return fromData;
    }
    const top4 = [...clubs]
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 4)
      .map((c) => c.slug);
    return DEFAULT_LALIGA_PRESETS.map((p) => ({
      ...p,
      slugs: p.id === "top-4" ? top4 : p.slugs.filter((s) => valid.has(s)),
    })).filter((p) => p.slugs.length >= 2);
  }, [data, clubs]);

  const selectedClubs: ClubCompareEntry[] = useMemo(() => {
    const bySlug = new Map(clubs.map((c) => [c.slug, c]));
    return selectedSlugs
      .map((s) => bySlug.get(s))
      .filter((c): c is ClubCompareEntry => Boolean(c));
  }, [clubs, selectedSlugs]);

  useEffect(() => {
    let cancelled = false;
    const missing = selectedClubs.filter((c) => !(c.slug in dossiers));
    if (missing.length === 0) return;
    for (const c of missing) {
      fetchClubDossier(c.slug)
        .then((d) => {
          if (!cancelled) {
            setDossiers((prev) => ({ ...prev, [c.slug]: d }));
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDossiers((prev) => ({ ...prev, [c.slug]: undefined }));
          }
        });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClubs]);

  const unselectedClubs = useMemo(() => {
    const set = new Set(selectedSlugs);
    return clubs
      .filter((c) => !set.has(c.slug))
      .sort((a, b) => a.rank - b.rank);
  }, [clubs, selectedSlugs]);

  const handleAddClub = (slug: string) => {
    if (!slug || selectedSlugs.includes(slug) || selectedSlugs.length >= MAX_CLUBS) return;
    setSelectedSlugs((prev) => [...prev, slug]);
    setAddDropdown("");
  };

  const handleRemoveClub = (slug: string) => {
    setSelectedSlugs((prev) => prev.filter((s) => s !== slug));
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("clubs", selectedSlugs.join(","));
    url.searchParams.set("season", selectedSeason);
    url.searchParams.set("mode", perMatch ? "perMatch" : "totals");
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  // Compute leader values for 15-col table green highlights
  const tableLeaders = useMemo(() => {
    if (selectedClubs.length < 2) return null;
    const vals = selectedClubs;
    return {
      rank: Math.min(...vals.map((c) => c.rank)),
      w: Math.max(...vals.map((c) => c.w)),
      gf: Math.max(...vals.map((c) => (perMatch ? c.gf / Math.max(c.mp, 1) : c.gf))),
      ga: Math.min(...vals.map((c) => (perMatch ? c.ga / Math.max(c.mp, 1) : c.ga))),
      gd: Math.max(...vals.map((c) => (perMatch ? c.gd / Math.max(c.mp, 1) : c.gd))),
      pts: Math.max(...vals.map((c) => c.pts)),
      ppg: Math.max(...vals.map((c) => c.ppg)),
      xg: Math.max(...vals.map((c) => c.xg ?? -999)),
      xga: Math.min(...vals.map((c) => c.xga ?? 999)),
      xgd: Math.max(...vals.map((c) => c.xgd ?? -999)),
      poss: Math.max(...vals.map((c) => c.possession ?? -999)),
    };
  }, [selectedClubs, perMatch]);

  const leaderCellClass =
    "font-bold rounded-md px-1.5 py-0.5 bg-[var(--success-soft)] text-[var(--success-text)]";

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      {/* Header & Controls Card */}
      <section className="card-surface mb-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
              {lang === "th" ? "เปรียบเทียบสโมสรลาลีกา" : "Compare La Liga Clubs"}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {lang === "th"
                ? "เปรียบเทียบได้สูงสุด 8 สโมสร ครอบคลุม 8 กราฟหลายฤดูกาล ตารางเทียบ 15 ช่อง และความคุ้มค่าค่าเหนื่อย"
                : "Compare up to 8 clubs side-by-side across 8 multi-season charts, 15-column league table, and wage efficiency."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Season Dropdown */}
            <select
              aria-label="Season"
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="h-9 rounded-lg border px-3 text-xs font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {[...availableSeasons].reverse().map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {/* Totals / Per Match Toggle */}
            <div
              className="inline-flex h-9 items-center rounded-lg border p-0.5 text-xs font-semibold"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => setPerMatch(false)}
                className="rounded-md px-3 py-1 cursor-pointer"
                style={
                  !perMatch
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {lang === "th" ? "รวมทั้งหมด" : "Totals"}
              </button>
              <button
                type="button"
                onClick={() => setPerMatch(true)}
                className="rounded-md px-3 py-1 cursor-pointer"
                style={
                  perMatch
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {lang === "th" ? "ต่อนัด" : "Per match"}
              </button>
            </div>

            {/* Share URL Button */}
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {copiedUrl ? <Check size={14} className="text-[var(--success)]" /> : <Share2 size={14} />}
              <span>
                {copiedUrl
                  ? lang === "th"
                    ? "คัดลอกลิงก์แล้ว!"
                    : "Copied!"
                  : lang === "th"
                    ? "แชร์ลิงก์"
                    : "Share"}
              </span>
            </button>
          </div>
        </div>

        {/* La Liga Presets */}
        <div
          className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            {lang === "th" ? "ชุดเทียบยอดนิยม:" : "Presets:"}
          </span>
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSelectedSlugs(preset.slugs)}
              className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {lang === "th" ? preset.labelTh : preset.labelEn}
            </button>
          ))}
        </div>

        {/* Multi-club selector (up to 8 clubs + Clear) */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {selectedClubs.map((club) => (
            <span
              key={club.slug}
              className="inline-flex items-center gap-1.5 rounded-full border py-1 pl-2.5 pr-2 text-xs font-semibold"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: club.color || "var(--border)",
                color: "var(--text)",
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: club.color || "var(--brand)" }}
              />
              {club.logo && (
                <img src={club.logo} alt="" className="h-4 w-4 object-contain" />
              )}
              <span>{lang === "th" && club.nameTh ? club.nameTh : club.name}</span>
              <button
                type="button"
                onClick={() => handleRemoveClub(club.slug)}
                aria-label={`Remove ${club.name}`}
                className="rounded-full p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] hover:text-[var(--danger)] cursor-pointer"
              >
                <X size={12} />
              </button>
            </span>
          ))}

          {selectedSlugs.length < MAX_CLUBS && unselectedClubs.length > 0 && (
            <div className="inline-flex items-center gap-1">
              <select
                aria-label="Add club to comparison"
                value={addDropdown}
                onChange={(e) => handleAddClub(e.target.value)}
                className="h-8 rounded-full border px-3 text-xs font-semibold outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                <option value="">
                  {lang === "th"
                    ? `+ เพิ่มสโมสร (${selectedSlugs.length}/${MAX_CLUBS})`
                    : `+ Add club (${selectedSlugs.length}/${MAX_CLUBS})`}
                </option>
                {unselectedClubs.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    #{formatInt(c.rank)} {lang === "th" && c.nameTh ? c.nameTh : c.name}
                  </option>
                ))}
              </select>
              <Plus size={14} className="hidden text-[var(--text-muted)]" />
            </div>
          )}

          {selectedSlugs.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedSlugs([])}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
            >
              <Trash2 size={12} />
              <span>{lang === "th" ? "ล้างทั้งหมด" : "Clear"}</span>
            </button>
          )}
        </div>
      </section>

      {loading && (
        <div className="space-y-6" aria-busy="true" aria-label={lang === "th" ? "กำลังโหลดข้อมูลเปรียบเทียบสโมสร" : "Loading club comparison"}>
          <div className="card-surface h-[140px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={`cc-sk-${i}`} className="card-surface h-[360px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
            ))}
          </div>
          <div className="card-surface h-[320px] animate-pulse" style={{ backgroundColor: "var(--surface)" }} />
        </div>
      )}

      {!loading && error && (
        <div className="card-surface p-8 text-center text-sm font-semibold text-[var(--danger)]">
          {error}
        </div>
      )}

      {!loading && !error && selectedClubs.length === 0 && (
        <div className="card-surface p-10 text-center text-sm text-[var(--text-muted)]">
          {lang === "th"
            ? "เลือกอย่างน้อย 1 สโมสรหรือกดชุดเปรียบเทียบด้านบนเพื่อเริ่มวิเคราะห์"
            : "Select at least one club or pick a La Liga preset above to compare."}
        </div>
      )}

      {!loading && !error && selectedClubs.length > 0 && (
        <div className="space-y-6">
          {/* H2H Summary Banner when exactly 2 clubs selected */}
          {selectedClubs.length === 2 && (() => {
            const [a, b] = selectedClubs;
            const ptsDiff = a.pts - b.pts;
            const ppgDiff = a.ppg - b.ppg;
            return (
              <section
                className="card-surface overflow-hidden p-5"
                style={{
                  background: `linear-gradient(120deg, color-mix(in srgb, ${a.color || "var(--brand)"} 10%, var(--surface)) 0%, var(--surface) 50%, color-mix(in srgb, ${b.color || "var(--info)"} 10%, var(--surface)) 100%)`,
                }}
              >
                <div className="mb-2 text-center text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
                  {lang === "th"
                    ? `เปรียบเทียบตัวต่อตัว (Head-to-Head · ${selectedSeason})`
                    : `Head-to-Head Snapshot · ${selectedSeason}`}
                </div>
                <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
                  {/* Club A */}
                  <div className="flex items-center gap-3 md:justify-end md:text-right">
                    <div>
                      <Link
                        href={`/${a.slug}/`}
                        className="font-display text-lg font-bold text-[var(--text)] hover:text-[var(--brand)]"
                      >
                        {lang === "th" && a.nameTh ? a.nameTh : a.name}
                      </Link>
                      <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                        #{formatInt(a.rank)} · {formatInt(a.pts)} pts · {formatDecimal(a.ppg)} PPG
                      </div>
                    </div>
                    {a.logo && (
                      <img src={a.logo} alt="" className="h-12 w-12 object-contain shrink-0" />
                    )}
                  </div>

                  {/* Center Delta Pill */}
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center">
                    <span
                      className="rounded-full px-3 py-1 text-xs font-bold tabular-nums"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text)",
                      }}
                    >
                      {lang === "th" ? "ส่วนต่างคะแนน" : "Pts Gap"}: {formatSignedInt(ptsDiff)} ({formatSignedDecimal(ppgDiff)} PPG)
                    </span>
                    <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>GF: {formatInt(a.gf)} vs {formatInt(b.gf)}</span>
                      <span>GA: {formatInt(a.ga)} vs {formatInt(b.ga)}</span>
                      <span>xGD: {formatSignedDecimal(a.xgd)} vs {formatSignedDecimal(b.xgd)}</span>
                    </div>
                  </div>

                  {/* Club B */}
                  <div className="flex items-center gap-3">
                    {b.logo && (
                      <img src={b.logo} alt="" className="h-12 w-12 object-contain shrink-0" />
                    )}
                    <div>
                      <Link
                        href={`/${b.slug}/`}
                        className="font-display text-lg font-bold text-[var(--text)] hover:text-[var(--brand)]"
                      >
                        {lang === "th" && b.nameTh ? b.nameTh : b.name}
                      </Link>
                      <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                        #{formatInt(b.rank)} · {formatInt(b.pts)} pts · {formatDecimal(b.ppg)} PPG
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* 8 Multi-Season Comparison Line Charts */}
          <ClubCompareCharts
            lang={lang}
            selectedClubs={selectedClubs}
            perMatch={perMatch}
            seasons={availableSeasons}
            dossiers={dossiers}
          />

          {/* 15-Column Comparison League Table */}
          <section className="card-surface p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--text)]">
                  {lang === "th"
                    ? "ตารางเปรียบเทียบสถิติ 15 ช่อง"
                    : "15-Column Comparison League Table"}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {lang === "th"
                    ? "ไฮไลต์สีเขียวแสดงทีมที่เป็นผู้นำในแต่ละตัวชี้วัด"
                    : "Green badges highlight the leading club in each statistical category"}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-[11px] text-[var(--text-muted)]">
                    <th className="py-2 text-left">#</th>
                    <th className="py-2 text-left">{lang === "th" ? "สโมสร" : "Club"}</th>
                    <th className="py-2 text-right">MP</th>
                    <th className="py-2 text-right">W</th>
                    <th className="py-2 text-right">D</th>
                    <th className="py-2 text-right">L</th>
                    <th className="py-2 text-right">{perMatch ? "GF/M" : "GF"}</th>
                    <th className="py-2 text-right">{perMatch ? "GA/M" : "GA"}</th>
                    <th className="py-2 text-right">{perMatch ? "GD/M" : "GD"}</th>
                    <th className="py-2 text-right">Pts</th>
                    <th className="py-2 text-right">PPG</th>
                    <th className="py-2 text-right">xG</th>
                    <th className="py-2 text-right">xGA</th>
                    <th className="py-2 text-right">xGD</th>
                    <th className="py-2 text-right">{lang === "th" ? "ครองบอล %" : "Poss %"}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedClubs.map((c) => {
                    const mp = Math.max(c.mp, 1);
                    const gfVal = perMatch ? c.gf / mp : c.gf;
                    const gaVal = perMatch ? c.ga / mp : c.ga;
                    const gdVal = perMatch ? c.gd / mp : c.gd;
                    return (
                      <tr
                        key={c.slug}
                        className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                        style={{ borderColor: "var(--border-light)" }}
                      >
                        <td className="py-2.5 tabular-nums">
                          <span className={tableLeaders?.rank === c.rank ? leaderCellClass : "font-bold text-[var(--text-muted)]"}>
                            {formatInt(c.rank)}
                          </span>
                        </td>
                        <td className="py-2.5 font-semibold text-[var(--text)] whitespace-nowrap">
                          <Link
                            href={`/${c.slug}/`}
                            className="inline-flex items-center gap-2 hover:text-[var(--brand)]"
                          >
                            {c.logo && (
                              <img src={c.logo} alt="" className="h-4 w-4 object-contain" />
                            )}
                            <span>{lang === "th" && c.nameTh ? c.nameTh : c.name}</span>
                          </Link>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">{formatInt(c.mp)}</td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders?.w === c.w ? leaderCellClass : ""}>
                            {formatInt(c.w)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">{formatInt(c.d)}</td>
                        <td className="py-2.5 text-right tabular-nums">{formatInt(c.l)}</td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && Math.abs(tableLeaders.gf - gfVal) < 0.001 ? leaderCellClass : ""}>
                            {perMatch ? formatDecimal(gfVal) : formatInt(c.gf)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && Math.abs(tableLeaders.ga - gaVal) < 0.001 ? leaderCellClass : ""}>
                            {perMatch ? formatDecimal(gaVal) : formatInt(c.ga)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && Math.abs(tableLeaders.gd - gdVal) < 0.001 ? leaderCellClass : ""}>
                            {perMatch ? formatSignedDecimal(gdVal) : formatSignedInt(c.gd)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums font-bold">
                          <span className={tableLeaders?.pts === c.pts ? leaderCellClass : ""}>
                            {formatInt(c.pts)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders?.ppg === c.ppg ? leaderCellClass : ""}>
                            {formatDecimal(c.ppg)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && c.xg != null && tableLeaders.xg === c.xg ? leaderCellClass : ""}>
                            {formatDecimal(c.xg)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && c.xga != null && tableLeaders.xga === c.xga ? leaderCellClass : ""}>
                            {formatDecimal(c.xga)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && c.xgd != null && tableLeaders.xgd === c.xgd ? leaderCellClass : ""}>
                            {formatSignedDecimal(c.xgd)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          <span className={tableLeaders && c.possession != null && tableLeaders.poss === c.possession ? leaderCellClass : ""}>
                            {formatPercent(c.possession)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Squad Structure & Wage Efficiency */}
          <ClubWageEfficiency lang={lang} selectedClubs={selectedClubs} />
        </div>
      )}
    </div>
  );
}
