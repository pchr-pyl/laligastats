"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, ExternalLink, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame } from "@/components/ChartFrame";
import { useClubDossier } from "@/components/ClubShell";
import { KpiCard } from "@/components/KpiCard";
import {
  formatCurrencyEur,
  formatDecimal,
  formatInt,
  formatPercent,
} from "@/lib/format";
import type { SquadPlayerRow } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  getClubAccent,
  normalizePosGroup,
  normalizeSquadMap,
  sortSeasonsDesc,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

type PosFilter = "ALL" | "GK" | "DF" | "MF" | "FW";
type StatMode = "totals" | "per90";
type SortCol = "minutes" | "goals" | "assists" | "ga" | "appearances" | "age" | "passPct" | "name";

const POS_COLORS: Record<"GK" | "DF" | "MF" | "FW", string> = {
  GK: "#2563eb",
  DF: "#16a34a",
  MF: "#d97706",
  FW: "#ff4b44",
};

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

function per90Val(total: number, minutes: number, precomputed?: number | null): number | null {
  if (typeof precomputed === "number" && Number.isFinite(precomputed)) return precomputed;
  if (minutes > 0) return (total / minutes) * 90;
  return null;
}

export function SquadClient() {
  const { slug, dossier } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const squadMap = useMemo(
    () => (dossier ? normalizeSquadMap(dossier.squad, dossier.latestSeason) : {}),
    [dossier]
  );

  const seasons = useMemo(() => {
    const keys = Object.keys(squadMap);
    if (dossier?.wages?.season && !keys.includes(dossier.wages.season)) {
      keys.push(dossier.wages.season);
    }
    return sortSeasonsDesc(keys);
  }, [dossier?.wages?.season, squadMap]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const [statMode, setStatMode] = useState<StatMode>("totals");
  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [search, setSearch] = useState<string>("");
  const [sortCol, setSortCol] = useState<SortCol>("minutes");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  useEffect(() => {
    if (seasons.length === 0) return;
    setSelectedSeason(seasons[0]);
  }, [slug, seasons]);

  const players = useMemo<SquadPlayerRow[]>(() => {
    if (!dossier) return [];
    const fromSeason = squadMap[selectedSeason];
    if (Array.isArray(fromSeason) && fromSeason.length > 0) return fromSeason;
    if (dossier.wages?.players && dossier.wages.players.length > 0) {
      return dossier.wages.players;
    }
    return [];
  }, [dossier, selectedSeason, squadMap]);

  const wagePlayers = useMemo<SquadPlayerRow[]>(() => {
    const base =
      dossier?.wages?.players && dossier.wages.players.length > 0 && selectedSeason === dossier.wages.season
        ? dossier.wages.players
        : players;
    return [...base].sort((a, b) => (b.annualWageEur ?? 0) - (a.annualWageEur ?? 0));
  }, [dossier?.wages, players, selectedSeason]);

  const totalAnnualWage = useMemo(() => {
    if (dossier?.wages && selectedSeason === dossier.wages.season && dossier.wages.totalAnnualEur > 0) {
      return dossier.wages.totalAnnualEur;
    }
    const sum = wagePlayers.reduce((acc, p) => acc + (p.annualWageEur ?? 0), 0);
    return sum > 0 ? sum : null;
  }, [dossier?.wages, selectedSeason, wagePlayers]);

  const hasWageData = useMemo(() => {
    if (totalAnnualWage === null || totalAnnualWage <= 0) return false;
    return wagePlayers.some(
      (p) =>
        (typeof p.annualWageEur === "number" && p.annualWageEur > 0) ||
        (typeof p.weeklyWageEur === "number" && p.weeklyWageEur > 0)
    );
  }, [totalAnnualWage, wagePlayers]);

  const hasContractData = useMemo(
    () => wagePlayers.some((p) => Boolean(p.contractUntil?.match(/\d{4}/))),
    [wagePlayers]
  );

  const kpis = useMemo(() => {
    const ages = players
      .map((p) => p.age)
      .filter((a): a is number => typeof a === "number" && Number.isFinite(a));
    const avgAge = ages.length > 0 ? ages.reduce((a, b) => a + b, 0) / ages.length : null;
    const topEarner = hasWageData
      ? [...wagePlayers]
          .filter((p) => typeof p.annualWageEur === "number" && p.annualWageEur > 0)
          .sort((a, b) => (b.annualWageEur ?? 0) - (a.annualWageEur ?? 0))[0] ?? null
      : null;
    const topScorer = [...players].sort((a, b) => b.goals - a.goals || b.minutes - a.minutes)[0] ?? null;
    const topAssister = [...players].sort((a, b) => b.assists - a.assists || b.minutes - a.minutes)[0] ?? null;
    return { avgAge, topEarner, topScorer, topAssister };
  }, [hasWageData, players, wagePlayers]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      if (posFilter !== "ALL" && normalizePosGroup(p.position) !== posFilter) return false;
      if (q && !`${p.name} ${p.role || ""} ${p.nationality || ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const mul = sortDir === "desc" ? -1 : 1;
      if (sortCol === "name") return a.name.localeCompare(b.name) * (sortDir === "asc" ? 1 : -1);
      if (sortCol === "ga") return ((a.goals + a.assists) - (b.goals + b.assists)) * mul;
      const va = (a[sortCol] as number | null | undefined) ?? -1;
      const vb = (b[sortCol] as number | null | undefined) ?? -1;
      return (va - vb) * mul;
    });
  }, [players, posFilter, search, sortCol, sortDir]);

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortCol(col);
      setSortDir(col === "name" ? "asc" : "desc");
    }
  };

  // Chart 1: Wage Bill Share by Position
  const wageByPosition = useMemo(() => {
    const groups: Record<"GK" | "DF" | "MF" | "FW", number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
    let total = 0;
    for (const p of wagePlayers) {
      const w = p.annualWageEur ?? 0;
      const g = normalizePosGroup(p.position);
      groups[g] += w;
      total += w;
    }
    return (["GK", "DF", "MF", "FW"] as const).map((pos) => ({
      pos,
      annualEur: groups[pos],
      annualM: Number((groups[pos] / 1_000_000).toFixed(2)),
      sharePct: total > 0 ? Number(((groups[pos] / total) * 100).toFixed(2)) : 0,
      color: POS_COLORS[pos],
    }));
  }, [wagePlayers]);

  // Chart 2: Squad Age Profile
  const ageProfile = useMemo(() => {
    const buckets = [
      { label: "≤20", min: 0, max: 20, count: 0 },
      { label: "21–23", min: 21, max: 23, count: 0 },
      { label: "24–26", min: 24, max: 26, count: 0 },
      { label: "27–29", min: 27, max: 29, count: 0 },
      { label: "30–32", min: 30, max: 32, count: 0 },
      { label: "33+", min: 33, max: 99, count: 0 },
    ];
    for (const p of players) {
      if (typeof p.age !== "number") continue;
      const b = buckets.find((x) => p.age! >= x.min && p.age! <= x.max);
      if (b) b.count += 1;
    }
    return buckets;
  }, [players]);

  // Chart 3: Contracts by Expiry Year
  const contractExpiry = useMemo(() => {
    const map = new Map<string, { year: string; players: number; annualEur: number }>();
    for (const p of wagePlayers) {
      const raw = p.contractUntil?.trim();
      const match = raw?.match(/\d{4}/);
      const yr = match ? match[0] : tr(lang, "Unknown", "ไม่ระบุ");
      const entry = map.get(yr) || { year: yr, players: 0, annualEur: 0 };
      entry.players += 1;
      entry.annualEur += p.annualWageEur ?? 0;
      map.set(yr, entry);
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        annualM: Number((item.annualEur / 1_000_000).toFixed(2)),
      }))
      .sort((a, b) => a.year.localeCompare(b.year));
  }, [lang, wagePlayers]);

  const accent = getClubAccent(dossier?.club, theme);

  if (!dossier || players.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No squad data available for this club.", "ไม่มีข้อมูลขุมกำลังสำหรับสโมสรนี้")}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Season Header Bar */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
          <span>{tr(lang, "Squad Season", "ขุมกำลังฤดูกาล")}</span>
          <select
            value={selectedSeason}
            onChange={(e) => setSelectedSeason(e.target.value)}
            className="rounded-lg border px-3 py-1.5 text-xs font-bold tabular-nums focus:border-[var(--brand)] focus:outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <Link
          href="/players-compare/"
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border)",
            color: "var(--text-secondary)",
          }}
        >
          <span>{tr(lang, "Open Player Comparison Tool", "เปิดเครื่องมือเปรียบเทียบนักเตะ")}</span>
          <ExternalLink size={12} />
        </Link>
      </div>

      {/* 6 Squad KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label={tr(lang, "Yearly Wage Bill", "ค่าเหนื่อยรวมต่อปี")}
          title={
            hasWageData
              ? dossier.wages?.source || tr(lang, "Annual Payroll (EUR)", "ค่าเหนื่อยรายปี (EUR)")
              : tr(lang, "Wage data not available", "ยังไม่มีข้อมูลค่าเหนื่อย")
          }
          value={hasWageData ? formatCurrencyEur(totalAnnualWage) : "—"}
          subtitle={
            hasWageData && dossier.wages?.totalWeeklyEur
              ? `${formatCurrencyEur(dossier.wages.totalWeeklyEur)} / ${tr(lang, "wk", "สัปดาห์")}`
              : "—"
          }
          accentColor={accent}
        />
        <KpiCard
          label={tr(lang, "Avg Age", "อายุเฉลี่ย")}
          title={tr(lang, "Squad Profile", "อายุเฉลี่ยทีม")}
          value={formatDecimal(kpis.avgAge)}
          subtitle={tr(lang, "Years", "ปี")}
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Players", "จำนวนนักเตะ")}
          title={selectedSeason}
          value={formatInt(players.length)}
          subtitle={tr(lang, "Registered squad", "ผู้เล่นในทีมชุดใหญ่")}
          accentColor="var(--chart-neutral)"
        />
        <KpiCard
          label={tr(lang, "Top Earner", "ค่าเหนื่อยสูงสุด")}
          title={
            hasWageData && kpis.topEarner
              ? kpis.topEarner.name
              : tr(lang, "Wage data not available", "ยังไม่มีข้อมูลค่าเหนื่อย")
          }
          value={hasWageData && kpis.topEarner ? formatCurrencyEur(kpis.topEarner.annualWageEur) : "—"}
          subtitle={
            hasWageData && kpis.topEarner?.weeklyWageEur
              ? `${formatCurrencyEur(kpis.topEarner.weeklyWageEur)} / ${tr(lang, "wk", "สัปดาห์")}`
              : "—"
          }
          accentColor="var(--warning)"
        />
        <KpiCard
          label={tr(lang, "Top Scorer", "ดาวซัลโว")}
          title={kpis.topScorer?.name || "—"}
          value={formatInt(kpis.topScorer?.goals)}
          subtitle={
            kpis.topScorer
              ? `${formatDecimal(per90Val(kpis.topScorer.goals, kpis.topScorer.minutes, kpis.topScorer.goalsPer90))} / 90`
              : "—"
          }
          accentColor="var(--success)"
        />
        <KpiCard
          label={tr(lang, "Top Assister", "จอมแอสซิสต์")}
          title={kpis.topAssister?.name || "—"}
          value={formatInt(kpis.topAssister?.assists)}
          subtitle={
            kpis.topAssister
              ? `${formatDecimal(per90Val(kpis.topAssister.assists, kpis.topAssister.minutes, kpis.topAssister.assistsPer90))} / 90`
              : "—"
          }
          accentColor="var(--brand)"
        />
      </section>

      {/* 16-Column Season Performance Table */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Season Performance", "ผลงานนักเตะประจำฤดูกาล")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tr(
                lang,
                "16-column squad output · Switch Totals / Per 90 or jump to Compare Players",
                "ตารางผลงาน 16 คอลัมน์ · สลับดูยอดรวม/ต่อ 90 นาที หรือคลิกเทียบนักเตะ"
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Totals / Per 90 toggle */}
            <div className="inline-flex rounded-full border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
              {(["totals", "per90"] as StatMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setStatMode(m)}
                  className="rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer"
                  style={
                    statMode === m
                      ? { backgroundColor: accent, color: "#ffffff" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  {m === "totals" ? tr(lang, "Totals", "รวม") : tr(lang, "Per 90", "ต่อ 90 นาที")}
                </button>
              ))}
            </div>

            {/* Position filter pills */}
            <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-secondary)" }}>
              {(["ALL", "GK", "DF", "MF", "FW"] as PosFilter[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  style={
                    posFilter === pos
                      ? { backgroundColor: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {pos}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative w-44">
              <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                aria-label={tr(lang, "Search player", "ค้นหานักเตะ")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr(lang, "Search player...", "ค้นหานักเตะ...")}
                className="w-full rounded-lg border py-1.5 pl-7 pr-2.5 text-xs focus:border-[var(--brand)]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
              >
                <th className="sticky left-0 z-10 bg-[var(--bg-secondary)] px-3.5 py-2.5">
                  <button type="button" onClick={() => toggleSort("name")} className="inline-flex items-center gap-1 cursor-pointer">
                    {tr(lang, "Player", "นักเตะ")} <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-2.5 py-2.5">Pos</th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("age")} className="inline-flex items-center gap-1 cursor-pointer">
                    {tr(lang, "Age", "อายุ")}
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("appearances")} className="cursor-pointer">
                    Apps
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">Starts</th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("minutes")} className="inline-flex items-center gap-1 cursor-pointer">
                    Min <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("goals")} className="cursor-pointer">
                    {statMode === "totals" ? "Gls" : "G/90"}
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("assists")} className="cursor-pointer">
                    {statMode === "totals" ? "Ast" : "A/90"}
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("ga")} className="cursor-pointer">
                    {statMode === "totals" ? "G+A" : "G+A/90"}
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">{statMode === "totals" ? "xG" : "xG/90"}</th>
                <th className="px-2.5 py-2.5 text-right">{statMode === "totals" ? "xA" : "xA/90"}</th>
                <th className="px-2.5 py-2.5 text-right">Sh/90</th>
                <th className="px-2.5 py-2.5 text-right">KP/90</th>
                <th className="px-2.5 py-2.5 text-right">
                  <button type="button" onClick={() => toggleSort("passPct")} className="cursor-pointer">
                    Pass%
                  </button>
                </th>
                <th className="px-2.5 py-2.5 text-right">YC/RC</th>
                <th className="px-3.5 py-2.5 text-right">{tr(lang, "Compare", "เทียบ")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlayers.map((p) => {
                const posGroup = normalizePosGroup(p.position);
                const g90 = per90Val(p.goals, p.minutes, p.goalsPer90);
                const a90 = per90Val(p.assists, p.minutes, p.assistsPer90);
                const ga90 = g90 !== null && a90 !== null ? g90 + a90 : null;
                return (
                  <tr
                    key={p.id}
                    className="border-b transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="sticky left-0 z-10 bg-[var(--surface)] px-3.5 py-2.5">
                      <div className="font-semibold text-[var(--text)]">
                        {p.number ? (
                          <span className="mr-1.5 text-[11px] text-[var(--text-muted)]">
                            #{formatInt(p.number)}
                          </span>
                        ) : null}
                        {p.name}
                      </div>
                      {p.role && (
                        <div className="text-[10px] text-[var(--text-muted)]">{p.role}</div>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: POS_COLORS[posGroup] }}
                      >
                        {posGroup}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(p.age)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(p.appearances)}</td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--text-muted)]">
                      {formatInt(p.starts)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-medium">{formatInt(p.minutes)}</td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-[var(--text)]">
                      {statMode === "totals" ? formatInt(p.goals) : formatDecimal(g90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold">
                      {statMode === "totals" ? formatInt(p.assists) : formatDecimal(a90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold" style={{ color: accent }}>
                      {statMode === "totals"
                        ? formatInt(p.goals + p.assists)
                        : formatDecimal(ga90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {statMode === "totals" ? formatDecimal(p.xg) : formatDecimal(p.xgPer90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {statMode === "totals" ? formatDecimal(p.xa) : formatDecimal(p.xaPer90)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(p.shotsPer90)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatDecimal(p.keyPassesPer90)}</td>
                    <td className="px-2.5 py-2.5 text-right">{formatPercent(p.passPct)}</td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--text-muted)]">
                      {formatInt(p.yellowCards ?? 0)} / {formatInt(p.redCards ?? 0)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <Link
                        href={`/players-compare/?player=${encodeURIComponent(p.id)}`}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)]"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {tr(lang, "Compare", "เทียบ")}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Squad Structure & Financial Charts */}
      <section
        className={`grid grid-cols-1 gap-5 ${
          hasWageData && hasContractData
            ? "lg:grid-cols-3"
            : hasWageData || hasContractData
              ? "lg:grid-cols-2"
              : "lg:grid-cols-1"
        }`}
      >
        {hasWageData && (
          <ChartFrame
            title={tr(lang, "Wage Bill Share by Position", "สัดส่วนค่าเหนื่อยตามตำแหน่ง")}
            subtitle={tr(lang, "Percentage of total EUR payroll by position group", "เปอร์เซ็นต์ค่าเหนื่อยรวมตามกลุ่มตำแหน่ง")}
            exportName={`${slug}-squad-wage-position`}
            minHeight={250}
          >
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wageByPosition} margin={{ top: 10, right: 12, left: -10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="pos" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, _name: string, item: { payload?: { annualEur?: number } }) => [
                      `${formatPercent(typeof val === "number" ? val : null)} (${formatCurrencyEur(item?.payload?.annualEur)})`,
                      tr(lang, "Payroll Share", "สัดส่วนค่าเหนื่อย"),
                    ]}
                  />
                  <Bar dataKey="sharePct" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {wageByPosition.map((entry) => (
                      <Cell key={entry.pos} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartFrame>
        )}

        <ChartFrame
          title={tr(lang, "Squad Age Profile", "โครงสร้างอายุนักเตะในทีม")}
          subtitle={tr(lang, "Player distribution across age brackets", "จำนวนนักเตะแยกตามช่วงอายุ")}
          exportName={`${slug}-squad-age-profile`}
          minHeight={250}
        >
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageProfile} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(val: unknown) => [
                    formatInt(typeof val === "number" ? val : null),
                    tr(lang, "Players", "คน"),
                  ]}
                />
                <Bar dataKey="count" fill={accent} radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartFrame>

        {hasContractData && (
          <ChartFrame
            title={tr(lang, "Contracts by Expiry Year", "ปีหมดสัญญาของนักเตะ")}
            subtitle={tr(lang, "Squad headcount expiring each summer", "จำนวนนักเตะที่หมดสัญญาในแต่ละปี")}
            exportName={`${slug}-squad-contracts`}
            minHeight={250}
          >
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={contractExpiry} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(val: unknown, _name: string, item: { payload?: { annualEur?: number } }) => [
                      hasWageData
                        ? `${formatInt(typeof val === "number" ? val : null)} (${formatCurrencyEur(item?.payload?.annualEur)})`
                        : formatInt(typeof val === "number" ? val : null),
                      tr(lang, "Expiring Contracts", "หมดสัญญา"),
                    ]}
                  />
                  <Bar dataKey="players" fill="var(--info)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartFrame>
        )}
      </section>

      {/* 8-Column Squad Wages Table (EUR, strict 2-decimal %) */}
      <section className="card-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4"
          style={{ borderColor: "var(--border-light)" }}
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Squad Wages (EUR)", "โครงสร้างค่าเหนื่อยนักเตะ (ยูโร)")}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {hasWageData
                ? tr(
                    lang,
                    "8-column payroll ledger ordered by annual gross EUR · Strict 2-decimal share %",
                    "ตารางค่าเหนื่อย 8 คอลัมน์เรียงตามรายได้ต่อปี (EUR) · แสดงสัดส่วนทศนิยม 2 ตำแหน่ง"
                  )
                : tr(
                    lang,
                    "Wage data not available",
                    "ยังไม่มีข้อมูลค่าเหนื่อย"
                  )}
            </p>
          </div>
          <span className="font-display text-base font-bold tabular-nums text-[var(--text)]">
            {tr(lang, "Total", "รวม")}: {hasWageData ? formatCurrencyEur(totalAnnualWage) : "—"}
          </span>
        </div>

        {!hasWageData && (
          <div
            className="border-b px-5 py-3 text-xs text-[var(--text-muted)]"
            style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-light)" }}
          >
            {tr(
              lang,
              "Wage data not available — verified payroll figures have not been ingested for this squad yet.",
              "ยังไม่มีข้อมูลค่าเหนื่อย — ยังไม่มีข้อมูลค่าเหนื่อยที่ยืนยันแล้วสำหรับขุมกำลังชุดนี้"
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr
                className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
              >
                <th className="px-3.5 py-2.5">{tr(lang, "Player", "นักเตะ")}</th>
                <th className="px-2.5 py-2.5">Pos</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "Age", "อายุ")}</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "Weekly (EUR)", "รายสัปดาห์ (EUR)")}</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "Annual (EUR)", "รายปี (EUR)")}</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "% Payroll", "สัดส่วน %")}</th>
                <th className="px-2.5 py-2.5 text-right">{tr(lang, "Contract", "หมดสัญญา")}</th>
                <th className="px-3.5 py-2.5 text-right">{tr(lang, "Source", "แหล่งข้อมูล")}</th>
              </tr>
            </thead>
            <tbody>
              {wagePlayers.map((p) => {
                const posGroup = normalizePosGroup(p.position);
                const sharePct =
                  totalAnnualWage && totalAnnualWage > 0 && typeof p.annualWageEur === "number"
                    ? (p.annualWageEur / totalAnnualWage) * 100
                    : null;
                return (
                  <tr
                    key={`wage-${p.id}`}
                    className="border-b hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="px-3.5 py-2.5 font-semibold text-[var(--text)]">{p.name}</td>
                    <td className="px-2.5 py-2.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: POS_COLORS[posGroup] }}
                      >
                        {posGroup}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right">{formatInt(p.age)}</td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--text-secondary)]">
                      {formatCurrencyEur(p.weeklyWageEur)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-[var(--text)]">
                      {formatCurrencyEur(p.annualWageEur)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold" style={{ color: accent }}>
                      {formatPercent(sharePct)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-[var(--text-secondary)]">
                      {p.contractUntil || "—"}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-[11px] text-[var(--text-muted)]">
                      {p.wageSource || dossier.wages?.source || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
