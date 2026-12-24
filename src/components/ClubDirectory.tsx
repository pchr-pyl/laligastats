"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { formatInt } from "@/lib/format";
import type { ClubInfo, StandingsRow } from "@/lib/types";

export interface ClubDirectoryProps {
  clubs: ClubInfo[];
  standings: StandingsRow[];
  seasonLabel?: string;
}

export function ClubDirectory({
  clubs,
  standings,
  seasonLabel = "26/27",
}: ClubDirectoryProps) {
  const lang = useAppStore((s) => s.lang);
  const [mode, setMode] = useState<"current" | "all">("current");
  const [query, setQuery] = useState("");

  const standingsMap = useMemo(() => {
    const map: Record<string, StandingsRow> = {};
    for (const row of standings) {
      map[row.slug] = row;
    }
    return map;
  }, [standings]);

  const currentCount = useMemo(
    () => clubs.filter((c) => c.inCurrentSeason).length,
    [clubs]
  );

  const filteredClubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clubs
      .filter((c) => (mode === "current" ? c.inCurrentSeason : true))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.nameTh || "").toLowerCase().includes(q) ||
          (c.shortName || "").toLowerCase().includes(q) ||
          (c.city || "").toLowerCase().includes(q) ||
          (c.stadium || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ra = standingsMap[a.slug]?.rank ?? 999;
        const rb = standingsMap[b.slug]?.rank ?? 999;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      });
  }, [clubs, mode, query, standingsMap]);

  return (
    <section className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--text)]">
            {lang === "th" ? "สำรวจทุกสโมสรลาลีกา" : "Explore Every Club"}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "คลิกเพื่อดูข้อมูลเจาะลึก 9 แท็บ ทั้งผลงาน ขุมกำลัง ค่าเหนื่อย และสถิติผู้จัดการทีม"
              : "Open full 9-tab club dossiers covering seasons, matches, attack, defense, squad, wages & managers."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Pill */}
          <div
            className="inline-flex rounded-full border p-0.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <button
              type="button"
              aria-pressed={mode === "current"}
              onClick={() => setMode("current")}
              className="rounded-full px-3 py-1 transition-all cursor-pointer"
              style={
                mode === "current"
                  ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              {lang === "th"
                ? `ลาลีกา ${seasonLabel} (${currentCount})`
                : `La Liga ${seasonLabel} (${currentCount})`}
            </button>
            <button
              type="button"
              aria-pressed={mode === "all"}
              onClick={() => setMode("all")}
              className="rounded-full px-3 py-1 transition-all cursor-pointer"
              style={
                mode === "all"
                  ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              {lang === "th"
                ? `ทุกยุคสมัย (${clubs.length})`
                : `All Era (${clubs.length})`}
            </button>
          </div>

          {/* Search Club Input */}
          <div className="relative w-full sm:w-52">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={lang === "th" ? "ค้นหาสโมสร" : "Search clubs"}
              placeholder={lang === "th" ? "ค้นหาสโมสร..." : "Search club..."}
              className="h-9 w-full rounded-full border pl-8 pr-3 text-xs focus:border-[var(--brand)]"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Club Cards Grid */}
      {filteredClubs.length === 0 ? (
        <div
          className="card-surface p-8 text-center text-xs text-[var(--text-muted)]"
        >
          {lang === "th" ? "ไม่พบสโมสรที่ค้นหา" : "No clubs match your search."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {filteredClubs.map((club) => {
            const st = standingsMap[club.slug];
            const seasonsCount = club.seasons?.length ?? 0;

            return (
              <Link
                key={club.slug}
                href={`/${club.slug}/`}
                className="card-surface group flex flex-col justify-between gap-3 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{
                  borderTopWidth: "3px",
                  borderTopStyle: "solid",
                  borderTopColor: club.color || "var(--brand)",
                }}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={club.logo}
                      alt=""
                      width={38}
                      height={38}
                      className="h-[38px] w-[38px] shrink-0 object-contain"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-display text-base font-bold text-[var(--text)] group-hover:text-[var(--brand)] transition-colors">
                        {lang === "th" && club.nameTh ? club.nameTh : club.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {lang === "th" ? club.name : club.nameTh || club.city}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight
                    size={15}
                    className="shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--brand)]"
                  />
                </div>

                <div
                  className="flex items-center justify-between border-t pt-2.5 text-xs tabular-nums"
                  style={{ borderColor: "var(--border-light)" }}
                >
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {formatInt(seasonsCount)}{" "}
                    {lang === "th" ? "ฤดูกาลลาลีกา" : "La Liga seasons"}
                  </span>

                  {st ? (
                    <div className="flex items-center gap-2">
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text)",
                        }}
                      >
                        #{formatInt(st.rank)}
                      </span>
                      <span className="font-bold text-[var(--text)]">
                        {formatInt(st.pts)} {lang === "th" ? "แต้ม" : "pts"}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatInt(st.w)}-{formatInt(st.d)}-{formatInt(st.l)}
                      </span>
                    </div>
                  ) : (
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {lang === "th" ? "ประวัติศาสตร์" : "Historical"}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
