"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { ChartFrame } from "@/components/ChartFrame";
import { fetchPlayersCompare } from "@/lib/data";
import { formatDecimal, formatInt, formatPercent } from "@/lib/format";
import {
  findSamePlayer,
  findStatisticalTwins,
  sharedAxes,
  totalFromPer90,
  type AxisPercentiles,
  type DerivedPlayerProfile,
} from "./playerMetrics";
import type { PlayerCompareRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface PlayerAnalyticsSectionsProps {
  lang: Lang;
  profileA: DerivedPlayerProfile;
  profileB: DerivedPlayerProfile;
  allProfiles: DerivedPlayerProfile[];
  pctA: AxisPercentiles;
  pctB: AxisPercentiles;
  per90Mode: boolean;
  onCompareTwin: (playerId: string) => void;
}

type ScatterView = "scoring_creativity" | "ga_mins" | "shots_conv" | "prog_pass" | "def_mins";
type TugCategory = "all" | "scoring" | "creativity" | "progression" | "defense";

const COLOR_A = "#ff4b44";
const COLOR_B = "#2563eb";
const TRAJECTORY_SEASONS = ["2024-2025", "2025-2026", "2026-2027"] as const;

const sumOrNull = (a: number | null, b: number | null) =>
  a == null || b == null ? null : a + b;

export function PlayerAnalyticsSections({
  lang,
  profileA,
  profileB,
  allProfiles,
  pctA,
  pctB,
  per90Mode,
  onCompareTwin,
}: PlayerAnalyticsSectionsProps) {
  const [scatterView, setScatterView] = useState<ScatterView>("scoring_creativity");
  const [tugCategory, setTugCategory] = useState<TugCategory>("all");

  // 1. Automated Scouting Summary ("Where the Matchup is Won")
  const scoutingSummary = useMemo(() => {
    const diffs = sharedAxes(pctA, pctB).map((d) => ({ ...d, diff: d.a - d.b }));
    const aWins = diffs
      .filter((d) => d.diff > 4)
      .sort((a, b) => b.diff - a.diff);
    const bWins = diffs
      .filter((d) => d.diff < -4)
      .sort((a, b) => a.diff - b.diff);
    const avgA =
      diffs.reduce((s, d) => s + d.a, 0) / Math.max(diffs.length, 1);
    const avgB =
      diffs.reduce((s, d) => s + d.b, 0) / Math.max(diffs.length, 1);

    return { aWins, bWins, avgA, avgB };
  }, [pctA, pctB]);

  // 2. Peer scatter views; a view without source data is not offered
  const scatterViews = useMemo(() => {
    const configs: Record<
      ScatterView,
      {
        labelEn: string;
        labelTh: string;
        xEn: string;
        xTh: string;
        yEn: string;
        yTh: string;
        getX: (p: DerivedPlayerProfile) => number | null;
        getY: (p: DerivedPlayerProfile) => number | null;
      }
    > = {
      scoring_creativity: {
        labelEn: "Scoring vs Creativity",
        labelTh: "ทำประตู vs สร้างสรรค์",
        xEn: "Goals / 90",
        xTh: "ประตู / 90",
        yEn: "Assists / 90",
        yTh: "แอสซิสต์ / 90",
        getX: (p) => p.player.per90.goals,
        getY: (p) => p.player.per90.assists,
      },
      ga_mins: {
        labelEn: "Goal Output vs Minutes",
        labelTh: "มีส่วนร่วมประตู vs นาทีลงสนาม",
        xEn: "Minutes Played",
        xTh: "นาทีลงสนาม",
        yEn: "G+A / 90",
        yTh: "G+A / 90",
        getX: (p) => p.player.minutes,
        getY: (p) => p.gaPer90,
      },
      shots_conv: {
        labelEn: "Shots vs Conversion",
        labelTh: "ปริมาณยิง vs ความคม",
        xEn: "Shots / 90",
        xTh: "ยิง / 90",
        yEn: "Goals / Shot %",
        yTh: "เปลี่ยนโอกาสเป็นประตู %",
        getX: (p) => p.player.per90.shots,
        getY: (p) => p.goalsPerShotPct,
      },
      prog_pass: {
        labelEn: "Progression vs Passing",
        labelTh: "พาบอลขึ้นหน้า vs แม่นยำจ่าย",
        xEn: "Prog. Passes + Carries / 90",
        xTh: "จ่าย+พาบอลขึ้นหน้า / 90",
        yEn: "Pass Accuracy %",
        yTh: "ความแม่นยำการจ่าย %",
        getX: (p) =>
          sumOrNull(p.player.per90.progressivePasses, p.player.per90.progressiveCarries),
        getY: (p) => p.player.per90.passPct,
      },
      def_mins: {
        labelEn: "Defensive Work vs Minutes",
        labelTh: "เกมรับ vs นาทีลงสนาม",
        xEn: "Minutes Played",
        xTh: "นาทีลงสนาม",
        yEn: "Tackles + Int / 90",
        yTh: "เข้าปะทะ+ตัดบอล / 90",
        getX: (p) => p.player.minutes,
        getY: (p) => sumOrNull(p.player.per90.tackles, p.player.per90.interceptions),
      },
    };
    const hasData = (id: ScatterView) =>
      allProfiles.some(
        (p) => configs[id].getX(p) != null && configs[id].getY(p) != null
      );
    const available = (Object.keys(configs) as ScatterView[]).filter(hasData);
    return { configs, available };
  }, [allProfiles]);
  const activeScatter = scatterViews.available.includes(scatterView)
    ? scatterView
    : "scoring_creativity";
  const scatterConfig = scatterViews.configs[activeScatter];

  const scatterData = useMemo(() => {
    const pts = allProfiles
      .filter((p) => p.player.position !== "GK")
      .flatMap((p) => {
        const x = scatterConfig.getX(p);
        const y = scatterConfig.getY(p);
        return x == null || y == null
          ? []
          : [{ id: p.player.id, name: p.player.name, x, y }];
      });
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 1;
    const minY = ys.length ? Math.min(...ys) : 0;
    const maxY = ys.length ? Math.max(...ys) : 1;
    return {
      pts,
      minX: Math.max(0, minX - (maxX - minX) * 0.08),
      maxX: maxX + Math.max((maxX - minX) * 0.08, 0.2),
      minY: Math.max(0, minY - (maxY - minY) * 0.08),
      maxY: maxY + Math.max((maxY - minY) * 0.08, 0.2),
    };
  }, [allProfiles, scatterConfig]);

  // 3. Tug-of-War Metrics (5 category filters)
  const tugMetrics = useMemo(() => {
    const pA = profileA.player;
    const pB = profileB.player;

    const rows: Array<{
      id: string;
      cat: Exclude<TugCategory, "all">;
      labelEn: string;
      labelTh: string;
      valA: number | null;
      valB: number | null;
      fmt: (v: number | null | undefined) => string;
    }> = [
      {
        id: "goals",
        cat: "scoring",
        labelEn: per90Mode ? "Goals / 90" : "Total Goals",
        labelTh: per90Mode ? "ประตู / 90" : "ประตูรวม",
        valA: per90Mode ? pA.per90.goals : pA.goals,
        valB: per90Mode ? pB.per90.goals : pB.goals,
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "xg",
        cat: "scoring",
        labelEn: per90Mode ? "xG / 90" : "Total xG",
        labelTh: per90Mode ? "xG / 90" : "xG รวม",
        valA: per90Mode ? pA.per90.xg : (pA.xg ?? null),
        valB: per90Mode ? pB.per90.xg : (pB.xg ?? null),
        fmt: formatDecimal,
      },
      {
        id: "shots",
        cat: "scoring",
        labelEn: per90Mode ? "Shots / 90" : "Total Shots",
        labelTh: per90Mode ? "ยิง / 90" : "ยิงทั้งหมด",
        valA: per90Mode ? pA.per90.shots : profileA.shotsTotal,
        valB: per90Mode ? pB.per90.shots : profileB.shotsTotal,
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "shotAcc",
        cat: "scoring",
        labelEn: "Shot Accuracy %",
        labelTh: "ความแม่นยำยิง %",
        valA: profileA.shotAccuracyPct,
        valB: profileB.shotAccuracyPct,
        fmt: formatPercent,
      },
      {
        id: "assists",
        cat: "creativity",
        labelEn: per90Mode ? "Assists / 90" : "Total Assists",
        labelTh: per90Mode ? "แอสซิสต์ / 90" : "แอสซิสต์รวม",
        valA: per90Mode ? pA.per90.assists : pA.assists,
        valB: per90Mode ? pB.per90.assists : pB.assists,
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "xa",
        cat: "creativity",
        labelEn: per90Mode ? "xA / 90" : "Total xA",
        labelTh: per90Mode ? "xA / 90" : "xA รวม",
        valA: per90Mode ? pA.per90.xa : (pA.xa ?? null),
        valB: per90Mode ? pB.per90.xa : (pB.xa ?? null),
        fmt: formatDecimal,
      },
      {
        id: "kp",
        cat: "creativity",
        labelEn: per90Mode ? "Key Passes / 90" : "Total Key Passes",
        labelTh: per90Mode ? "คีย์พาส / 90" : "คีย์พาสรวม",
        valA: per90Mode ? pA.per90.keyPasses : totalFromPer90(pA.per90.keyPasses, pA.minutes),
        valB: per90Mode ? pB.per90.keyPasses : totalFromPer90(pB.per90.keyPasses, pB.minutes),
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "progPass",
        cat: "progression",
        labelEn: per90Mode ? "Progressive Passes / 90" : "Prog. Passes",
        labelTh: per90Mode ? "จ่ายบอลขึ้นหน้า / 90" : "จ่ายบอลขึ้นหน้ารวม",
        valA: per90Mode ? pA.per90.progressivePasses : totalFromPer90(pA.per90.progressivePasses, pA.minutes),
        valB: per90Mode ? pB.per90.progressivePasses : totalFromPer90(pB.per90.progressivePasses, pB.minutes),
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "progCarries",
        cat: "progression",
        labelEn: per90Mode ? "Progressive Carries / 90" : "Prog. Carries",
        labelTh: per90Mode ? "พาบอลขึ้นหน้า / 90" : "พาบอลขึ้นหน้ารวม",
        valA: per90Mode ? pA.per90.progressiveCarries : totalFromPer90(pA.per90.progressiveCarries, pA.minutes),
        valB: per90Mode ? pB.per90.progressiveCarries : totalFromPer90(pB.per90.progressiveCarries, pB.minutes),
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "passPct",
        cat: "progression",
        labelEn: "Pass Completion %",
        labelTh: "จ่ายบอลสำเร็จ %",
        valA: pA.per90.passPct,
        valB: pB.per90.passPct,
        fmt: formatPercent,
      },
      {
        id: "tackles",
        cat: "defense",
        labelEn: per90Mode ? "Tackles / 90" : "Total Tackles",
        labelTh: per90Mode ? "เข้าปะทะ / 90" : "เข้าปะทะรวม",
        valA: per90Mode ? pA.per90.tackles : totalFromPer90(pA.per90.tackles, pA.minutes),
        valB: per90Mode ? pB.per90.tackles : totalFromPer90(pB.per90.tackles, pB.minutes),
        fmt: per90Mode ? formatDecimal : formatInt,
      },
      {
        id: "interceptions",
        cat: "defense",
        labelEn: per90Mode ? "Interceptions / 90" : "Total Interceptions",
        labelTh: per90Mode ? "ตัดบอล / 90" : "ตัดบอลรวม",
        valA: per90Mode ? pA.per90.interceptions : totalFromPer90(pA.per90.interceptions, pA.minutes),
        valB: per90Mode ? pB.per90.interceptions : totalFromPer90(pB.per90.interceptions, pB.minutes),
        fmt: per90Mode ? formatDecimal : formatInt,
      },
    ];

    if (tugCategory === "all") return rows;
    return rows.filter((r) => r.cat === tugCategory);
  }, [profileA, profileB, per90Mode, tugCategory]);

  // 4. Multi-Season Trajectory (published G+A/90 per season; gaps stay gaps)
  const [seasonPools, setSeasonPools] = useState<(PlayerCompareRow[] | null)[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      TRAJECTORY_SEASONS.map((s) =>
        fetchPlayersCompare(s).then((d) => d.players, () => null)
      )
    ).then((pools) => {
      if (!cancelled) setSeasonPools(pools);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const trajectoryData = useMemo(() => {
    const makeSeries = (p: DerivedPlayerProfile) =>
      TRAJECTORY_SEASONS.map((_, i) => {
        const row = findSamePlayer(p.player, seasonPools?.[i] ?? []);
        return row ? row.per90.goals + row.per90.assists : null;
      });
    const sA = makeSeries(profileA);
    const sB = makeSeries(profileB);
    const maxV = Math.max(...sA.map((v) => v ?? 0), ...sB.map((v) => v ?? 0), 0.5) * 1.15;
    return { sA, sB, maxV, hasGap: [...sA, ...sB].some((v) => v == null) };
  }, [profileA, profileB, seasonPools]);

  // 5. Statistical Twins for Player A
  const twinsA = useMemo(
    () => findStatisticalTwins(profileA, allProfiles, profileB.player.id, 5),
    [profileA, allProfiles, profileB.player.id]
  );

  return (
    <div className="space-y-6">
      {/* Where the Matchup is Won (Automated Scouting Summary) */}
      <section className="card-surface p-5">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles size={16} className="text-[var(--brand-text)]" />
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            {lang === "th"
              ? "จุดชี้ขาดของคู่นี้ (Where the Matchup is Won)"
              : "Where the Matchup is Won"}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Player A Edge */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              borderTop: `3px solid ${COLOR_A}`,
            }}
          >
            <div className="text-xs font-bold" style={{ color: COLOR_A }}>
              {profileA.player.name} — {lang === "th" ? "ความได้เปรียบหลัก" : "Primary Advantages"}
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
              {scoutingSummary.aWins.slice(0, 4).map((w) => (
                <li key={w.axis.key} className="flex items-center justify-between gap-2">
                  <span>{lang === "th" ? w.axis.labelTh : w.axis.labelEn}</span>
                  <span className="font-bold tabular-nums text-[var(--text)]">
                    {formatInt(w.a)} vs {formatInt(w.b)} pct
                  </span>
                </li>
              ))}
              {scoutingSummary.aWins.length === 0 && (
                <li>
                  {lang === "th"
                    ? "สถิติสูสีกันมากในเกือบทุกแกน"
                    : "Matched evenly across primary percentile axes."}
                </li>
              )}
            </ul>
          </div>

          {/* Player B Edge */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              borderTop: `3px solid ${COLOR_B}`,
            }}
          >
            <div className="text-xs font-bold" style={{ color: COLOR_B }}>
              {profileB.player.name} — {lang === "th" ? "ความได้เปรียบหลัก" : "Primary Advantages"}
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
              {scoutingSummary.bWins.slice(0, 4).map((w) => (
                <li key={w.axis.key} className="flex items-center justify-between gap-2">
                  <span>{lang === "th" ? w.axis.labelTh : w.axis.labelEn}</span>
                  <span className="font-bold tabular-nums text-[var(--text)]">
                    {formatInt(w.b)} vs {formatInt(w.a)} pct
                  </span>
                </li>
              ))}
              {scoutingSummary.bWins.length === 0 && (
                <li>
                  {lang === "th"
                    ? "สถิติสูสีกันมากในเกือบทุกแกน"
                    : "Matched evenly across primary percentile axes."}
                </li>
              )}
            </ul>
          </div>

          {/* Tactical Verdict */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              borderTop: "3px solid var(--success)",
            }}
          >
            <div className="text-xs font-bold text-[var(--success-text)]">
              {lang === "th" ? "บทสรุปแมวมอง (Scouting Verdict)" : "Scouting Verdict"}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {scoutingSummary.avgA >= scoutingSummary.avgB
                ? lang === "th"
                  ? `${profileA.player.name} มีค่าเฉลี่ยเปอร์เซ็นไทล์รวมสูงกว่า (${formatDecimal(scoutingSummary.avgA)} เทียบกับ ${formatDecimal(scoutingSummary.avgB)}) โดยเด่นชัดเรื่อง ${scoutingSummary.aWins[0]?.axis.labelTh ?? "ภาพรวมเกมรุก"} ขณะที่ ${profileB.player.name} ตอบโต้ได้ดีในมิติ ${scoutingSummary.bWins[0]?.axis.labelTh ?? "การมีส่วนร่วมกับเกม"}`
                  : `${profileA.player.name} holds the broader overall percentile edge (${formatDecimal(scoutingSummary.avgA)} vs ${formatDecimal(scoutingSummary.avgB)}), driven by ${scoutingSummary.aWins[0]?.axis.labelEn ?? "overall production"}, while ${profileB.player.name} counters best in ${scoutingSummary.bWins[0]?.axis.labelEn ?? "all-round involvement"}.`
                : lang === "th"
                  ? `${profileB.player.name} มีค่าเฉลี่ยเปอร์เซ็นไทล์รวมสูงกว่า (${formatDecimal(scoutingSummary.avgB)} เทียบกับ ${formatDecimal(scoutingSummary.avgA)}) โดยเด่นชัดเรื่อง ${scoutingSummary.bWins[0]?.axis.labelTh ?? "ภาพรวมเกมรุก"} ขณะที่ ${profileA.player.name} ตอบโต้ได้ดีในมิติ ${scoutingSummary.aWins[0]?.axis.labelTh ?? "การมีส่วนร่วมกับเกม"}`
                  : `${profileB.player.name} holds the broader overall percentile edge (${formatDecimal(scoutingSummary.avgB)} vs ${formatDecimal(scoutingSummary.avgA)}), driven by ${scoutingSummary.bWins[0]?.axis.labelEn ?? "overall production"}, while ${profileA.player.name} counters best in ${scoutingSummary.aWins[0]?.axis.labelEn ?? "all-round involvement"}.`}
            </p>
          </div>
        </div>
      </section>

      {/* Output & Shot Funnel + Peer Scatter */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Output & Shot Funnel */}
        <div className="lg:col-span-5">
          <ChartFrame
            title={lang === "th" ? "กรวยการเปลี่ยนโอกาสยิงเป็นประตู" : "Output & Shot Funnel"}
            subtitle={
              lang === "th"
                ? "โอกาสยิง → ยิงเข้ากรอบ → ประตู (ต่อ 90 นาที หรือ ยอดรวม)"
                : "Shots → On Target → Goals conversion comparison"
            }
            exportName="laliga-player-shot-funnel"
            minHeight={310}
          >
            <div className="space-y-4">
              {[
                {
                  labelEn: "Shots",
                  labelTh: "โอกาสยิง",
                  a: per90Mode ? profileA.player.per90.shots : profileA.shotsTotal,
                  b: per90Mode ? profileB.player.per90.shots : profileB.shotsTotal,
                  fmt: per90Mode ? formatDecimal : formatInt,
                },
                {
                  labelEn: "On Target (SoT)",
                  labelTh: "ยิงเข้ากรอบ",
                  a: per90Mode ? profileA.sotPer90 : profileA.sotTotal,
                  b: per90Mode ? profileB.sotPer90 : profileB.sotTotal,
                  fmt: per90Mode ? formatDecimal : formatInt,
                },
                {
                  labelEn: "Goals",
                  labelTh: "ประตู",
                  a: per90Mode ? profileA.player.per90.goals : profileA.player.goals,
                  b: per90Mode ? profileB.player.per90.goals : profileB.player.goals,
                  fmt: per90Mode ? formatDecimal : formatInt,
                },
                {
                  labelEn: "Shot Accuracy %",
                  labelTh: "ความแม่นยำ %",
                  a: profileA.shotAccuracyPct,
                  b: profileB.shotAccuracyPct,
                  fmt: formatPercent,
                },
                {
                  labelEn: "Conversion (G/Shot %)",
                  labelTh: "เปลี่ยนเป็นประตู %",
                  a: profileA.goalsPerShotPct,
                  b: profileB.goalsPerShotPct,
                  fmt: formatPercent,
                },
              ].map((stage) => {
                const max = Math.max(stage.a ?? 0, stage.b ?? 0, 0.01);
                return (
                  <div key={stage.labelEn} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="tabular-nums" style={{ color: COLOR_A }}>
                        {stage.fmt(stage.a)}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {lang === "th" ? stage.labelTh : stage.labelEn}
                      </span>
                      <span className="tabular-nums" style={{ color: COLOR_B }}>
                        {stage.fmt(stage.b)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="flex justify-end rounded-l-full bg-[var(--bg-secondary)]">
                        <div
                          className="h-2.5 rounded-l-full"
                          style={{
                            width: `${((stage.a ?? 0) / max) * 100}%`,
                            backgroundColor: COLOR_A,
                          }}
                        />
                      </div>
                      <div className="rounded-r-full bg-[var(--bg-secondary)]">
                        <div
                          className="h-2.5 rounded-r-full"
                          style={{
                            width: `${((stage.b ?? 0) / max) * 100}%`,
                            backgroundColor: COLOR_B,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              {(profileA.shotsTotal == null || profileB.shotsTotal == null) && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  {lang === "th"
                    ? "ยังไม่มีข้อมูลการยิงของนักเตะจากแหล่งข้อมูล จึงแสดงเฉพาะประตู"
                    : "Player shot data is not available from the source, so only goals are shown."}
                </p>
              )}
            </div>
          </ChartFrame>
        </div>

        {/* Where They Sit Against the League (4-view SVG Peer Scatter) */}
        <div className="lg:col-span-7">
          <ChartFrame
            title={
              lang === "th"
                ? "ตำแหน่งของทั้งสองคนเทียบทั้งลาลีกา"
                : "Where They Sit Against the League"
            }
            subtitle={lang === "th" ? scatterConfig.labelTh : scatterConfig.labelEn}
            exportName={`laliga-player-scatter-${activeScatter}`}
            minHeight={310}
            actions={
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "scoring_creativity", en: "Score/Create", th: "ยิง/สร้าง" },
                    { id: "ga_mins", en: "G+A/Mins", th: "G+A/นาที" },
                    { id: "shots_conv", en: "Shots/Conv", th: "ยิง/คม" },
                    { id: "prog_pass", en: "Prog/Pass", th: "พาบอล/จ่าย" },
                    { id: "def_mins", en: "Def/Mins", th: "รับ/นาที" },
                  ] as const
                ).filter((v) => scatterViews.available.includes(v.id)).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setScatterView(v.id)}
                    className="rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                    style={
                      activeScatter === v.id
                        ? {
                            backgroundColor: "var(--brand-fill)",
                            borderColor: "var(--brand)",
                            color: "#ffffff",
                          }
                        : {
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border)",
                            color: "var(--text-muted)",
                          }
                    }
                  >
                    {lang === "th" ? v.th : v.en}
                  </button>
                ))}
              </div>
            }
          >
            <svg viewBox="0 0 560 280" className="h-auto w-full select-none">
              <rect x={48} y={14} width={492} height={224} fill="none" stroke="var(--border)" />
              <text
                x={294}
                y={266}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--text-secondary)"
              >
                {lang === "th" ? scatterConfig.xTh : scatterConfig.xEn}
              </text>
              <text
                x={14}
                y={126}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fill="var(--text-secondary)"
                transform="rotate(-90 14 126)"
              >
                {lang === "th" ? scatterConfig.yTh : scatterConfig.yEn}
              </text>

              {scatterData.pts.map((pt) => {
                const isA = pt.id === profileA.player.id;
                const isB = pt.id === profileB.player.id;
                const cx =
                  48 +
                  ((pt.x - scatterData.minX) /
                    Math.max(scatterData.maxX - scatterData.minX, 0.01)) *
                    492;
                const cy =
                  238 -
                  ((pt.y - scatterData.minY) /
                    Math.max(scatterData.maxY - scatterData.minY, 0.01)) *
                    224;
                if (isA || isB) return null;
                return (
                  <circle
                    key={pt.id}
                    cx={cx}
                    cy={cy}
                    r={3.2}
                    fill="var(--chart-neutral)"
                    opacity={0.45}
                  />
                );
              })}

              {[
                { p: profileA, color: COLOR_A },
                { p: profileB, color: COLOR_B },
              ].map(({ p, color }) => {
                const x = scatterConfig.getX(p);
                const y = scatterConfig.getY(p);
                if (x == null || y == null) return null;
                const cx =
                  48 +
                  ((x - scatterData.minX) /
                    Math.max(scatterData.maxX - scatterData.minX, 0.01)) *
                    492;
                const cy =
                  238 -
                  ((y - scatterData.minY) /
                    Math.max(scatterData.maxY - scatterData.minY, 0.01)) *
                    224;
                return (
                  <g key={p.player.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={7}
                      fill={color}
                      stroke="var(--surface)"
                      strokeWidth={2}
                    />
                    <text
                      x={cx}
                      y={cy - 11}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={700}
                      fill={color}
                    >
                      {p.player.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </ChartFrame>
        </div>
      </div>

      {/* Head-to-Head Metric Tug-of-War (5 category filters) */}
      <section className="card-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              {lang === "th"
                ? "ชักเย่อสถิติตัวต่อตัว (Metric Tug-of-War)"
                : "Head-to-Head Metric Tug-of-War"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "เทียบสัดส่วนเหนือกว่าในแต่ละตัวชี้วัดแยก 5 หมวด"
                : "Direct head-to-head balance across 5 statistical categories"}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", en: "All", th: "ทั้งหมด" },
                { id: "scoring", en: "Scoring", th: "ทำประตู" },
                { id: "creativity", en: "Creativity", th: "สร้างโอกาส" },
                { id: "progression", en: "Progression", th: "ขึ้นเกม" },
                { id: "defense", en: "Defense", th: "เกมรับ" },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setTugCategory(cat.id)}
                className="rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer"
                style={
                  tugCategory === cat.id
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
                {lang === "th" ? cat.th : cat.en}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {tugMetrics.map((m) => {
            const hasBoth = m.valA != null && m.valB != null;
            const numA = m.valA ?? 0;
            const numB = m.valB ?? 0;
            const sum = Math.max(numA + numB, 0.001);
            const shareA = hasBoth ? (numA / sum) * 100 : 50;
            const shareB = 100 - shareA;
            const aLeads = hasBoth && numA > numB;
            const bLeads = hasBoth && numB > numA;
            return (
              <div key={m.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`w-20 tabular-nums ${aLeads ? "font-bold" : "text-[var(--text-secondary)]"}`}
                    style={aLeads ? { color: COLOR_A } : undefined}
                  >
                    {m.fmt(m.valA)}
                  </span>
                  <span className="font-semibold text-[var(--text)]">
                    {lang === "th" ? m.labelTh : m.labelEn}
                  </span>
                  <span
                    className={`w-20 text-right tabular-nums ${bLeads ? "font-bold" : "text-[var(--text-secondary)]"}`}
                    style={bLeads ? { color: COLOR_B } : undefined}
                  >
                    {m.fmt(m.valB)}
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                  {hasBoth ? (
                    <>
                      <div
                        style={{
                          width: `${shareA}%`,
                          backgroundColor: COLOR_A,
                          opacity: aLeads ? 1 : 0.45,
                        }}
                      />
                      <div
                        style={{
                          width: `${shareB}%`,
                          backgroundColor: COLOR_B,
                          opacity: bLeads ? 1 : 0.45,
                        }}
                      />
                    </>
                  ) : (
                    <div
                      className="w-full"
                      style={{ backgroundColor: "var(--border)" }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Multi-Season Trajectory + Most Similar Players (Statistical Twins) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChartFrame
            title={
              lang === "th"
                ? "เส้นทางพัฒนาการหลายฤดูกาล (G+A / 90)"
                : "Multi-Season Trajectory (G+A / 90)"
            }
            subtitle={
              lang === "th"
                ? "การมีส่วนร่วมกับประตูต่อ 90 นาทีในแต่ละฤดูกาลที่มีข้อมูล (24/25–26/27)"
                : "Goal contributions per 90 in each covered season (24/25–26/27)"
            }
            exportName="laliga-player-trajectory"
            minHeight={240}
          >
            <svg viewBox="0 0 520 220" className="h-auto w-full">
              <rect x={44} y={16} width={452} height={164} fill="none" stroke="var(--border)" />
              {[0, 0.5, 1].map((f) => {
                const y = 180 - f * 164;
                return (
                  <g key={f}>
                    <line
                      x1={44}
                      x2={496}
                      y1={y}
                      y2={y}
                      stroke="var(--border-light)"
                      strokeDasharray="3 3"
                    />
                    <text x={38} y={y + 3} textAnchor="end" fontSize={9.5} fill="var(--text-muted)">
                      {formatDecimal(trajectoryData.maxV * f)}
                    </text>
                  </g>
                );
              })}

              {TRAJECTORY_SEASONS.map((s, idx) => (
                <text
                  key={s}
                  x={44 + (idx / (TRAJECTORY_SEASONS.length - 1)) * 452}
                  y={202}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--text-muted)"
                >
                  {`${s.slice(2, 4)}/${s.slice(7, 9)}`}
                </text>
              ))}

              {[
                { series: trajectoryData.sA, color: COLOR_A, name: profileA.player.name },
                { series: trajectoryData.sB, color: COLOR_B, name: profileB.player.name },
              ].map((line) => {
                const coords = line.series.flatMap((v, idx) => v == null ? [] : [{
                  idx,
                  x: 44 + (idx / (TRAJECTORY_SEASONS.length - 1)) * 452,
                  y: 180 - (v / trajectoryData.maxV) * 164,
                  v,
                }]);
                return (
                  <g key={line.color}>
                    {coords.slice(1).map((c, i) =>
                      c.idx - coords[i].idx === 1 ? (
                        <line
                          key={c.idx}
                          x1={coords[i].x}
                          y1={coords[i].y}
                          x2={c.x}
                          y2={c.y}
                          stroke={line.color}
                          strokeWidth={2.5}
                        />
                      ) : null
                    )}
                    {coords.map((c, i) => (
                      <circle
                        key={i}
                        cx={c.x}
                        cy={c.y}
                        r={3.5}
                        fill="var(--surface)"
                        stroke={line.color}
                        strokeWidth={2}
                      >
                        <title>{`${line.name}: ${formatDecimal(c.v)}`}</title>
                      </circle>
                    ))}
                  </g>
                );
              })}
            </svg>
            {seasonPools && trajectoryData.hasGap && (
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                {lang === "th"
                  ? "ฤดูกาลที่ไม่มีจุด คือฤดูกาลที่นักเตะไม่อยู่ในกลุ่มข้อมูลเปรียบเทียบ"
                  : "A season without a point means the player is not in that season's comparison data."}
              </p>
            )}
          </ChartFrame>
        </div>

        {/* Most Similar Players (Statistical Twins) */}
        <div className="lg:col-span-5">
          <div className="card-surface h-full p-5">
            <h3 className="font-display text-lg font-bold text-[var(--text)]">
              {lang === "th"
                ? "นักเตะสไตล์คล้ายกันที่สุด (Statistical Twins)"
                : "Most Similar Players (Statistical Twins)"}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? `ใกล้เคียงโปรไฟล์ของ ${profileA.player.name} มากที่สุดในลาลีกา`
                : `Closest statistical profiles to ${profileA.player.name} in La Liga`}
            </p>

            <div className="mt-4 space-y-2.5">
              {twinsA.map(({ profile, similarity }) => (
                <div
                  key={profile.player.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {profile.player.clubLogo && (
                      <img
                        src={profile.player.clubLogo}
                        alt=""
                        className="h-5 w-5 shrink-0 object-contain"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[var(--text)]">
                        {profile.player.name}
                      </div>
                      <div className="truncate text-[10px] text-[var(--text-muted)]">
                        {profile.player.clubName} · {profile.player.position} ·{" "}
                        {formatPercent(similarity)} {lang === "th" ? "คล้ายกัน" : "match"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCompareTwin(profile.player.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand-text)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    <span>{lang === "th" ? "เทียบเลย" : "Compare"}</span>
                    <ArrowRight size={11} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
