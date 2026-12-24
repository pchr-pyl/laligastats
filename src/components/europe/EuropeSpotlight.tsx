"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronDown, ChevronUp } from "lucide-react";
import {
  formatBkkTime,
  formatDateShort,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
} from "@/lib/format";
import type { EuropeClubCampaign, RoundMatchSummary } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface EuropeSpotlightProps {
  lang: Lang;
  allCampaigns: EuropeClubCampaign[];
  seasons: string[];
  latestSeason: string;
  fixtures: RoundMatchSummary[];
}

const COMP_GROUPS = [
  {
    key: "UCL",
    titleEn: "UEFA Champions League",
    titleTh: "ยูฟ่า แชมเปียนส์ลีก (UCL)",
    accent: "#2563eb",
    match: (c: string) => {
      const v = c.toLowerCase();
      return v === "ucl" || v.includes("champions");
    },
  },
  {
    key: "UEL",
    titleEn: "UEFA Europa League",
    titleTh: "ยูฟ่า ยูโรปาลีก (UEL)",
    accent: "#ea580c",
    match: (c: string) => {
      const v = c.toLowerCase();
      return v === "uel" || (v.includes("europa") && !v.includes("conference"));
    },
  },
  {
    key: "UECL",
    titleEn: "UEFA Conference League",
    titleTh: "ยูฟ่า คอนเฟอเรนซ์ลีก (UECL)",
    accent: "#16a34a",
    match: (c: string) => {
      const v = c.toLowerCase();
      return v === "uecl" || v.includes("conference");
    },
  },
  {
    key: "SC",
    titleEn: "UEFA Super Cup",
    titleTh: "ยูฟ่า ซูเปอร์คัพ",
    accent: "#9333ea",
    match: (c: string) => {
      const v = c.toLowerCase();
      return v.includes("super") || v === "sc";
    },
  },
] as const;

function shortSeason(s: string): string {
  const parts = s.split("-");
  if (parts.length === 2 && parts[0].length === 4 && parts[1].length === 4) {
    return `${parts[0].slice(2)}/${parts[1].slice(2)}`;
  }
  return s;
}

export function EuropeSpotlight({
  lang,
  allCampaigns,
  seasons,
  latestSeason,
  fixtures,
}: EuropeSpotlightProps) {
  const [selectedSeason, setSelectedSeason] = useState<string>(latestSeason);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const quickSeasons = useMemo(() => [...seasons].reverse().slice(0, 6), [seasons]);

  const seasonCampaigns = useMemo(
    () => allCampaigns.filter((c) => c.season === selectedSeason),
    [allCampaigns, selectedSeason]
  );

  const upcomingFixtures = useMemo(() => {
    return fixtures
      .filter((f) => f.status === "scheduled" || f.status === "live")
      .slice(0, 6);
  }, [fixtures]);

  const statusBadge = (status?: EuropeClubCampaign["status"]) => {
    if (status === "winner") {
      return {
        label: lang === "th" ? "แชมป์" : "Winner",
        bg: "var(--warning-soft)",
        fg: "var(--warning)",
      };
    }
    if (status === "runner_up") {
      return {
        label: lang === "th" ? "รองแชมป์" : "Runner-up",
        bg: "var(--info-soft)",
        fg: "var(--info)",
      };
    }
    if (status === "active") {
      return {
        label: lang === "th" ? "ยังอยู่ในเส้นทาง" : "Active",
        bg: "var(--success-soft)",
        fg: "var(--success)",
      };
    }
    return {
      label: lang === "th" ? "ตกรอบ" : "Eliminated",
      bg: "var(--bg-secondary)",
      fg: "var(--text-muted)",
    };
  };

  return (
    <section id="season-spotlight" className="scroll-mt-24 space-y-5">
      {/* Season Quick Pills + Full Dropdown */}
      <div className="card-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {lang === "th"
                ? `เจาะลึกบอลยุโรปฤดูกาล ${selectedSeason}`
                : `Season Spotlight · ${selectedSeason}`}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "คลิกแถวสโมสรเพื่อขยายดูรายละเอียดผลงานและสถิติย่อยในแต่ละรายการ"
                : "Grouped by UEFA competition — click any campaign row to expand detailed breakdown"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {quickSeasons.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSelectedSeason(s)}
                className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer"
                style={
                  selectedSeason === s
                    ? {
                        backgroundColor: "var(--brand-fill)",
                        borderColor: "var(--brand)",
                        color: "#ffffff",
                      }
                    : {
                        backgroundColor: "var(--bg-secondary)",
                        borderColor: "var(--border)",
                        color: "var(--text-secondary)",
                      }
                }
              >
                {shortSeason(s)}
              </button>
            ))}

            <select
              aria-label="Select European season"
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              className="h-8 rounded-full border px-3 text-xs font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {[...seasons].reverse().map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Competition Grouped Cards */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {COMP_GROUPS.map((group) => {
            const rows = seasonCampaigns.filter((c) => group.match(c.competition));
            return (
              <div
                key={group.key}
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                  borderTop: `3px solid ${group.accent}`,
                }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[var(--text)]">
                    {lang === "th" ? group.titleTh : group.titleEn}
                  </h3>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--surface)",
                      color: group.accent,
                    }}
                  >
                    {formatInt(rows.length)} {lang === "th" ? "ทีม" : "clubs"}
                  </span>
                </div>

                {rows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                    {lang === "th"
                      ? "ไม่มีตัวแทนสเปนในรายการนี้สำหรับฤดูกาลที่เลือก"
                      : "No Spanish representatives in this competition for the selected season."}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {rows.map((row) => {
                      const rowId = `${row.season}-${row.competition}-${row.clubSlug}`;
                      const isExpanded = expandedKey === rowId;
                      const badge = statusBadge(row.status);
                      const gd = row.gf - row.ga;
                      const winRate = row.mp > 0 ? (row.w / row.mp) * 100 : 0;

                      return (
                        <div
                          key={rowId}
                          className="rounded-xl border transition-colors"
                          style={{
                            backgroundColor: "var(--surface)",
                            borderColor: "var(--border-light)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedKey(isExpanded ? null : rowId)
                            }
                            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs cursor-pointer"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {row.clubLogo && (
                                <img
                                  src={row.clubLogo}
                                  alt=""
                                  className="h-5 w-5 shrink-0 object-contain"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="truncate font-bold text-[var(--text)]">
                                  {lang === "th" && row.clubNameTh
                                    ? row.clubNameTh
                                    : row.clubName}
                                </div>
                                <div className="truncate text-[11px] text-[var(--text-muted)]">
                                  {lang === "th" && row.stageTh ? row.stageTh : row.stage}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                              <span className="hidden sm:inline text-[11px] font-semibold text-[var(--text-secondary)]">
                                {formatInt(row.w)}-{formatInt(row.d)}-{formatInt(row.l)}
                              </span>
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                                style={{ backgroundColor: badge.bg, color: badge.fg }}
                              >
                                {badge.label}
                              </span>
                              {isExpanded ? (
                                <ChevronUp size={14} className="text-[var(--text-muted)]" />
                              ) : (
                                <ChevronDown size={14} className="text-[var(--text-muted)]" />
                              )}
                            </div>
                          </button>

                          {isExpanded && (
                            <div
                              className="border-t px-3 py-2.5 text-[11px]"
                              style={{ borderColor: "var(--border-light)" }}
                            >
                              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 tabular-nums">
                                <div>
                                  <div className="text-[var(--text-muted)]">MP</div>
                                  <div className="font-bold text-[var(--text)]">
                                    {formatInt(row.mp)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[var(--text-muted)]">W-D-L</div>
                                  <div className="font-bold text-[var(--text)]">
                                    {formatInt(row.w)}-{formatInt(row.d)}-{formatInt(row.l)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[var(--text-muted)]">GF:GA</div>
                                  <div className="font-bold text-[var(--text)]">
                                    {formatInt(row.gf)}:{formatInt(row.ga)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[var(--text-muted)]">GD</div>
                                  <div className="font-bold text-[var(--text)]">
                                    {formatSignedInt(gd)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[var(--text-muted)]">PPG</div>
                                  <div className="font-bold text-[var(--brand-text)]">
                                    {formatDecimal(row.ppg)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[var(--text-muted)]">Win %</div>
                                  <div className="font-bold text-[var(--success-text)]">
                                    {formatPercent(winRate)}
                                  </div>
                                </div>
                              </div>
                              <div className="mt-2 flex justify-end">
                                <Link
                                  href={`/${row.clubSlug}/matches/`}
                                  className="font-semibold text-[var(--brand-text)] hover:underline"
                                >
                                  {lang === "th"
                                    ? "ดูโปรแกรมบอลยุโรปของทีมนี้ →"
                                    : "View club matches →"}
                                </Link>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Next European Fixtures (BKK Time) Strip */}
      <div className="card-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock size={16} className="text-[var(--brand-text)]" />
            <h3 className="font-display text-base font-bold text-[var(--text)]">
              {lang === "th"
                ? "โปรแกรมบอลยุโรปนัดถัดไป (เวลาไทย ICT)"
                : "Next European Fixtures (BKK Time)"}
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-[var(--text-muted)]">
            ICT / UTC+7
          </span>
        </div>

        {upcomingFixtures.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "ยังไม่มีโปรแกรมบอลยุโรปนัดถัดไปที่ยืนยันเวลาแข่งขัน"
              : "No upcoming European fixtures currently scheduled in the feed."}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingFixtures.map((fix) => (
              <div
                key={fix.id}
                className="flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-[var(--text-muted)]">
                  <span className="uppercase">{fix.competition || "UEFA"}</span>
                  <span className="tabular-nums text-[var(--brand-text)]">
                    {formatDateShort(fix.date, lang)} ·{" "}
                    {formatBkkTime(fix.timeBkk || fix.timeUtc)} ICT
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 font-semibold text-[var(--text)]">
                  <span className="truncate">
                    {lang === "th" && fix.homeNameTh ? fix.homeNameTh : fix.homeName}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">vs</span>
                  <span className="truncate text-right">
                    {lang === "th" && fix.awayNameTh ? fix.awayNameTh : fix.awayName}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
