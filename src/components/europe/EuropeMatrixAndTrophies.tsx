"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
} from "@/lib/format";
import type { EuropeClubCampaign, EuropeTrophyRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface EuropeMatrixAndTrophiesProps {
  lang: Lang;
  allCampaigns: EuropeClubCampaign[];
  trophiesAndFinals: EuropeTrophyRow[];
  seasons: string[];
}

type MatrixView = "matrix" | "yearByYear";
type TrophyFilter = "all" | "champions" | "allSpanish";
type LeaderboardTab = "all" | "UCL" | "UEL" | "UECL";

const SPANISH_CLUB_KEYWORDS = [
  "real madrid",
  "barcelona",
  "atlético",
  "atletico",
  "sevilla",
  "villarreal",
  "valencia",
  "real sociedad",
  "real betis",
  "athletic",
  "celta",
  "espanyol",
  "getafe",
  "granada",
  "osasuna",
  "girona",
  "rayo",
  "mallorca",
];

function shortSeason(s: string): string {
  const parts = s.split("-");
  if (parts.length === 2 && parts[0].length === 4 && parts[1].length === 4) {
    return `${parts[0].slice(2)}/${parts[1].slice(2)}`;
  }
  return s;
}

function classifyComp(comp: string): "UCL" | "UEL" | "UECL" | "SC" {
  const v = comp.toLowerCase();
  if (v.includes("super") || v === "sc") return "SC";
  if (v === "uecl" || v.includes("conference")) return "UECL";
  if (v === "uel" || v.includes("europa")) return "UEL";
  return "UCL";
}

function cellCodeStyle(code: string): React.CSSProperties {
  if (code === "UCL-W") {
    return { backgroundColor: "#f59e0b", color: "#18181b" };
  }
  if (code === "UEL-W") {
    return { backgroundColor: "#ea580c", color: "#ffffff" };
  }
  if (code === "UCL->UEL") {
    return { backgroundColor: "#7c3aed", color: "#ffffff" };
  }
  if (code === "UCL") {
    return { backgroundColor: "var(--info-soft)", color: "var(--info-text)" };
  }
  if (code === "UEL") {
    return { backgroundColor: "var(--warning-soft)", color: "var(--warning-text)" };
  }
  if (code === "UECL") {
    return { backgroundColor: "var(--success-soft)", color: "var(--success-text)" };
  }
  return { backgroundColor: "var(--bg-secondary)", color: "var(--text-disabled)" };
}

export function EuropeMatrixAndTrophies({
  lang,
  allCampaigns,
  trophiesAndFinals,
  seasons,
}: EuropeMatrixAndTrophiesProps) {
  const [matrixView, setMatrixView] = useState<MatrixView>("matrix");
  const [trophyFilter, setTrophyFilter] = useState<TrophyFilter>("all");
  const [leaderTab, setLeaderTab] = useState<LeaderboardTab>("all");

  // Build Historical Qualification Matrix dynamically from available seasons
  const matrixSeasons = useMemo(() => {
    const sorted = Array.from(new Set(seasons)).sort();
    return sorted;
  }, [seasons]);
  const matrixRangeLabel = useMemo(() => {
    const fmt = (s: string) => {
      const p = s.split("-");
      return p.length === 2 && p[0].length === 4 && p[1].length === 4
        ? `${p[0]}/${p[1].slice(2)}`
        : s;
    };
    if (matrixSeasons.length === 0) return "";
    return `${fmt(matrixSeasons[0])}–${fmt(matrixSeasons[matrixSeasons.length - 1])}`;
  }, [matrixSeasons]);

  const matrixClubRows = useMemo(() => {
    const byClub = new Map<
      string,
      {
        slug: string;
        name: string;
        nameTh?: string;
        logo?: string;
        bySeason: Map<string, EuropeClubCampaign[]>;
      }
    >();

    for (const c of allCampaigns) {
      if (classifyComp(c.competition) === "SC") continue;
      let entry = byClub.get(c.clubSlug);
      if (!entry) {
        entry = {
          slug: c.clubSlug,
          name: c.clubName,
          nameTh: c.clubNameTh,
          logo: c.clubLogo,
          bySeason: new Map(),
        };
        byClub.set(c.clubSlug, entry);
      }
      const arr = entry.bySeason.get(c.season) ?? [];
      arr.push(c);
      entry.bySeason.set(c.season, arr);
    }

    return Array.from(byClub.values())
      .map((entry) => {
        const cells: Record<string, string | null> = {};
        let appearances = 0;
        for (const s of matrixSeasons) {
          const list = entry.bySeason.get(s) ?? [];
          if (list.length === 0) {
            cells[s] = null;
            continue;
          }
          appearances += 1;
          const comps = list.map((x) => classifyComp(x.competition));
          const hasUcl = comps.includes("UCL");
          const hasUel = comps.includes("UEL");
          const hasUecl = comps.includes("UECL");
          const wonUcl = list.some(
            (x) => classifyComp(x.competition) === "UCL" && x.status === "winner"
          );
          const wonUel = list.some(
            (x) => classifyComp(x.competition) === "UEL" && x.status === "winner"
          );

          if (wonUcl) cells[s] = "UCL-W";
          else if (wonUel) cells[s] = "UEL-W";
          else if (hasUcl && hasUel) cells[s] = "UCL->UEL";
          else if (hasUcl) cells[s] = "UCL";
          else if (hasUel) cells[s] = "UEL";
          else if (hasUecl) cells[s] = "UECL";
          else cells[s] = "UCL";
        }
        return { ...entry, cells, appearances };
      })
      .sort((a, b) => b.appearances - a.appearances || a.name.localeCompare(b.name));
  }, [allCampaigns, matrixSeasons]);

  // Filtered Trophies & Finals
  const filteredTrophies = useMemo(() => {
    return trophiesAndFinals.filter((row) => {
      if (trophyFilter === "champions") return !row.isRunnerUp;
      if (trophyFilter === "allSpanish") {
        const opp = row.opponent.toLowerCase();
        return SPANISH_CLUB_KEYWORDS.some((kw) => opp.includes(kw));
      }
      return true;
    });
  }, [trophiesAndFinals, trophyFilter]);

  // All-Time Spanish European Leaderboard (12-column table)
  const leaderboardRows = useMemo(() => {
    const filtered = allCampaigns.filter((c) => {
      if (leaderTab === "all") return true;
      return classifyComp(c.competition) === leaderTab;
    });

    const trophyCounts = new Map<string, number>();
    for (const t of trophiesAndFinals) {
      if (t.isRunnerUp) continue;
      if (leaderTab !== "all" && classifyComp(t.competition) !== leaderTab) continue;
      trophyCounts.set(t.winnerSlug, (trophyCounts.get(t.winnerSlug) ?? 0) + 1);
    }

    const agg = new Map<
      string,
      {
        slug: string;
        name: string;
        nameTh?: string;
        logo?: string;
        seasonsSet: Set<string>;
        mp: number;
        w: number;
        d: number;
        l: number;
        gf: number;
        ga: number;
        trophies: number;
      }
    >();

    for (const c of filtered) {
      let row = agg.get(c.clubSlug);
      if (!row) {
        row = {
          slug: c.clubSlug,
          name: c.clubName,
          nameTh: c.clubNameTh,
          logo: c.clubLogo,
          seasonsSet: new Set(),
          mp: 0,
          w: 0,
          d: 0,
          l: 0,
          gf: 0,
          ga: 0,
          trophies: trophyCounts.get(c.clubSlug) ?? 0,
        };
        agg.set(c.clubSlug, row);
      }
      row.seasonsSet.add(c.season);
      row.mp += c.mp;
      row.w += c.w;
      row.d += c.d;
      row.l += c.l;
      row.gf += c.gf;
      row.ga += c.ga;
    }

    return Array.from(agg.values())
      .map((r) => {
        const pts = r.w * 3 + r.d;
        return {
          ...r,
          seasons: r.seasonsSet.size,
          gd: r.gf - r.ga,
          winPct: r.mp > 0 ? (r.w / r.mp) * 100 : 0,
          ppg: r.mp > 0 ? pts / r.mp : 0,
        };
      })
      .sort((a, b) => b.w - a.w || b.mp - a.mp || b.trophies - a.trophies);
  }, [allCampaigns, trophiesAndFinals, leaderTab]);

  return (
    <div className="space-y-6">
      {/* Historical Qualification Matrix */}
      <section id="all-seasons-matrix" className="scroll-mt-24 card-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {lang === "th"
                ? `เมทริกซ์ประวัติศาสตร์ทีมสเปนในบอลยุโรป${matrixRangeLabel ? ` (${matrixRangeLabel})` : ""}`
                : `Historical Qualification Matrix${matrixRangeLabel ? ` (${matrixRangeLabel})` : ""}`}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "ติดตามการผ่านเข้าไปเล่น UCL, UEL, UECL, ตกรอบลงยูโรปา และปีที่คว้าแชมป์"
                : "Color-coded qualification & trophy history across every La Liga campaign"}
            </p>
          </div>

          <div
            className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <button
              type="button"
              onClick={() => setMatrixView("matrix")}
              className="rounded-md px-3 py-1 cursor-pointer"
              style={
                matrixView === "matrix"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                  : { color: "var(--text-muted)" }
              }
            >
              {lang === "th" ? "เมทริกซ์" : "Matrix"}
            </button>
            <button
              type="button"
              onClick={() => setMatrixView("yearByYear")}
              className="rounded-md px-3 py-1 cursor-pointer"
              style={
                matrixView === "yearByYear"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                  : { color: "var(--text-muted)" }
              }
            >
              {lang === "th" ? "รายฤดูกาล" : "Year by Year"}
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="mb-4 flex flex-wrap gap-1.5 text-[10px] font-bold">
          {["UCL-W", "UEL-W", "UCL", "UCL->UEL", "UEL", "UECL"].map((code) => (
            <span
              key={code}
              className="rounded-md px-2 py-0.5"
              style={cellCodeStyle(code)}
            >
              {code}
            </span>
          ))}
        </div>

        {matrixView === "matrix" ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b text-[11px] text-[var(--text-muted)]">
                  <th className="sticky left-0 z-10 bg-[var(--surface)] px-2.5 py-2 text-left font-semibold">
                    {lang === "th" ? "สโมสร" : "Club"}
                  </th>
                  {matrixSeasons.map((s) => (
                    <th key={s} className="px-1.5 py-2 text-center font-semibold tabular-nums">
                      {shortSeason(s)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixClubRows.map((row) => (
                  <tr
                    key={row.slug}
                    className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="sticky left-0 z-10 bg-[var(--surface)] px-2.5 py-2 font-semibold text-[var(--text)] whitespace-nowrap">
                      <Link
                        href={`/${row.slug}/`}
                        className="inline-flex items-center gap-1.5 hover:text-[var(--brand-text)]"
                      >
                        {row.logo && (
                          <img src={row.logo} alt="" className="h-4 w-4 object-contain" />
                        )}
                        <span>{lang === "th" && row.nameTh ? row.nameTh : row.name}</span>
                      </Link>
                    </td>
                    {matrixSeasons.map((s) => {
                      const code = row.cells[s];
                      return (
                        <td key={s} className="p-1 text-center">
                          {code ? (
                            <span
                              className="inline-flex min-w-[44px] items-center justify-center rounded-md px-1.5 py-1 text-[10px] font-bold"
                              style={cellCodeStyle(code)}
                            >
                              {code}
                            </span>
                          ) : (
                            <span className="text-[var(--text-disabled)]">·</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {[...matrixSeasons].reverse().map((s) => {
              const rows = allCampaigns.filter(
                (c) => c.season === s && classifyComp(c.competition) !== "SC"
              );
              if (rows.length === 0) return null;
              return (
                <div
                  key={s}
                  className="rounded-xl border p-3.5"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-[var(--text)]">
                      {s}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {formatInt(rows.length)} {lang === "th" ? "ทีม" : "clubs"}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {rows.map((r) => {
                      const comp = classifyComp(r.competition);
                      const code =
                        r.status === "winner"
                          ? comp === "UCL"
                            ? "UCL-W"
                            : "UEL-W"
                          : comp;
                      return (
                        <div
                          key={`${r.clubSlug}-${r.competition}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate font-medium text-[var(--text)]">
                            {lang === "th" && r.clubNameTh ? r.clubNameTh : r.clubName}
                          </span>
                          <span
                            className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                            style={cellCodeStyle(code)}
                          >
                            {code}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Trophy Cabinet & Final Appearances */}
      <section id="finals-trophies" className="scroll-mt-24 card-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy size={18} className="text-[var(--warning-text)]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--text)]">
                {lang === "th"
                  ? "ตู้โชว์ถ้วยแชมป์และนัดชิงชนะเลิศยุโรป"
                  : "Trophy Cabinet & Final Appearances"}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {lang === "th"
                  ? "ประวัติศาสตร์ความยิ่งใหญ่ของสโมสรลาลีกาในนัดชิงฯ ฟุตบอลยุโรป"
                  : "Spanish club European trophies, finals, and all-Spanish showdowns"}
              </p>
            </div>
          </div>

          <div
            className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            {(
              [
                { id: "all", en: "All", th: "ทั้งหมด" },
                { id: "champions", en: "Champions Only", th: "เฉพาะแชมป์" },
                { id: "allSpanish", en: "All-Spanish Finals", th: "ชิงกันเองทีมสเปน" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTrophyFilter(f.id)}
                className="rounded-md px-2.5 py-1 cursor-pointer"
                style={
                  trophyFilter === f.id
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lang === "th" ? f.th : f.en}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredTrophies.map((row, idx) => (
            <div
              key={`${row.season}-${row.competition}-${row.winnerSlug}-${idx}`}
              className="flex flex-col justify-between gap-2 rounded-xl border p-3.5"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                borderLeft: `4px solid ${row.isRunnerUp ? "var(--info)" : "var(--warning)"}`,
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-[var(--brand-text)]">
                  {lang === "th" && row.competitionTh ? row.competitionTh : row.competition}
                </span>
                <span className="tabular-nums text-[var(--text-muted)]">{row.season}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {row.winnerLogo && (
                    <img
                      src={row.winnerLogo}
                      alt=""
                      className="h-6 w-6 shrink-0 object-contain"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-bold text-[var(--text)]">
                      {lang === "th" && row.winnerNameTh ? row.winnerNameTh : row.winnerName}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-secondary)]">
                      vs {row.opponent}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display text-base font-bold tabular-nums text-[var(--text)]">
                    {row.score}
                  </div>
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase"
                    style={
                      row.isRunnerUp
                        ? { backgroundColor: "var(--info-soft)", color: "var(--info-text)" }
                        : { backgroundColor: "var(--warning-soft)", color: "var(--warning-text)" }
                    }
                  >
                    {row.isRunnerUp
                      ? lang === "th"
                        ? "รองแชมป์"
                        : "Finalist"
                      : lang === "th"
                        ? "แชมป์"
                        : "Champion"}
                  </span>
                </div>
              </div>

              {row.venue && (
                <div className="text-[10px] text-[var(--text-muted)]">{row.venue}</div>
              )}
            </div>
          ))}
          {filteredTrophies.length === 0 && (
            <div className="col-span-full py-6 text-center text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "ไม่พบรายการนัดชิงชนะเลิศตามตัวกรองที่เลือก"
                : "No finals match the selected filter."}
            </div>
          )}
        </div>
      </section>

      {/* All-Time Spanish European Leaderboard (12-col table) */}
      <section id="all-time-leaderboard" className="scroll-mt-24 card-surface p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {lang === "th"
                ? "ทำเนียบผลงานรวมทีมสเปนในยุโรป"
                : "All-Time Spanish European Leaderboard"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "สถิติสะสม 12 ช่องของสโมสรลาลีกาในทุกถ้วยยุโรป"
                : "12-column cumulative European performance ledger across Spanish clubs"}
            </p>
          </div>

          <div
            className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            {(
              [
                { id: "all", en: "All Europe", th: "ยุโรปทั้งหมด" },
                { id: "UCL", en: "UCL", th: "UCL" },
                { id: "UEL", en: "UEL", th: "UEL" },
                { id: "UECL", en: "UECL", th: "UECL" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLeaderTab(tab.id)}
                className="rounded-md px-3 py-1 cursor-pointer"
                style={
                  leaderTab === tab.id
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lang === "th" ? tab.th : tab.en}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-[11px] text-[var(--text-muted)]">
                <th className="py-2 text-left">#</th>
                <th className="py-2 text-left">{lang === "th" ? "สโมสร" : "Club"}</th>
                <th className="py-2 text-right">{lang === "th" ? "ฤดูกาล" : "Seasons"}</th>
                <th className="py-2 text-right">MP</th>
                <th className="py-2 text-right">W</th>
                <th className="py-2 text-right">D</th>
                <th className="py-2 text-right">L</th>
                <th className="py-2 text-right">GF</th>
                <th className="py-2 text-right">GA</th>
                <th className="py-2 text-right">GD</th>
                <th className="py-2 text-right">{lang === "th" ? "ชนะ %" : "Win %"}</th>
                <th className="py-2 text-right">PPG</th>
              </tr>
            </thead>
            <tbody>
              {leaderboardRows.map((row, idx) => (
                <tr
                  key={row.slug}
                  className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                  style={{ borderColor: "var(--border-light)" }}
                >
                  <td className="py-2.5 font-bold tabular-nums text-[var(--text-muted)]">
                    {formatInt(idx + 1)}
                  </td>
                  <td className="py-2.5 font-semibold text-[var(--text)] whitespace-nowrap">
                    <Link
                      href={`/${row.slug}/`}
                      className="inline-flex items-center gap-2 hover:text-[var(--brand-text)]"
                    >
                      {row.logo && (
                        <img src={row.logo} alt="" className="h-4 w-4 object-contain" />
                      )}
                      <span>{lang === "th" && row.nameTh ? row.nameTh : row.name}</span>
                      {row.trophies > 0 && (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                          style={{
                            backgroundColor: "var(--warning-soft)",
                            color: "var(--warning-text)",
                          }}
                        >
                          🏆 {formatInt(row.trophies)}
                        </span>
                      )}
                    </Link>
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{formatInt(row.seasons)}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatInt(row.mp)}</td>
                  <td className="py-2.5 text-right tabular-nums font-semibold text-[var(--success-text)]">
                    {formatInt(row.w)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{formatInt(row.d)}</td>
                  <td className="py-2.5 text-right tabular-nums text-[var(--danger-text)]">
                    {formatInt(row.l)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{formatInt(row.gf)}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatInt(row.ga)}</td>
                  <td className="py-2.5 text-right tabular-nums font-semibold">
                    {formatSignedInt(row.gd)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums font-semibold">
                    {formatPercent(row.winPct)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums font-bold text-[var(--brand-text)]">
                    {formatDecimal(row.ppg)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
