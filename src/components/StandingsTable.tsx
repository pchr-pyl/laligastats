"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { t } from "@/lib/i18n";
import {
  formatDecimal,
  formatInt,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import type {
  ClubInfo,
  LeagueMatchweekData,
  ResultCode,
  StandingsRow,
} from "@/lib/types";

export interface StandingsTableProps {
  data: LeagueMatchweekData;
  selectedMw: number;
  onSelectMw: (mw: number) => void;
  clubsMap?: Record<string, ClubInfo>;
}

type TableFilter = "all" | "home" | "away" | "last5" | "xg";

function FormChip({ result }: { result: ResultCode }) {
  const styles: Record<ResultCode, { bg: string; color: string }> = {
    W: { bg: "var(--success-soft)", color: "var(--success-text)" },
    D: { bg: "var(--warning-soft)", color: "var(--warning-text)" },
    L: { bg: "var(--danger-soft)", color: "var(--danger-text)" },
  };
  const s = styles[result] || { bg: "var(--bg-secondary)", color: "var(--text-secondary)" };

  return (
    <span
      className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold"
      style={{ backgroundColor: s.bg, color: s.color }}
    >
      {result}
    </span>
  );
}

function getZoneBorderColor(rank: number, zone?: StandingsRow["zone"]): string {
  if (zone === "ucl" || (!zone && rank <= 4)) return "var(--zone-ucl)";
  if (zone === "uel" || (!zone && (rank === 5 || rank === 6))) return "var(--zone-uel)";
  if (zone === "uecl" || (!zone && rank === 7)) return "var(--zone-uecl)";
  if (zone === "relegation" || (!zone && rank >= 18)) return "var(--zone-rel)";
  return "transparent";
}

export function StandingsTable({
  data,
  selectedMw,
  onSelectMw,
  clubsMap = {},
}: StandingsTableProps) {
  const router = useRouter();
  const lang = useAppStore((s) => s.lang);
  const [filter, setFilter] = useState<TableFilter>("all");
  const [query, setQuery] = useState("");

  const maxMw = Math.max(1, data.latestMatchweek || 1);
  const clampedMw = Math.min(maxMw, Math.max(1, selectedMw));
  const snapshot = data.matchweeks?.[String(clampedMw)];
  const baseRows: StandingsRow[] = snapshot?.standings || data.standings || [];

  // Map each club slug -> Next opponent in selectedMw + 1 (or first scheduled match > selectedMw)
  const nextFixtureByClub = useMemo(() => {
    const map: Record<
      string,
      { opponentSlug: string; opponentShort: string; opponentLogo?: string; venue: "H" | "A" }
    > = {};

    const nextMwMatches =
      data.matchweeks?.[String(selectedMw + 1)]?.matches ||
      (data.fixtures || []).filter((f) => f.matchweek === selectedMw + 1);

    for (const m of nextMwMatches) {
      const homeClub = clubsMap[m.homeSlug];
      const awayClub = clubsMap[m.awaySlug];
      map[m.homeSlug] = {
        opponentSlug: m.awaySlug,
        opponentShort: m.awayShort || awayClub?.shortName || m.awayName.slice(0, 3).toUpperCase(),
        opponentLogo: m.awayLogo || awayClub?.logo,
        venue: "H",
      };
      map[m.awaySlug] = {
        opponentSlug: m.homeSlug,
        opponentShort: m.homeShort || homeClub?.shortName || m.homeName.slice(0, 3).toUpperCase(),
        opponentLogo: m.homeLogo || homeClub?.logo,
        venue: "A",
      };
    }
    return map;
  }, [data, selectedMw, clubsMap]);

  const displayedRows = useMemo(() => {
    const normalizedQ = query.trim().toLowerCase();

    const mapped = baseRows.map((row) => {
      const clubMeta = clubsMap[row.slug];
      const displayName =
        lang === "th"
          ? row.nameTh || clubMeta?.nameTh || row.club
          : row.club || clubMeta?.name || row.slug;
      const logo = row.logo || clubMeta?.logo;

      if (filter === "home" && row.home) {
        return {
          ...row,
          displayName,
          logo,
          mp: row.home.mp,
          w: row.home.w,
          d: row.home.d,
          l: row.home.l,
          gf: row.home.gf,
          ga: row.home.ga,
          gd: row.home.gd,
          pts: row.home.pts,
          ppg: row.home.ppg,
        };
      }
      if (filter === "away" && row.away) {
        return {
          ...row,
          displayName,
          logo,
          mp: row.away.mp,
          w: row.away.w,
          d: row.away.d,
          l: row.away.l,
          gf: row.away.gf,
          ga: row.away.ga,
          gd: row.away.gd,
          pts: row.away.pts,
          ppg: row.away.ppg,
        };
      }
      if (filter === "last5" && row.last5) {
        return {
          ...row,
          displayName,
          logo,
          mp: row.last5.mp,
          w: row.last5.w,
          d: row.last5.d,
          l: row.last5.l,
          gf: row.last5.gf,
          ga: row.last5.ga,
          gd: row.last5.gd,
          pts: row.last5.pts,
          ppg: row.last5.ppg,
          form: row.last5.form,
        };
      }
      return { ...row, displayName, logo };
    });

    const sorted =
      filter === "all"
        ? mapped
        : filter === "xg"
          ? [...mapped].sort((a, b) => {
              const ax = a.xpts ?? a.xgd ?? -999;
              const bx = b.xpts ?? b.xgd ?? -999;
              return bx - ax || b.pts - a.pts;
            })
          : [...mapped].sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf);

    const ranked = sorted.map((r, idx) => ({
      ...r,
      viewRank: filter === "all" ? r.rank : idx + 1,
    }));

    if (!normalizedQ) return ranked;
    return ranked.filter((r) => {
      const clubMeta = clubsMap[r.slug];
      return (
        r.displayName.toLowerCase().includes(normalizedQ) ||
        r.club.toLowerCase().includes(normalizedQ) ||
        (clubMeta?.nameTh || "").toLowerCase().includes(normalizedQ) ||
        (clubMeta?.shortName || "").toLowerCase().includes(normalizedQ)
      );
    });
  }, [baseRows, clubsMap, filter, lang, query]);

  const filterTabs: Array<{ id: TableFilter; labelEn: string; labelTh: string }> = [
    { id: "all", labelEn: "All", labelTh: "ทั้งหมด" },
    { id: "home", labelEn: "Home", labelTh: "เหย้า" },
    { id: "away", labelEn: "Away", labelTh: "เยือน" },
    { id: "last5", labelEn: "Last 5 matches", labelTh: "5 นัดล่าสุด" },
    { id: "xg", labelEn: "xG", labelTh: "xG" },
  ];

  return (
    <section className="card-surface overflow-hidden">
      {/* Header + Filter Controls */}
      <div className="border-b p-4 sm:p-5" style={{ borderColor: "var(--border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {t(lang, "home.standingsTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "คลิกที่สโมสรเพื่อเปิดหน้าวิเคราะห์เจาะลึก · ใช้แถบเลื่อนเพื่อย้อนดูตารางรายสัปดาห์"
                : "Click any club to open its full dossier · Scrub the matchweek bar to time-travel."}
            </p>
          </div>

          {/* Search Club Input */}
          <div className="relative w-full sm:w-56">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={lang === "th" ? "ค้นหาสโมสรในตารางคะแนน" : "Filter clubs in standings"}
              placeholder={lang === "th" ? "ค้นหาสโมสร..." : "Filter club..."}
              className="h-9 w-full rounded-full border pl-8 pr-3 text-xs transition-colors focus:border-[var(--brand)]"
              style={{
                backgroundColor: "var(--bg)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            />
          </div>
        </div>

        {/* Filter Tabs + Time-Travel Matchweek Slider */}
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label={lang === "th" ? "ตัวกรองตารางคะแนน" : "Standings view filter"}
            className="inline-flex flex-wrap items-center gap-1 rounded-2xl sm:rounded-full border p-1"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  {lang === "th" ? tab.labelTh : tab.labelEn}
                </button>
              );
            })}
          </div>

          {/* Matchweek Time-Travel Bar */}
          <div
            className="flex items-center gap-2 rounded-full border px-3 py-1"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
            }}
          >
            <span
              className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand-text)",
              }}
            >
              {lang === "th" ? `สัปดาห์ที่ ${selectedMw}` : `Matchweek ${selectedMw}`}
            </span>

            <button
              type="button"
              disabled={selectedMw <= 1}
              onClick={() => onSelectMw(Math.max(1, selectedMw - 1))}
              aria-label={lang === "th" ? "สัปดาห์ก่อนหน้า" : "Previous matchweek"}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--brand-text)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            >
              <ChevronLeft size={15} />
            </button>

            <div className="flex h-11 items-center">
              <input
                type="range"
                min={1}
                max={maxMw}
                value={selectedMw}
                onChange={(e) => onSelectMw(Number(e.target.value))}
                aria-label={t(lang, "home.timeTravel")}
                aria-valuetext={lang === "th" ? `สัปดาห์ที่ ${selectedMw} จาก ${maxMw}` : `Matchweek ${selectedMw} of ${maxMw}`}
                className="w-28 cursor-pointer sm:w-40"
              />
            </div>

            <button
              type="button"
              disabled={selectedMw >= maxMw}
              onClick={() => onSelectMw(Math.min(maxMw, selectedMw + 1))}
              aria-label={lang === "th" ? "สัปดาห์ถัดไป" : "Next matchweek"}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[var(--text-secondary)] hover:border-[var(--brand)] hover:text-[var(--brand-text)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
            >
              <ChevronRight size={15} />
            </button>

            {selectedMw < maxMw && (
              <button
                type="button"
                onClick={() => onSelectMw(maxMw)}
                className="px-1 text-xs font-semibold text-[var(--brand-text)] hover:underline cursor-pointer"
              >
                {lang === "th" ? "ล่าสุด" : "Latest"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Body */}
      <div className="overflow-x-auto">
        {filter === "xg" ? (
          <table className="w-full min-w-[720px] border-collapse text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <th className="w-11 px-3 py-2.5 text-center">#</th>
                <th className="px-3 py-2.5 text-left">{t(lang, "table.club")}</th>
                <th className="px-2.5 py-2.5 text-right">PL</th>
                <th className="px-2.5 py-2.5 text-right">xG</th>
                <th className="px-2.5 py-2.5 text-right">xGA</th>
                <th className="px-2.5 py-2.5 text-right">xGD</th>
                <th className="px-2.5 py-2.5 text-right">xPTS</th>
                <th className="px-2.5 py-2.5 text-right">{t(lang, "table.pts")}</th>
                <th className="px-3 py-2.5 text-right">PTS−xPTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-light)] tabular-nums">
              {displayedRows.map((row) => {
                const ptsDelta =
                  typeof row.xpts === "number" && Number.isFinite(row.xpts)
                    ? row.pts - row.xpts
                    : row.xgDiff ?? null;
                const xgd =
                  typeof row.xgd === "number"
                    ? row.xgd
                    : typeof row.xg === "number" && typeof row.xga === "number"
                      ? row.xg - row.xga
                      : null;

                return (
                  <tr
                    key={row.slug}
                    onClick={() => router.push(`/${row.slug}/`)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]/70"
                    style={{
                      borderLeft: `3px solid ${getZoneBorderColor(row.viewRank, row.zone)}`,
                    }}
                  >
                    <td className="px-3 py-2.5 text-center font-semibold text-[var(--text-secondary)]">
                      {formatInt(row.viewRank)}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/${row.slug}/`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-2.5 font-semibold text-[var(--text)] hover:text-[var(--brand-text)]"
                      >
                        {row.logo && (
                          <img
                            src={row.logo}
                            alt=""
                            width={22}
                            height={22}
                            className="h-[22px] w-[22px] shrink-0 object-contain"
                          />
                        )}
                        <span>{row.displayName}</span>
                      </Link>
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatInt(row.mp)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-medium">
                      {formatDecimal(row.xg)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatDecimal(row.xga)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-medium">
                      {formatSignedDecimal(xgd)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-[var(--text)]">
                      {formatDecimal(row.xpts)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-[var(--text)]">
                      {formatInt(row.pts)}
                    </td>
                    <td
                      className="px-3 py-2.5 text-right font-bold"
                      style={{
                        color:
                          ptsDelta === null
                            ? "var(--text-muted)"
                            : ptsDelta > 0.05
                              ? "var(--success-text)"
                              : ptsDelta < -0.05
                                ? "var(--danger-text)"
                                : "var(--text-secondary)",
                      }}
                    >
                      {formatSignedDecimal(ptsDelta)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-[780px] border-collapse text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <th className="w-12 px-3 py-2.5 text-center">#</th>
                <th className="px-3 py-2.5 text-left">{t(lang, "table.club")}</th>
                <th className="px-2 py-2.5 text-right">PL</th>
                <th className="px-2 py-2.5 text-right">{t(lang, "table.w")}</th>
                <th className="px-2 py-2.5 text-right">{t(lang, "table.d")}</th>
                <th className="px-2 py-2.5 text-right">{t(lang, "table.l")}</th>
                <th className="px-2 py-2.5 text-right">{t(lang, "table.gf")}</th>
                <th className="px-2 py-2.5 text-right">{t(lang, "table.ga")}</th>
                <th className="px-2 py-2.5 text-right">{t(lang, "table.gd")}</th>
                <th className="px-2.5 py-2.5 text-right">{t(lang, "table.pts")}</th>
                <th className="px-3 py-2.5 text-center">{t(lang, "table.form")}</th>
                <th className="px-3 py-2.5 text-right">
                  {lang === "th" ? "นัดถัดไป" : "Next"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-light)] tabular-nums">
              {displayedRows.map((row) => {
                const next = nextFixtureByClub[row.slug];
                return (
                  <tr
                    key={row.slug}
                    onClick={() => router.push(`/${row.slug}/`)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]/70"
                    style={{
                      borderLeft: `3px solid ${getZoneBorderColor(row.viewRank, row.zone)}`,
                    }}
                  >
                    <td className="px-3 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)]">
                        <span>{formatInt(row.viewRank)}</span>
                        {filter === "all" &&
                        typeof row.rankChange === "number" &&
                        row.rankChange !== 0 ? (
                          <span
                            className="text-[11px]"
                            style={{
                              color:
                                row.rankChange > 0 ? "var(--success-text)" : "var(--danger-text)",
                            }}
                          >
                            <span aria-hidden="true">{row.rankChange > 0 ? `▲` : `▼`}</span>
                            <span className="sr-only">
                              {row.rankChange > 0
                                ? lang === "th"
                                  ? `ขึ้น ${row.rankChange} อันดับ`
                                  : `Up ${row.rankChange}`
                                : lang === "th"
                                  ? `ลง ${Math.abs(row.rankChange)} อันดับ`
                                  : `Down ${Math.abs(row.rankChange)}`}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Link
                        href={`/${row.slug}/`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-2.5 font-semibold text-[var(--text)] hover:text-[var(--brand-text)]"
                      >
                        {row.logo && (
                          <img
                            src={row.logo}
                            alt=""
                            width={22}
                            height={22}
                            className="h-[22px] w-[22px] shrink-0 object-contain"
                          />
                        )}
                        <span>{row.displayName}</span>
                      </Link>
                    </td>
                    <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatInt(row.mp)}
                    </td>
                    <td className="px-2 py-2.5 text-right">{formatInt(row.w)}</td>
                    <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatInt(row.d)}
                    </td>
                    <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatInt(row.l)}
                    </td>
                    <td className="px-2 py-2.5 text-right">{formatInt(row.gf)}</td>
                    <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatInt(row.ga)}
                    </td>
                    <td
                      className="px-2 py-2.5 text-right font-semibold"
                      style={{
                        color:
                          row.gd > 0
                            ? "var(--success-text)"
                            : row.gd < 0
                              ? "var(--danger-text)"
                              : "var(--text-secondary)",
                      }}
                    >
                      {formatSignedInt(row.gd)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-display text-sm font-bold text-[var(--text)]">
                      {formatInt(row.pts)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        {(row.form || []).slice(-5).map((res, idx) => (
                          <FormChip key={`${row.slug}-f-${idx}-${res}`} result={res} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {next ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {next.opponentLogo && (
                            <img
                              src={next.opponentLogo}
                              alt=""
                              width={18}
                              height={18}
                              className="h-[18px] w-[18px] object-contain"
                            />
                          )}
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            {next.opponentShort}
                          </span>
                          <span
                            className="rounded px-1 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor:
                                next.venue === "H"
                                  ? "var(--brand-soft)"
                                  : "var(--bg-secondary)",
                              color:
                                next.venue === "H"
                                  ? "var(--brand-text)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {next.venue}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Zone Legend */}
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t px-4 py-3 text-[11px] text-[var(--text-muted)] sm:px-5"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--zone-ucl)" }} />
          {t(lang, "home.zoneUcl")} (1–4)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--zone-uel)" }} />
          {t(lang, "home.zoneUel")} (5–6)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--zone-uecl)" }} />
          {t(lang, "home.zoneUecl")} (7)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--zone-rel)" }} />
          {t(lang, "home.zoneRel")} (18–20)
        </span>
      </div>
    </section>
  );
}
