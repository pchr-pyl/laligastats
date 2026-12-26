"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useClubDossier } from "@/components/ClubShell";
import { Tabs } from "@/components/dx/bits";
import { BarChart } from "@/components/dx/charts";
import {
  DataTable,
  Figure,
  Figures,
  HBars,
  Missing,
  Pills,
  SearchBox,
  Select,
  type Col,
} from "@/components/dx/kit";
import {
  formatCurrencyEur,
  formatDecimal,
  formatInt,
  formatPercent,
} from "@/lib/format";
import type { SquadPlayerRow } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  normalizePosGroup,
  normalizeSquadMap,
  sortSeasonsDesc,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

type PosFilter = "ALL" | "GK" | "DF" | "MF" | "FW";
type StatMode = "totals" | "per90";

const POS_COLORS: Record<"GK" | "DF" | "MF" | "FW", string> = {
  GK: "var(--cl-zone)",
  DF: "var(--won)",
  MF: "var(--el-zone)",
  FW: "var(--lost)",
};

function per90Val(total: number, minutes: number, precomputed?: number | null): number | null {
  if (typeof precomputed === "number" && Number.isFinite(precomputed)) return precomputed;
  if (minutes > 0) return (total / minutes) * 90;
  return null;
}

export function SquadClient() {
  const { slug, dossier } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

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
      dossier?.wages?.players &&
      dossier.wages.players.length > 0 &&
      selectedSeason === dossier.wages.season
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
    return players.filter((p) => {
      if (posFilter !== "ALL" && normalizePosGroup(p.position) !== posFilter) return false;
      if (q && !`${p.name} ${p.role || ""} ${p.nationality || ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [players, posFilter, search]);

  const maxMin = useMemo(() => Math.max(1, ...players.map((p) => p.minutes || 0)), [players]);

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
      sharePct: total > 0 ? (groups[pos] / total) * 100 : 0,
      color: POS_COLORS[pos],
    }));
  }, [wagePlayers]);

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

  const contractExpiry = useMemo(() => {
    const map = new Map<string, { year: string; players: number }>();
    for (const p of wagePlayers) {
      const match = p.contractUntil?.trim().match(/\d{4}/);
      const yr = match ? match[0] : tr(lang, "Unknown", "ไม่ระบุ");
      const entry = map.get(yr) || { year: yr, players: 0 };
      entry.players += 1;
      map.set(yr, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.year.localeCompare(b.year));
  }, [lang, wagePlayers]);

  const clubHex = dossier?.club?.color || "#cc2a1e";
  const isPer90 = statMode === "per90";

  const squadCols = useMemo<Col<SquadPlayerRow>[]>(
    () => [
      { k: "pos", h: tr(lang, "Pos", "ตำแหน่ง"), v: (p) => normalizePosGroup(p.position) },
      { k: "age", h: tr(lang, "Age", "อายุ"), v: (p) => p.age, f: (p) => formatInt(p.age) },
      { k: "apps", h: "Apps", v: (p) => p.appearances, f: (p) => formatInt(p.appearances) },
      { k: "starts", h: "Starts", v: (p) => p.starts, f: (p) => formatInt(p.starts) },
      {
        k: "min",
        h: "Min",
        best: true,
        v: (p) => p.minutes,
        f: (p) => (
          <span className="dx-minbar" style={{ "--v": (p.minutes || 0) / maxMin } as React.CSSProperties}>
            {formatInt(p.minutes)}
          </span>
        ),
      },
      {
        k: "gls",
        h: isPer90 ? "Gls/90" : "Gls",
        best: true,
        v: (p) => (isPer90 ? per90Val(p.goals, p.minutes) : p.goals),
        f: (p) => (isPer90 ? formatDecimal(per90Val(p.goals, p.minutes)) : formatInt(p.goals)),
      },
      {
        k: "ast",
        h: isPer90 ? "Ast/90" : "Ast",
        best: true,
        v: (p) => (isPer90 ? per90Val(p.assists, p.minutes) : p.assists),
        f: (p) => (isPer90 ? formatDecimal(per90Val(p.assists, p.minutes)) : formatInt(p.assists)),
      },
      {
        k: "ga",
        h: isPer90 ? "G+A/90" : "G+A",
        best: true,
        v: (p) => (isPer90 ? per90Val(p.goals + p.assists, p.minutes) : p.goals + p.assists),
        f: (p) =>
          isPer90
            ? formatDecimal(per90Val(p.goals + p.assists, p.minutes))
            : formatInt(p.goals + p.assists),
      },
      {
        k: "xg",
        h: isPer90 ? "xG/90" : "xG",
        dec: 2,
        v: (p) =>
          isPer90
            ? p.xg != null && p.minutes > 0
              ? (p.xg / p.minutes) * 90
              : null
            : p.xg,
      },
      {
        k: "xa",
        h: isPer90 ? "xA/90" : "xA",
        dec: 2,
        v: (p) =>
          isPer90
            ? p.xa != null && p.minutes > 0
              ? (p.xa / p.minutes) * 90
              : null
            : p.xa,
      },
      { k: "sh90", h: "Sh/90", dec: 2, v: (p) => p.shotsPer90 },
      { k: "kp90", h: "KP/90", dec: 2, v: (p) => p.keyPassesPer90 },
      { k: "pass", h: "Pass%", v: (p) => p.passPct, f: (p) => formatPercent(p.passPct) },
      {
        k: "cards",
        h: "YC/RC",
        v: (p) => (p.yellowCards ?? 0) + (p.redCards ?? 0) * 3,
        f: (p) => `${formatInt(p.yellowCards ?? 0)} / ${formatInt(p.redCards ?? 0)}`,
      },
      {
        k: "cmp",
        h: tr(lang, "Compare", "เทียบ"),
        v: () => null,
        f: (p) => (
          <Link
            prefetch={false}
            href={`/players-compare/?player=${encodeURIComponent(p.id)}&name=${encodeURIComponent(p.name)}&sa=${encodeURIComponent(selectedSeason)}&sb=${encodeURIComponent(selectedSeason)}`}
            className="dx-link"
            title={tr(lang, `Compare ${p.name}`, `เปรียบเทียบ ${p.name}`)}
          >
            {tr(lang, "Compare", "เทียบ")}
          </Link>
        ),
      },
    ],
    [isPer90, lang, maxMin, selectedSeason]
  );

  const wageCols = useMemo<Col<SquadPlayerRow>[]>(
    () => [
      { k: "pos", h: tr(lang, "Pos", "ตำแหน่ง"), v: (p) => normalizePosGroup(p.position) },
      { k: "age", h: tr(lang, "Age", "อายุ"), v: (p) => p.age, f: (p) => formatInt(p.age) },
      { k: "wk", h: tr(lang, "Weekly (EUR)", "รายสัปดาห์"), v: (p) => p.weeklyWageEur, f: (p) => formatCurrencyEur(p.weeklyWageEur) },
      { k: "yr", h: tr(lang, "Annual (EUR)", "รายปี"), best: true, v: (p) => p.annualWageEur, f: (p) => formatCurrencyEur(p.annualWageEur) },
      {
        k: "share",
        h: "% Payroll",
        v: (p) => (totalAnnualWage && p.annualWageEur ? (p.annualWageEur / totalAnnualWage) * 100 : null),
        f: (p) =>
          totalAnnualWage && p.annualWageEur
            ? formatPercent((p.annualWageEur / totalAnnualWage) * 100)
            : "—",
      },
      { k: "contract", h: tr(lang, "Contract", "สัญญา"), v: (p) => p.contractUntil ?? "—" },
      { k: "src", h: tr(lang, "Source", "แหล่งข้อมูล"), left: true, v: (p) => p.wageSource || dossier?.wages?.source || null },
    ],
    [dossier?.wages?.source, lang, totalAnnualWage]
  );

  if (!dossier || players.length === 0) {
    return (
      <Missing>
        {tr(lang, "No squad data available for this club.", "ไม่มีข้อมูลขุมกำลังสำหรับสโมสรนี้")}
      </Missing>
    );
  }

  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Squad & Payroll", "ขุมกำลังและค่าเหนื่อย")}</h2>
          <Select
            label={tr(lang, "Squad Season", "ขุมกำลังฤดูกาล")}
            value={selectedSeason}
            onChange={setSelectedSeason}
            options={seasons.map((s) => ({ v: s, label: s }))}
          />
        </div>

        <Figures
          items={[
            {
              l: tr(lang, "Squad Size", "ขนาดทีม"),
              v: formatInt(players.length),
              sub:
                kpis.avgAge != null
                  ? `${tr(lang, "Avg age", "อายุเฉลี่ย")} ${formatDecimal(kpis.avgAge)}`
                  : "—",
            },
            {
              l: tr(lang, "Top Scorer", "ดาวซัลโวทีม"),
              v: kpis.topScorer ? `${formatInt(kpis.topScorer.goals)}G` : "—",
              sub: kpis.topScorer ? `${kpis.topScorer.name} · ${formatDecimal(per90Val(kpis.topScorer.goals, kpis.topScorer.minutes))} / 90` : "—",
            },
            {
              l: tr(lang, "Top Assister", "จอมแอสซิสต์"),
              v: kpis.topAssister ? `${formatInt(kpis.topAssister.assists)}A` : "—",
              sub: kpis.topAssister ? `${kpis.topAssister.name} · ${formatDecimal(per90Val(kpis.topAssister.assists, kpis.topAssister.minutes))} / 90` : "—",
            },
            {
              l: tr(lang, "Annual Wage Bill", "งบค่าเหนื่อยรายปี"),
              v: hasWageData ? formatCurrencyEur(totalAnnualWage) : "—",
              sub: hasWageData
                ? kpis.topEarner
                  ? `${tr(lang, "Top", "สูงสุด")}: ${kpis.topEarner.name}`
                  : "—"
                : tr(lang, "Wage data not available", "ยังไม่มีข้อมูลค่าเหนื่อย"),
            },
          ]}
        />
      </section>

      {/* Squad Performance Table */}
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Squad Performance", "ผลงานนักเตะในทีม")}</h2>
          <Tabs
            label={tr(lang, "Stat mode", "รูปแบบสถิติ")}
            value={statMode}
            onChange={setStatMode}
            options={[
              { v: "totals", label: tr(lang, "Totals", "ยอดรวม") },
              { v: "per90", label: tr(lang, "Per 90", "ต่อ 90 นาที") },
            ]}
          />
        </div>

        <div className="dx-ctrls">
          <Pills
            label={tr(lang, "Position", "ตำแหน่ง")}
            value={posFilter}
            onChange={setPosFilter}
            options={[
              { v: "ALL", label: tr(lang, "All", "ทั้งหมด") },
              { v: "GK", label: "GK" },
              { v: "DF", label: "DF" },
              { v: "MF", label: "MF" },
              { v: "FW", label: "FW" },
            ]}
          />
          <SearchBox
            value={search}
            onChange={setSearch}
            label={tr(lang, "Filter player or role", "ค้นหาชื่อนักเตะ")}
          />
        </div>

        <DataTable
          rows={filteredPlayers}
          cols={squadCols}
          id={(p) => `${p.name}-${p.position}`}
          head={tr(lang, "Player", "นักเตะ")}
          initial={{ k: "min", dir: 1 }}
          name={(p) => (
            <span>
              <b>{p.name}</b>
              {p.role && (
                <>
                  {" "}
                  <small>{p.role}</small>
                </>
              )}
            </span>
          )}
        />
      </section>

      {/* Squad Age Profile & Wage Breakdown */}
      <section className="dx-grid2">
        <Figure
          title={tr(lang, "Squad Age Profile", "โครงสร้างอายุของขุมกำลัง")}
          file={`${slug}-squad-age`}
          labels
        >
          {(labels) => (
            <BarChart
              name="Squad Age Profile"
              x={ageProfile.map((b) => b.label)}
              labels={labels}
              series={[
                {
                  k: "cnt",
                  name: tr(lang, "Players", "นักเตะ"),
                  color: clubHex,
                  v: ageProfile.map((b) => b.count),
                },
              ]}
              show={(v) => formatInt(v)}
            />
          )}
        </Figure>

        <Figure
          title={tr(lang, "Wage Bill by Position", "งบค่าเหนื่อยแยกตามตำแหน่ง")}
          file={`${slug}-squad-wages`}
          tools={hasWageData}
        >
          {hasWageData ? (
            <HBars
              items={wageByPosition.map((g) => ({
                k: g.pos,
                name: g.pos,
                v: g.annualEur,
                color: g.color,
                show: `${formatCurrencyEur(g.annualEur)} (${formatPercent(g.sharePct)})`,
              }))}
            />
          ) : (
            <Missing>
              {tr(
                lang,
                "Wage data not available for this club season.",
                "ยังไม่มีข้อมูลค่าเหนื่อยสำหรับสโมสรในฤดูกาลนี้"
              )}
            </Missing>
          )}
        </Figure>
      </section>

      {hasContractData && (
        <Figure
          title={tr(lang, "Contracts by Expiry Year", "สัญญาหมดอายุแยกตามปี")}
          file={`${slug}-squad-contracts`}
          labels
        >
          {(labels) => (
            <BarChart
              name="Contract Expiry"
              x={contractExpiry.map((c) => c.year)}
              labels={labels}
              series={[
                {
                  k: "players",
                  name: tr(lang, "Players", "นักเตะ"),
                  color: clubHex,
                  v: contractExpiry.map((c) => c.players),
                },
              ]}
              show={(v) => formatInt(v)}
            />
          )}
        </Figure>
      )}

      {/* Wage Bill Table */}
      <section>
        <h2>{tr(lang, "Wage Bill Breakdown", "รายละเอียดค่าเหนื่อยนักเตะ")}</h2>
        {!hasWageData && (
          <p className="dx-note">
            {tr(
              lang,
              "Wage data not available yet — figures display '—' until verified payroll data is published.",
              "ยังไม่มีข้อมูลค่าเหนื่อย — ระบบแสดง '—' จนกว่าจะมีข้อมูลที่ยืนยันแล้ว"
            )}
          </p>
        )}
        <DataTable
          rows={wagePlayers}
          cols={wageCols}
          id={(p) => `wage-${p.name}-${p.position}`}
          head={tr(lang, "Player", "นักเตะ")}
          name={(p) => p.name}
        />
      </section>
    </>
  );
}
