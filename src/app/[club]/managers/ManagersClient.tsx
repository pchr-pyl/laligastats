"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, Calendar } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame } from "@/components/ChartFrame";
import { useClubDossier } from "@/components/ClubShell";
import { KpiCard } from "@/components/KpiCard";
import {
  formatDateShort,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
} from "@/lib/format";
import type { ManagerEra } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  computeRolling10Series,
  filterMatchesByComp,
  getClubAccent,
  getSeasonRowsForComp,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

type ManagerTab = "eras" | "leaderboard" | "h2h" | "classic";

const ERA_PALETTE = [
  "#ff4b44",
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#9333ea",
  "#0891b2",
  "#e11d48",
];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--surface-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--text)",
};

function eraKey(m: ManagerEra): string {
  return m.id || `${m.name}-${m.from}`;
}

export function ManagersClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const theme = useAppStore((s) => s.theme);

  const managers = useMemo(() => {
    const list = dossier?.managers || [];
    return [...list].sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return b.from.localeCompare(a.from);
    });
  }, [dossier?.managers]);

  const chronologicalEras = useMemo(
    () => [...managers].sort((a, b) => a.from.localeCompare(b.from)),
    [managers]
  );

  const [tab, setTab] = useState<ManagerTab>("eras");
  const [selectedEraKey, setSelectedEraKey] = useState<string>("");
  const [h2hA, setH2hA] = useState<string>("");
  const [h2hB, setH2hB] = useState<string>("");

  useEffect(() => {
    if (managers.length === 0) return;
    const firstKey = eraKey(managers[0]);
    const secondKey = managers.length > 1 ? eraKey(managers[1]) : firstKey;
    setSelectedEraKey((prev) =>
      prev && managers.some((m) => eraKey(m) === prev) ? prev : firstKey
    );
    setH2hA((prev) =>
      prev && managers.some((m) => eraKey(m) === prev) ? prev : firstKey
    );
    setH2hB((prev) =>
      prev && managers.some((m) => eraKey(m) === prev) ? prev : secondKey
    );
  }, [managers]);

  const kpis = useMemo(() => {
    const current = managers.find((m) => m.isCurrent) ?? managers[0] ?? null;
    const highestPpg = [...managers].sort((a, b) => b.ppg - a.ppg)[0] ?? null;
    const bestWin = [...managers].sort((a, b) => b.winPct - a.winPct)[0] ?? null;
    const longest = [...managers].sort((a, b) => b.mp - a.mp)[0] ?? null;
    return { current, highestPpg, bestWin, longest };
  }, [managers]);

  const rollingSeries = useMemo(() => {
    if (!dossier) return [];
    return computeRolling10Series(
      managers,
      filterMatchesByComp(dossier.matches || [], compGroup)
    );
  }, [compGroup, dossier, managers]);

  const selectedManager = useMemo(
    () => managers.find((m) => eraKey(m) === selectedEraKey) ?? managers[0] ?? null,
    [managers, selectedEraKey]
  );

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const selectedManagerSeasons = useMemo(() => {
    if (!selectedManager) return [];
    const targetSeasons = new Set(selectedManager.seasons || []);
    const matched = seasonRows.filter(
      (r) =>
        targetSeasons.has(r.season) ||
        (r.manager &&
          r.manager.toLowerCase().includes(selectedManager.name.toLowerCase()))
    );
    return matched;
  }, [seasonRows, selectedManager]);

  const totalEraMp = useMemo(
    () => chronologicalEras.reduce((acc, m) => acc + Math.max(1, m.mp), 0),
    [chronologicalEras]
  );

  const mgrA = managers.find((m) => eraKey(m) === h2hA) ?? managers[0] ?? null;
  const mgrB = managers.find((m) => eraKey(m) === h2hB) ?? managers[1] ?? managers[0] ?? null;

  const accent = getClubAccent(dossier?.club, theme);

  if (!dossier || managers.length === 0) {
    return (
      <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
        {tr(lang, "No manager records available for this club.", "ไม่มีข้อมูลผู้จัดการทีมสำหรับสโมสรนี้")}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4 Manager KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={tr(lang, "Current Manager", "ผู้จัดการทีมปัจจุบัน")}
          title={kpis.current?.name || "—"}
          value={formatDecimal(kpis.current?.ppg)}
          subtitle={
            kpis.current
              ? `${formatInt(kpis.current.mp)} ${tr(lang, "MP", "นัด")} · ${formatPercent(kpis.current.winPct)} ${tr(lang, "Win%", "ชนะ%")}`
              : "—"
          }
          accentColor={accent}
        />
        <KpiCard
          label={tr(lang, "Highest PPG", "แต้มเฉลี่ยสูงสุด")}
          title={kpis.highestPpg?.name || "—"}
          value={formatDecimal(kpis.highestPpg?.ppg)}
          subtitle={
            kpis.highestPpg
              ? `${formatInt(kpis.highestPpg.pts)} ${tr(lang, "Pts in", "แต้มจาก")} ${formatInt(kpis.highestPpg.mp)} ${tr(lang, "MP", "นัด")}`
              : "—"
          }
          accentColor="var(--success)"
        />
        <KpiCard
          label={tr(lang, "Best Win %", "อัตราชนะสูงสุด")}
          title={kpis.bestWin?.name || "—"}
          value={formatPercent(kpis.bestWin?.winPct)}
          subtitle={
            kpis.bestWin
              ? `${formatInt(kpis.bestWin.w)}W–${formatInt(kpis.bestWin.d)}D–${formatInt(kpis.bestWin.l)}L`
              : "—"
          }
          accentColor="var(--info)"
        />
        <KpiCard
          label={tr(lang, "Longest Tenure", "คุมทีมยาวนานที่สุด")}
          title={kpis.longest?.name || "—"}
          value={formatInt(kpis.longest?.mp)}
          subtitle={
            kpis.longest
              ? `${formatDateShort(kpis.longest.from, lang)} – ${kpis.longest.to ? formatDateShort(kpis.longest.to, lang) : tr(lang, "Present", "ปัจจุบัน")}`
              : "—"
          }
          accentColor="var(--warning)"
        />
      </section>

      {/* Sub-Tabs Bar: Eras | Leaderboard | Head-to-head | Classic */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "eras", en: "Eras", th: "ยุคกุนซือ" },
            { id: "leaderboard", en: "Leaderboard", th: "ตารางอันดับ" },
            { id: "h2h", en: "Head-to-head", th: "เทียบตัวต่อตัว" },
            { id: "classic", en: "Classic", th: "ทำเนียบกุนซือ" },
          ] as Array<{ id: ManagerTab; en: string; th: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className="rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer"
            style={
              tab === item.id
                ? { backgroundColor: accent, color: "#ffffff", boxShadow: "var(--shadow-sm)" }
                : {
                    backgroundColor: "var(--surface)",
                    border: "1px solid var(--border)",
                    color: "var(--text-secondary)",
                  }
            }
          >
            {lang === "th" ? item.th : item.en}
          </button>
        ))}
      </div>

      {/* TAB 1: ERAS */}
      {tab === "eras" && (
        <div className="space-y-6">
          {/* Points per match — rolling 10 chart */}
          <ChartFrame
            title={tr(lang, "Points per Match — Rolling 10", "แต้มเฉลี่ยต่อนัด — ย้อนหลัง 10 นัด")}
            subtitle={tr(
              lang,
              "Rolling 10-match points-per-game trajectory across managerial tenures",
              "กราฟแต้มเฉลี่ยสะสม 10 นัดล่าสุดตลอดยุคการคุมทีม"
            )}
            exportName={`${slug}-managers-rolling10`}
            minHeight={280}
          >
            {rollingSeries.length > 0 ? (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={rollingSeries} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                    <defs>
                      <linearGradient id="mgrRollGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={accent} stopOpacity={0.32} />
                        <stop offset="95%" stopColor={accent} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                      tickFormatter={(v: string) => v.slice(2, 7)}
                    />
                    <YAxis domain={[0, 3]} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                    <ReferenceLine y={2} stroke="var(--success)" strokeDasharray="4 4" />
                    <ReferenceLine y={1.5} stroke="var(--border)" strokeDasharray="3 3" />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: unknown) => [
                        formatDecimal(typeof val === "number" ? val : null),
                        tr(lang, "Rolling 10 PPG", "เฉลี่ย 10 นัด"),
                      ]}
                      labelFormatter={(label, payload) => {
                        const row = payload?.[0]?.payload as
                          | { manager?: string; opponent?: string }
                          | undefined;
                        return `${label}${row?.manager ? ` · ${row.manager}` : ""}${row?.opponent ? ` vs ${row.opponent}` : ""}`;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="ppg"
                      stroke={accent}
                      strokeWidth={2.5}
                      fill="url(#mgrRollGrad)"
                      dot={{ r: 2.5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[200px] items-center justify-center text-xs text-[var(--text-muted)]">
                {tr(lang, "Not enough sequential match records for a rolling curve.", "ข้อมูลแมตช์ต่อเนื่องยังไม่พอสำหรับกราฟ rolling 10")}
              </div>
            )}
          </ChartFrame>

          {/* Proportional Era Timeline Bar */}
          <section className="card-surface p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--text)]">
                  {tr(lang, "Era Timeline", "ไทม์ไลน์ยุคผู้จัดการทีม")}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {tr(
                    lang,
                    "Proportional by matches managed · Click any segment to inspect their breakdown",
                    "สัดส่วนความกว้างตามจำนวนนัดที่คุมทีม · คลิกเพื่อดูรายละเอียดแต่ละยุค"
                  )}
                </p>
              </div>
            </div>

            <div className="flex h-11 w-full overflow-hidden rounded-xl border" style={{ borderColor: "var(--border)" }}>
              {chronologicalEras.map((era, idx) => {
                const key = eraKey(era);
                const widthPct = totalEraMp > 0 ? (Math.max(1, era.mp) / totalEraMp) * 100 : 100 / chronologicalEras.length;
                const active = key === eraKey(selectedManager!);
                const bg = ERA_PALETTE[idx % ERA_PALETTE.length];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedEraKey(key)}
                    title={`${era.name} (${formatInt(era.mp)} MP, ${formatDecimal(era.ppg)} PPG)`}
                    className="relative flex h-full items-center justify-center overflow-hidden px-2 text-xs font-bold text-white transition-all cursor-pointer"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: bg,
                      opacity: active ? 1 : 0.68,
                      outline: active ? "2px solid var(--text)" : "none",
                      outlineOffset: "-2px",
                    }}
                  >
                    <span className="truncate">{era.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {chronologicalEras.map((era, idx) => {
                const key = eraKey(era);
                const active = key === eraKey(selectedManager!);
                return (
                  <button
                    key={`pill-${key}`}
                    type="button"
                    onClick={() => setSelectedEraKey(key)}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer"
                    style={
                      active
                        ? {
                            borderColor: ERA_PALETTE[idx % ERA_PALETTE.length],
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text)",
                          }
                        : { borderColor: "var(--border)", color: "var(--text-muted)" }
                    }
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: ERA_PALETTE[idx % ERA_PALETTE.length] }}
                    />
                    <span>{era.name}</span>
                    <span className="tabular-nums opacity-75">({formatInt(era.mp)})</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Manager Season Breakdown Table */}
          {selectedManager && (
            <section className="card-surface overflow-hidden">
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
                style={{ borderColor: "var(--border-light)" }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-[var(--text)]">
                      {selectedManager.name}
                    </h3>
                    {selectedManager.isCurrent && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                        style={{ backgroundColor: "var(--success-soft)", color: "var(--success)" }}
                      >
                        {tr(lang, "Current", "ปัจจุบัน")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatDateShort(selectedManager.from, lang)} –{" "}
                    {selectedManager.to
                      ? formatDateShort(selectedManager.to, lang)
                      : tr(lang, "Present", "ปัจจุบัน")}{" "}
                    · {formatInt(selectedManager.mp)} MP · {formatInt(selectedManager.w)}W-
                    {formatInt(selectedManager.d)}D-{formatInt(selectedManager.l)}L ·{" "}
                    {formatDecimal(selectedManager.ppg)} PPG ({formatPercent(selectedManager.winPct)})
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs tabular-nums">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                      style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
                    >
                      <th className="px-3.5 py-2.5">{tr(lang, "Season", "ฤดูกาล")}</th>
                      <th className="px-2.5 py-2.5 text-right">MP</th>
                      <th className="px-2.5 py-2.5 text-right">W</th>
                      <th className="px-2.5 py-2.5 text-right">D</th>
                      <th className="px-2.5 py-2.5 text-right">L</th>
                      <th className="px-2.5 py-2.5 text-right">GF</th>
                      <th className="px-2.5 py-2.5 text-right">GA</th>
                      <th className="px-2.5 py-2.5 text-right">GD</th>
                      <th className="px-2.5 py-2.5 text-right">Pts</th>
                      <th className="px-2.5 py-2.5 text-right">PPG</th>
                      <th className="px-3.5 py-2.5 text-right">Win%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedManagerSeasons.length > 0 ? (
                      selectedManagerSeasons.map((r) => (
                        <tr
                          key={r.season}
                          className="border-b hover:bg-[var(--bg-secondary)]"
                          style={{ borderColor: "var(--border-light)" }}
                        >
                          <td className="px-3.5 py-2.5 font-bold text-[var(--text)]">{r.season}</td>
                          <td className="px-2.5 py-2.5 text-right">{formatInt(r.mp)}</td>
                          <td className="px-2.5 py-2.5 text-right text-[var(--success)]">{formatInt(r.w)}</td>
                          <td className="px-2.5 py-2.5 text-right text-[var(--warning)]">{formatInt(r.d)}</td>
                          <td className="px-2.5 py-2.5 text-right text-[var(--danger)]">{formatInt(r.l)}</td>
                          <td className="px-2.5 py-2.5 text-right">{formatInt(r.gf)}</td>
                          <td className="px-2.5 py-2.5 text-right">{formatInt(r.ga)}</td>
                          <td className="px-2.5 py-2.5 text-right font-semibold">{formatSignedInt(r.gd)}</td>
                          <td className="px-2.5 py-2.5 text-right font-bold">{formatInt(r.pts)}</td>
                          <td className="px-2.5 py-2.5 text-right font-semibold">{formatDecimal(r.ppg)}</td>
                          <td className="px-3.5 py-2.5 text-right">{formatPercent(r.winPct)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr className="border-b" style={{ borderColor: "var(--border-light)" }}>
                        <td className="px-3.5 py-2.5 font-bold text-[var(--text)]">
                          {selectedManager.seasons?.join(", ") || tr(lang, "Tenure Total", "รวมตลอดการคุมทีม")}
                        </td>
                        <td className="px-2.5 py-2.5 text-right">{formatInt(selectedManager.mp)}</td>
                        <td className="px-2.5 py-2.5 text-right text-[var(--success)]">{formatInt(selectedManager.w)}</td>
                        <td className="px-2.5 py-2.5 text-right text-[var(--warning)]">{formatInt(selectedManager.d)}</td>
                        <td className="px-2.5 py-2.5 text-right text-[var(--danger)]">{formatInt(selectedManager.l)}</td>
                        <td className="px-2.5 py-2.5 text-right">{formatInt(selectedManager.gf)}</td>
                        <td className="px-2.5 py-2.5 text-right">{formatInt(selectedManager.ga)}</td>
                        <td className="px-2.5 py-2.5 text-right font-semibold">
                          {formatSignedInt(selectedManager.gd ?? selectedManager.gf - selectedManager.ga)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-bold">{formatInt(selectedManager.pts)}</td>
                        <td className="px-2.5 py-2.5 text-right font-semibold">{formatDecimal(selectedManager.ppg)}</td>
                        <td className="px-3.5 py-2.5 text-right">{formatPercent(selectedManager.winPct)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: LEADERBOARD */}
      {tab === "leaderboard" && (
        <section className="card-surface overflow-hidden">
          <div className="border-b px-5 py-4" style={{ borderColor: "var(--border-light)" }}>
            <h3 className="font-display text-lg font-bold text-[var(--text)]">
              {tr(lang, "Manager Leaderboard", "ตารางอันดับผลงานผู้จัดการทีม")}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr
                  className="border-b text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)" }}
                >
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">{tr(lang, "Manager", "ผู้จัดการทีม")}</th>
                  <th className="px-3 py-2.5">{tr(lang, "Tenure", "ช่วงเวลา")}</th>
                  <th className="px-2.5 py-2.5 text-right">MP</th>
                  <th className="px-2.5 py-2.5 text-right">W</th>
                  <th className="px-2.5 py-2.5 text-right">D</th>
                  <th className="px-2.5 py-2.5 text-right">L</th>
                  <th className="px-2.5 py-2.5 text-right">GF:GA</th>
                  <th className="px-2.5 py-2.5 text-right">Pts</th>
                  <th className="px-2.5 py-2.5 text-right">PPG</th>
                  <th className="px-3.5 py-2.5 text-right">Win%</th>
                </tr>
              </thead>
              <tbody>
                {[...managers]
                  .sort((a, b) => b.ppg - a.ppg)
                  .map((m, i) => (
                    <tr
                      key={eraKey(m)}
                      className="border-b hover:bg-[var(--bg-secondary)]"
                      style={{ borderColor: "var(--border-light)" }}
                    >
                      <td className="px-3 py-2.5 font-semibold text-[var(--text-muted)]">
                        {formatInt(i + 1)}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-[var(--text)]">
                        {m.name}{" "}
                        {m.isCurrent && (
                          <span className="ml-1 rounded px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: "var(--success-soft)", color: "var(--success)" }}>
                            {tr(lang, "Now", "ปัจจุบัน")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-muted)]">
                        {formatDateShort(m.from, lang)} –{" "}
                        {m.to ? formatDateShort(m.to, lang) : tr(lang, "Present", "ปัจจุบัน")}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">{formatInt(m.mp)}</td>
                      <td className="px-2.5 py-2.5 text-right text-[var(--success)]">{formatInt(m.w)}</td>
                      <td className="px-2.5 py-2.5 text-right text-[var(--warning)]">{formatInt(m.d)}</td>
                      <td className="px-2.5 py-2.5 text-right text-[var(--danger)]">{formatInt(m.l)}</td>
                      <td className="px-2.5 py-2.5 text-right">
                        {formatInt(m.gf)}:{formatInt(m.ga)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-semibold">{formatInt(m.pts)}</td>
                      <td className="px-2.5 py-2.5 text-right font-bold" style={{ color: accent }}>
                        {formatDecimal(m.ppg)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">{formatPercent(m.winPct)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: HEAD-TO-HEAD */}
      {tab === "h2h" && mgrA && mgrB && (
        <section className="card-surface p-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <span>{tr(lang, "Manager A", "ผู้จัดการทีม A")}</span>
              <select
                value={eraKey(mgrA)}
                onChange={(e) => setH2hA(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm font-bold focus:border-[var(--brand)] focus:outline-none cursor-pointer"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text)" }}
              >
                {managers.map((m) => (
                  <option key={eraKey(m)} value={eraKey(m)}>
                    {m.name} ({formatDecimal(m.ppg)} PPG)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <span>{tr(lang, "Manager B", "ผู้จัดการทีม B")}</span>
              <select
                value={eraKey(mgrB)}
                onChange={(e) => setH2hB(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm font-bold focus:border-[var(--brand)] focus:outline-none cursor-pointer"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border)", color: "var(--text)" }}
              >
                {managers.map((m) => (
                  <option key={eraKey(m)} value={eraKey(m)}>
                    {m.name} ({formatDecimal(m.ppg)} PPG)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-3">
            {[
              { label: tr(lang, "Matches Managed", "จำนวนนัดที่คุม"), a: mgrA.mp, b: mgrB.mp, fmt: formatInt },
              { label: "PPG", a: mgrA.ppg, b: mgrB.ppg, fmt: formatDecimal },
              { label: tr(lang, "Win Rate %", "อัตราชนะ %"), a: mgrA.winPct, b: mgrB.winPct, fmt: formatPercent },
              {
                label: tr(lang, "Goals For / MP", "ประตูได้ / นัด"),
                a: mgrA.mp > 0 ? mgrA.gf / mgrA.mp : 0,
                b: mgrB.mp > 0 ? mgrB.gf / mgrB.mp : 0,
                fmt: formatDecimal,
              },
              {
                label: tr(lang, "Goals Against / MP", "ประตูเสีย / นัด"),
                a: mgrA.mp > 0 ? mgrA.ga / mgrA.mp : 0,
                b: mgrB.mp > 0 ? mgrB.ga / mgrB.mp : 0,
                fmt: formatDecimal,
                lowerBetter: true,
              },
            ].map((row) => {
              const total = Math.abs(row.a) + Math.abs(row.b);
              const pctA = total > 0 ? (Math.abs(row.a) / total) * 100 : 50;
              const aWins = row.lowerBetter ? row.a < row.b : row.a > row.b;
              const bWins = row.lowerBetter ? row.b < row.a : row.b > row.a;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span
                      className="font-bold"
                      style={{ color: aWins ? "var(--success)" : "var(--text)" }}
                    >
                      {row.fmt(row.a)}
                    </span>
                    <span className="font-semibold text-[var(--text-muted)]">{row.label}</span>
                    <span
                      className="font-bold"
                      style={{ color: bWins ? "var(--success)" : "var(--text)" }}
                    >
                      {row.fmt(row.b)}
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                    <div style={{ width: `${pctA}%`, backgroundColor: accent }} />
                    <div style={{ width: `${100 - pctA}%`, backgroundColor: "var(--info)" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 4: CLASSIC ARCHIVE CARDS */}
      {tab === "classic" && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {managers.map((m, idx) => {
            const color = ERA_PALETTE[idx % ERA_PALETTE.length];
            const wPct = m.mp > 0 ? (m.w / m.mp) * 100 : 0;
            const dPct = m.mp > 0 ? (m.d / m.mp) * 100 : 0;
            const lPct = m.mp > 0 ? (m.l / m.mp) * 100 : 0;
            return (
              <div
                key={`classic-${eraKey(m)}`}
                className="card-surface flex flex-col justify-between gap-4 p-5"
                style={{ borderTopWidth: "3px", borderTopColor: color }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-display text-lg font-bold text-[var(--text)]">
                        {m.name}
                      </h4>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <Calendar size={11} />
                        <span>
                          {formatDateShort(m.from, lang)} –{" "}
                          {m.to ? formatDateShort(m.to, lang) : tr(lang, "Present", "ปัจจุบัน")}
                        </span>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="font-display text-2xl font-bold leading-none text-[var(--text)]">
                        {formatDecimal(m.ppg)}
                      </div>
                      <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                        PPG
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                    <div style={{ width: `${wPct}%`, backgroundColor: "var(--success)" }} />
                    <div style={{ width: `${dPct}%`, backgroundColor: "var(--warning)" }} />
                    <div style={{ width: `${lPct}%`, backgroundColor: "var(--danger)" }} />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)]">MP</div>
                      <div className="font-bold">{formatInt(m.mp)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)]">W-D-L</div>
                      <div className="font-bold">
                        {formatInt(m.w)}-{formatInt(m.d)}-{formatInt(m.l)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)]">Win%</div>
                      <div className="font-bold">{formatPercent(m.winPct)}</div>
                    </div>
                  </div>
                </div>

                {m.trophies && m.trophies.length > 0 && (
                  <div
                    className="flex flex-wrap items-center gap-1.5 border-t pt-3 text-[11px]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <Award size={13} className="text-[var(--warning)]" />
                    {m.trophies.map((trp) => (
                      <span
                        key={trp}
                        className="rounded-full px-2 py-0.5 font-semibold"
                        style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning)" }}
                      >
                        {trp}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
