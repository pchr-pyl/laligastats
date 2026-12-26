"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Link2, Trash2, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { fetchClubsCompare, fetchClubDossier, fetchManifest } from "@/lib/data";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import { clubVars, matchHex } from "@/lib/dx/theme";
import { Crest, Notice, Tabs } from "@/components/dx/bits";
import { DataTable, Skeleton, type Col } from "@/components/dx/kit";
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
  const [retryTick, setRetryTick] = useState(0);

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

        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const clubsParam = params.get("clubs");
          const seasonParam = params.get("season");
          const modeParam = params.get("mode");
          if (seasonParam && (!man?.seasons?.length || man.seasons.includes(seasonParam))) {
            setSelectedSeason(seasonParam);
          }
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
  }, [retryTick]);

  const clubs = useMemo(() => data?.clubs ?? [], [data]);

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

  const isLatestSeason = !data?.season || selectedSeason === data.season;

  /** The compared clubs with the selected season's league figures (null = not in La Liga that season). */
  const seasonEntries = useMemo(() => {
    return selectedClubs.map((club): { club: ClubCompareEntry; entry: ClubCompareEntry | null; ready: boolean } => {
      if (isLatestSeason) return { club, entry: club, ready: true };
      if (!(club.slug in dossiers)) return { club, entry: null, ready: false };
      const row = dossiers[club.slug]?.seasons.find(
        (r) => r.season === selectedSeason && r.compGroup === "laliga"
      );
      if (!row || row.rank == null) return { club, entry: null, ready: true };
      return {
        club,
        ready: true,
        entry: {
          ...club,
          rank: row.rank,
          mp: row.mp,
          w: row.w,
          d: row.d,
          l: row.l,
          gf: row.gf,
          ga: row.ga,
          gd: row.gd,
          pts: row.pts,
          ppg: row.ppg,
          xg: row.xg ?? null,
          xga: row.xga ?? null,
          xgd: row.xgd ?? null,
          possession: row.possession ?? null,
          shotsPer90: row.shotsPer90 ?? null,
          cleanSheetPct: row.cleanSheetPct ?? null,
          homePpg: null,
          awayPpg: null,
          annualWageBillEur: null,
          eurPerPoint: null,
        },
      };
    });
  }, [dossiers, isLatestSeason, selectedClubs, selectedSeason]);
  const seasonClubs = seasonEntries.flatMap((x) => (x.entry ? [x.entry] : []));
  const seasonLoading = seasonEntries.some((x) => !x.ready);
  const absentClubs = seasonEntries.filter((x) => x.ready && !x.entry).map((x) => x.club);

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

  const tableCols = useMemo<Col<ClubCompareEntry>[]>(() => [
    {
      k: "rank",
      h: "#",
      full: lang === "th" ? "อันดับ" : "Position",
      v: (c) => c.rank,
      f: (c) => formatInt(c.rank),
      low: true,
      best: true,
    },
    {
      k: "mp",
      h: "MP",
      full: lang === "th" ? "นัดที่แข่ง" : "Matches played",
      v: (c) => c.mp,
      f: (c) => formatInt(c.mp),
    },
    {
      k: "w",
      h: "W",
      full: lang === "th" ? "ชนะ" : "Wins",
      v: (c) => c.w,
      f: (c) => formatInt(c.w),
      best: true,
    },
    {
      k: "d",
      h: "D",
      full: lang === "th" ? "เสมอ" : "Draws",
      v: (c) => c.d,
      f: (c) => formatInt(c.d),
    },
    {
      k: "l",
      h: "L",
      full: lang === "th" ? "แพ้" : "Losses",
      v: (c) => c.l,
      f: (c) => formatInt(c.l),
      low: true,
    },
    {
      k: "gf",
      h: perMatch ? "GF/M" : "GF",
      full: perMatch
        ? lang === "th" ? "ประตูได้ต่อนัด" : "Goals for per match"
        : lang === "th" ? "ประตูได้" : "Goals for",
      v: (c) => (perMatch ? c.gf / Math.max(c.mp, 1) : c.gf),
      f: (c) => (perMatch ? formatDecimal(c.gf / Math.max(c.mp, 1)) : formatInt(c.gf)),
      best: true,
    },
    {
      k: "ga",
      h: perMatch ? "GA/M" : "GA",
      full: perMatch
        ? lang === "th" ? "ประตูเสียต่อนัด" : "Goals against per match"
        : lang === "th" ? "ประตูเสีย" : "Goals against",
      v: (c) => (perMatch ? c.ga / Math.max(c.mp, 1) : c.ga),
      f: (c) => (perMatch ? formatDecimal(c.ga / Math.max(c.mp, 1)) : formatInt(c.ga)),
      low: true,
      best: true,
    },
    {
      k: "gd",
      h: perMatch ? "GD/M" : "GD",
      full: perMatch
        ? lang === "th" ? "ผลต่างประตูต่อนัด" : "Goal difference per match"
        : lang === "th" ? "ผลต่างประตู" : "Goal difference",
      v: (c) => (perMatch ? c.gd / Math.max(c.mp, 1) : c.gd),
      f: (c) =>
        perMatch ? formatSignedDecimal(c.gd / Math.max(c.mp, 1)) : formatSignedInt(c.gd),
      best: true,
    },
    {
      k: "pts",
      h: "Pts",
      full: lang === "th" ? "คะแนน" : "Points",
      v: (c) => c.pts,
      f: (c) => formatInt(c.pts),
      best: true,
    },
    {
      k: "ppg",
      h: "PPG",
      full: lang === "th" ? "คะแนนต่อนัด" : "Points per game",
      v: (c) => c.ppg,
      f: (c) => formatDecimal(c.ppg),
      best: true,
    },
    {
      k: "xg",
      h: "xG",
      full: "Expected Goals",
      v: (c) => c.xg ?? null,
      f: (c) => formatDecimal(c.xg),
      best: true,
    },
    {
      k: "xga",
      h: "xGA",
      full: "Expected Goals Against",
      v: (c) => c.xga ?? null,
      f: (c) => formatDecimal(c.xga),
      low: true,
      best: true,
    },
    {
      k: "xgd",
      h: "xGD",
      full: "Expected Goal Difference",
      v: (c) => c.xgd ?? null,
      f: (c) => formatSignedDecimal(c.xgd),
      best: true,
    },
    {
      k: "poss",
      h: lang === "th" ? "ครองบอล %" : "Poss %",
      full: lang === "th" ? "เปอร์เซ็นต์ครองบอล" : "Possession %",
      v: (c) => c.possession ?? null,
      f: (c) => formatPercent(c.possession),
      best: true,
    },
  ], [lang, perMatch]);

  const activePresetId = useMemo(() => {
    const key = selectedSlugs.join(",");
    return presets.find((p) => p.slugs.join(",") === key)?.id ?? null;
  }, [presets, selectedSlugs]);

  return (
    <div className="dx">
      <section className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <div className="dx-sechead">
            <p className="dx-hero-badge">
              <i aria-hidden data-live />
              {lang === "th"
                ? `เปรียบเทียบสโมสร · สูงสุด ${MAX_CLUBS} ทีม`
                : `CLUB COMPARISON · UP TO ${MAX_CLUBS} CLUBS`}
            </p>
            <button type="button" className="dx-btn" onClick={handleShare}>
              {copiedUrl ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}
              <span aria-live="polite">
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
          <h1>
            {lang === "th" ? "เปรียบเทียบสโมสรลาลีกา" : "Compare La Liga Clubs"}
          </h1>
          <p>
            {lang === "th"
              ? "เปรียบเทียบได้สูงสุด 8 สโมสร ครอบคลุม 8 กราฟหลายฤดูกาล ตารางเทียบ 15 ช่อง และความคุ้มค่าค่าเหนื่อย"
              : "Compare up to 8 clubs side-by-side across 8 multi-season charts, 15-column league table, and wage efficiency."}
          </p>

          <div className="dx-ctrls">
            <label className="dx-field-l">
              <span>{lang === "th" ? "ฤดูกาล" : "Season"}</span>
              <select
                aria-label="Season"
                value={selectedSeason}
                onChange={(e) => setSelectedSeason(e.target.value)}
                className="dx-select"
              >
                {[...availableSeasons].reverse().map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <Tabs
              label={lang === "th" ? "โหมดตัวเลข" : "Metric mode"}
              value={perMatch ? "perMatch" : "totals"}
              onChange={(v) => setPerMatch(v === "perMatch")}
              options={[
                { v: "totals", label: lang === "th" ? "รวมทั้งหมด" : "Totals" },
                { v: "perMatch", label: lang === "th" ? "ต่อนัด" : "Per match" },
              ]}
            />
          </div>
        </div>
      </section>

      {/* Presets & Selected Clubs Bar */}
      <section className="dx-compbar">
        <div className="dx-wrap dx-compare-tray">
          <div className="dx-presets">
            <span className="dx-presets-lbl">
              {lang === "th" ? "ชุดเทียบยอดนิยม" : "Presets"}
            </span>
            <div className="dx-pills" role="group" aria-label={lang === "th" ? "ชุดเทียบยอดนิยม" : "La Liga presets"}>
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={activePresetId === preset.id}
                  onClick={() => setSelectedSlugs(preset.slugs)}
                >
                  {lang === "th" ? preset.labelTh : preset.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="dx-presets">
            {selectedClubs.map((club) => (
              <span
                key={club.slug}
                className="dx-chip"
                style={clubVars(club.color)}
              >
                <i aria-hidden />
                <Crest slug={club.slug} src={club.logo} size={20} />
                <span>{lang === "th" && club.nameTh ? club.nameTh : club.name}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveClub(club.slug)}
                  aria-label={`Remove ${club.name}`}
                  className="dx-chip-x"
                >
                  <X size={13} aria-hidden />
                </button>
              </span>
            ))}

            {selectedSlugs.length < MAX_CLUBS && unselectedClubs.length > 0 && (
              <select
                aria-label="Add club to comparison"
                value={addDropdown}
                onChange={(e) => handleAddClub(e.target.value)}
                className="dx-select dx-select-sm"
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
            )}

            {selectedSlugs.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedSlugs([])}
                className="dx-btn dx-btn-sm"
              >
                <Trash2 size={13} aria-hidden />
                <span>{lang === "th" ? "ล้างทั้งหมด" : "Clear"}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="dx-wrap py-6">
          <Skeleton
            h={540}
            label={lang === "th" ? "กำลังโหลดข้อมูลเปรียบเทียบสโมสร..." : "Loading club comparison..."}
          />
        </div>
      ) : error ? (
        <div className="dx-wrap py-6">
          <Notice
            title={lang === "th" ? "โหลดข้อมูลเปรียบเทียบสโมสรไม่สำเร็จ" : "Could not load club comparison"}
            body={error}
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
      ) : selectedClubs.length === 0 ? (
        <div className="dx-wrap py-8">
          <Notice
            title={lang === "th" ? "ยังไม่ได้เลือกสโมสร" : "No clubs selected"}
            body={
              lang === "th"
                ? "เลือกอย่างน้อย 1 สโมสรหรือกดชุดเปรียบเทียบด้านบนเพื่อเริ่มวิเคราะห์"
                : "Select at least one club or pick a La Liga preset above to compare."
            }
          />
        </div>
      ) : (
        <div className="dx-wrap dx-stack">
          {/* H2H Split Banner when exactly 2 clubs selected */}
          {selectedClubs.length === 2 && seasonClubs.length === 2 && (() => {
            const [a, b] = seasonClubs;
            const { home: hexA, away: hexB } = matchHex(a, b);
            const ptsDiff = a.pts - b.pts;
            const ppgDiff = a.ppg - b.ppg;
            return (
              <section className="dx-h2h-split" aria-label={lang === "th" ? "เปรียบเทียบตัวต่อตัว" : "Head-to-Head Snapshot"}>
                <div className="dx-h2h-half" style={clubVars(hexA)}>
                  <Crest slug={a.slug} src={a.logo} size={56} />
                  <div className="dx-h2h-txt">
                    <Link prefetch={false} href={`/${a.slug}/`} className="dx-h2h-name">
                      {lang === "th" && a.nameTh ? a.nameTh : a.name}
                    </Link>
                    <p className="dx-h2h-sub">
                      #{formatInt(a.rank)} · {formatInt(a.pts)} pts · {formatDecimal(a.ppg)} PPG
                    </p>
                  </div>
                </div>

                <div className="dx-h2h-mid">
                  <span className="dx-h2h-eyebrow">
                    {lang === "th"
                      ? `ตัวต่อตัว · ${selectedSeason}`
                      : `Head-to-Head · ${selectedSeason}`}
                  </span>
                  <strong className="dx-h2h-gap">
                    {formatSignedInt(ptsDiff)} pts
                  </strong>
                  <span className="dx-h2h-delta">
                    {formatSignedDecimal(ppgDiff)} PPG
                  </span>
                  <div className="dx-h2h-mini">
                    <span>GF {formatInt(a.gf)}–{formatInt(b.gf)}</span>
                    <span>GA {formatInt(a.ga)}–{formatInt(b.ga)}</span>
                    <span>xGD {formatSignedDecimal(a.xgd)} / {formatSignedDecimal(b.xgd)}</span>
                  </div>
                </div>

                <div className="dx-h2h-half dx-h2h-half-r" style={clubVars(hexB)}>
                  <div className="dx-h2h-txt">
                    <Link prefetch={false} href={`/${b.slug}/`} className="dx-h2h-name">
                      {lang === "th" && b.nameTh ? b.nameTh : b.name}
                    </Link>
                    <p className="dx-h2h-sub">
                      #{formatInt(b.rank)} · {formatInt(b.pts)} pts · {formatDecimal(b.ppg)} PPG
                    </p>
                  </div>
                  <Crest slug={b.slug} src={b.logo} size={56} />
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
          <section>
            <div className="dx-sechead">
              <h2>
                {lang === "th"
                  ? "ตารางเปรียบเทียบสถิติ 15 ช่อง"
                  : "15-Column Comparison League Table"}
                {` · ${selectedSeason}`}
              </h2>
            </div>
            <p className="dx-lede">
              {lang === "th"
                ? "ขีดเส้นใต้สีเขียวแสดงสโมสรที่เป็นผู้นำในแต่ละตัวชี้วัด · คลิกหัวตารางเพื่อเรียงลำดับ"
                : "Green underlines highlight the leading club in each statistical category. Click any column header to sort."}
            </p>
            {absentClubs.length > 0 && (
              <p className="dx-lede">
                {lang === "th"
                  ? `ไม่ได้เล่นในลาลีกาฤดูกาล ${selectedSeason}: `
                  : `Not in La Liga in ${selectedSeason}: `}
                {absentClubs.map((c) => (lang === "th" && c.nameTh ? c.nameTh : c.name)).join(", ")}
              </p>
            )}
            {seasonLoading ? (
              <Skeleton h={160} label={lang === "th" ? "กำลังโหลดข้อมูลฤดูกาล..." : "Loading season figures..."} />
            ) : (
            <DataTable
              rows={seasonClubs}
              cols={tableCols}
              id={(c) => c.slug}
              head={lang === "th" ? "สโมสร" : "Club"}
              name={(c) => (
                <Link
                  prefetch={false}
                  href={`/${c.slug}/`}
                  className="dx-clublabel"
                >
                  <Crest slug={c.slug} src={c.logo} size={22} />
                  <span>{lang === "th" && c.nameTh ? c.nameTh : c.name}</span>
                </Link>
              )}
            />
            )}
          </section>

          {/* Squad Structure & Wage Efficiency */}
          <ClubWageEfficiency
            lang={lang}
            selectedClubs={selectedClubs}
            dossiers={dossiers}
          />
        </div>
      )}
    </div>
  );
}
