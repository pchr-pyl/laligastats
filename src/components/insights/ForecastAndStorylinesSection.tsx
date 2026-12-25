"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Share2 } from "lucide-react";
import { ChartFrame } from "@/components/ChartFrame";
import {
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedDecimal,
} from "@/lib/format";
import type { InsightsData, StandingsRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";

interface ForecastAndStorylinesSectionProps {
  lang: Lang;
  insights: InsightsData;
  standings: StandingsRow[];
  coverageFrom: string;
}

export function ForecastAndStorylinesSection({
  lang,
  insights,
  standings,
  coverageFrom,
}: ForecastAndStorylinesSectionProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const standingsBySlug = useMemo(() => {
    const map: Record<string, StandingsRow> = {};
    for (const s of standings) map[s.slug] = s;
    return map;
  }, [standings]);

  // Home vs Away splits sorted by home/away skew
  const homeAwaySorted = useMemo(() => {
    return [...(insights.homeAwaySplits ?? [])].sort((a, b) => b.diff - a.diff);
  }, [insights.homeAwaySplits]);

  // Projected Final Standings (38-game pace)
  const projectedRows = useMemo(() => {
    return [...(insights.projections ?? [])]
      .sort((a, b) => b.projectedPts - a.projectedPts || b.currentPts - a.currentPts)
      .map((p, idx) => {
        const st = standingsBySlug[p.slug];
        const projRank = idx + 1;
        const zone =
          projRank <= 4
            ? "ucl"
            : projRank === 5
              ? "uel"
              : projRank === 6
                ? "uecl"
                : projRank >= 18
                  ? "relegation"
                  : null;
        return {
          ...p,
          projRank,
          zone,
          mp: st?.mp ?? insights.latestMatchweek,
          ppg: st?.ppg ?? p.currentPts / Math.max(insights.latestMatchweek, 1),
        };
      });
  }, [insights.projections, standingsBySlug, insights.latestMatchweek]);

  // Efficiency Leaders (Best G+A / 90 derived from scorers + assists)
  const efficiencyLeaders = useMemo(() => {
    const map = new Map<
      string,
      {
        playerId: string;
        name: string;
        clubSlug: string;
        clubName: string;
        clubLogo?: string;
        goals: number;
        assists: number;
        minutes: number;
      }
    >();
    for (const s of insights.playerLeaders?.scorers ?? []) {
      map.set(s.playerId, {
        playerId: s.playerId,
        name: s.name,
        clubSlug: s.clubSlug,
        clubName: s.clubName,
        clubLogo: s.clubLogo,
        goals: s.value,
        assists: 0,
        minutes: s.minutes ?? 900,
      });
    }
    for (const a of insights.playerLeaders?.assists ?? []) {
      const existing = map.get(a.playerId);
      if (existing) {
        existing.assists = a.value;
        existing.minutes = Math.max(existing.minutes, a.minutes ?? 900);
      } else {
        map.set(a.playerId, {
          playerId: a.playerId,
          name: a.name,
          clubSlug: a.clubSlug,
          clubName: a.clubName,
          clubLogo: a.clubLogo,
          goals: 0,
          assists: a.value,
          minutes: a.minutes ?? 900,
        });
      }
    }
    return Array.from(map.values())
      .map((p) => ({
        ...p,
        ga: p.goals + p.assists,
        gaPer90: p.minutes > 0 ? ((p.goals + p.assists) / p.minutes) * 90 : 0,
      }))
      .sort((a, b) => b.gaPer90 - a.gaPer90)
      .slice(0, 8);
  }, [insights.playerLeaders]);

  const handleCopyCaption = async (id: string, caption: string) => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Home/Away & Forecast */}
      <section id="home-away-forecast" className="scroll-mt-24 space-y-6">
        {/* Home vs Away Dumbbell Chart */}
        <ChartFrame
          title={
            lang === "th"
              ? "แต้มต่อนัด เกมเหย้า vs เกมเยือน (Home vs Away Skew)"
              : "Home vs Away Points / Match"
          }
          subtitle={
            lang === "th"
              ? "จุดสีแดง = เกมเหย้า · จุดสีฟ้า = เกมเยือน · เรียงตามความต่าง (Skew)"
              : "Coral dot = Home PPG · Blue dot = Away PPG · Ordered by Home–Away skew"
          }
          exportName="laliga-home-away-ppg"
          minHeight={360}
        >
          <div className="mb-3 flex items-center gap-5 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[var(--brand)]" />
              {lang === "th" ? "เกมเหย้า (Home PPG)" : "Home PPG"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-[var(--info)]" />
              {lang === "th" ? "เกมเยือน (Away PPG)" : "Away PPG"}
            </span>
          </div>

          <svg
            viewBox={`0 0 740 ${Math.max(homeAwaySorted.length * 24 + 34, 240)}`}
            className="h-auto w-full"
          >
            {[0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0].map((tick) => {
              const x = 180 + (tick / 3.0) * 440;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    x2={x}
                    y1={14}
                    y2={homeAwaySorted.length * 24 + 14}
                    stroke="var(--border-light)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={x}
                    y={homeAwaySorted.length * 24 + 28}
                    textAnchor="middle"
                    fontSize={9.5}
                    fill="var(--text-muted)"
                  >
                    {formatDecimal(tick)}
                  </text>
                </g>
              );
            })}

            {homeAwaySorted.map((row, idx) => {
              const y = 24 + idx * 24;
              const hx = 180 + (Math.min(Math.max(row.homePpg, 0), 3) / 3.0) * 440;
              const ax = 180 + (Math.min(Math.max(row.awayPpg, 0), 3) / 3.0) * 440;
              return (
                <g key={row.slug}>
                  <text
                    x={170}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={10.5}
                    fontWeight={600}
                    fill="var(--text)"
                  >
                    {(lang === "th" && row.nameTh ? row.nameTh : row.name).slice(0, 20)}
                  </text>
                  <line
                    x1={Math.min(hx, ax)}
                    x2={Math.max(hx, ax)}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeWidth={3}
                  />
                  <circle cx={ax} cy={y} r={5} fill="var(--info)" />
                  <circle cx={hx} cy={y} r={5.5} fill="var(--brand)" />
                  <text
                    x={634}
                    y={y + 4}
                    fontSize={10}
                    fontWeight={700}
                    fill={row.diff >= 0 ? "var(--brand)" : "var(--info)"}
                  >
                    {formatSignedDecimal(row.diff)}
                  </text>
                  <text
                    x={682}
                    y={y + 4}
                    fontSize={9.5}
                    fill="var(--text-muted)"
                  >
                    {formatDecimal(row.homePpg)} / {formatDecimal(row.awayPpg)}
                  </text>
                </g>
              );
            })}
          </svg>
        </ChartFrame>

        {/* Projected Final Standings */}
        <div className="card-surface p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--text)]">
                {lang === "th"
                  ? "ตารางคะแนนคาดการณ์จบฤดูกาล (38 นัด)"
                  : "Projected Final Standings (38-Game Pace)"}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {lang === "th"
                  ? "คำนวณจากสปีดคะแนนปัจจุบันพร้อมโอกาสลุ้นแชมป์ พื้นที่ UCL และโซนตกชั้น"
                  : "38-match pace extrapolation with Title, UCL, and Relegation probability badges"}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
              <span
                className="rounded-full px-2 py-0.5"
                style={{ backgroundColor: "var(--success-soft)", color: "var(--success-text)" }}
              >
                UCL (1–4)
              </span>
              <span
                className="rounded-full px-2 py-0.5"
                style={{ backgroundColor: "var(--info-soft)", color: "var(--info-text)" }}
              >
                UEL (5)
              </span>
              <span
                className="rounded-full px-2 py-0.5"
                style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning-text)" }}
              >
                UECL (6)
              </span>
              <span
                className="rounded-full px-2 py-0.5"
                style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger-text)" }}
              >
                {lang === "th" ? "ตกชั้น (18–20)" : "REL (18–20)"}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-[11px] text-[var(--text-muted)]">
                  <th className="py-2 text-left">#</th>
                  <th className="py-2 text-left">{lang === "th" ? "สโมสร" : "Club"}</th>
                  <th className="py-2 text-center">{lang === "th" ? "โซน" : "Zone"}</th>
                  <th className="py-2 text-right">{lang === "th" ? "คะแนนตอนนี้" : "Curr Pts"}</th>
                  <th className="py-2 text-right">PPG</th>
                  <th className="py-2 text-right">{lang === "th" ? "คาดการณ์ 38 นัด" : "Proj Pts"}</th>
                  <th className="py-2 text-right">{lang === "th" ? "แชมป์ %" : "Title %"}</th>
                  <th className="py-2 text-right">UCL %</th>
                  <th className="py-2 text-right">{lang === "th" ? "ตกชั้น %" : "Rel %"}</th>
                </tr>
              </thead>
              <tbody>
                {projectedRows.map((row) => (
                  <tr
                    key={row.slug}
                    className="border-b last:border-b-0 hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-light)" }}
                  >
                    <td className="py-2 font-bold tabular-nums text-[var(--text-muted)]">
                      {formatInt(row.projRank)}
                    </td>
                    <td className="py-2 font-semibold text-[var(--text)]">
                      <Link
                        href={`/${row.slug}/`}
                        className="inline-flex items-center gap-2 hover:text-[var(--brand-text)]"
                      >
                        {row.logo && (
                          <img src={row.logo} alt="" className="h-4 w-4 object-contain" />
                        )}
                        <span>{lang === "th" && row.nameTh ? row.nameTh : row.name}</span>
                      </Link>
                    </td>
                    <td className="py-2 text-center">
                      {row.zone === "ucl" ? (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: "var(--success-soft)", color: "var(--success-text)" }}
                        >
                          UCL
                        </span>
                      ) : row.zone === "uel" ? (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: "var(--info-soft)", color: "var(--info-text)" }}
                        >
                          UEL
                        </span>
                      ) : row.zone === "uecl" ? (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: "var(--warning-soft)", color: "var(--warning-text)" }}
                        >
                          UECL
                        </span>
                      ) : row.zone === "relegation" ? (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger-text)" }}
                        >
                          {lang === "th" ? "ตกชั้น" : "REL"}
                        </span>
                      ) : (
                        <span className="text-[var(--text-disabled)]">—</span>
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatInt(row.currentPts)}</td>
                    <td className="py-2 text-right tabular-nums text-[var(--text-secondary)]">
                      {formatDecimal(row.ppg)}
                    </td>
                    <td className="py-2 text-right font-display text-sm font-bold tabular-nums text-[var(--text)]">
                      {formatDecimal(row.projectedPts)}
                    </td>
                    <td className="py-2 text-right tabular-nums font-semibold text-[var(--brand-text)]">
                      {formatPercent(row.titlePct)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-[var(--success-text)]">
                      {formatPercent(row.uclPct)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-[var(--danger-text)]">
                      {formatPercent(row.relegationPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Player Leaders: Pichichi, Playmakers & Efficiency */}
      <section id="player-leaders" className="scroll-mt-24">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xl font-bold text-[var(--text)]">
            {lang === "th"
              ? "ดาวซัลโว (Pichichi), จอมแอสซิสต์ และความคุ้มค่าต่อ 90 นาที"
              : "Pichichi, Playmakers & Efficiency"}
          </h3>
          <Link
            href="/players-compare/"
            className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
          >
            {lang === "th" ? "เปรียบเทียบนักเตะแบบเจาะลึก →" : "Compare players head-to-head →"}
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Top Scorers (Pichichi) */}
          <div className="card-surface p-4" style={{ borderTop: "3px solid var(--brand)" }}>
            <h3 className="mb-3 font-display text-base font-bold text-[var(--text)]">
              {lang === "th" ? "⚽ ดาวซัลโวลาลีกา (Pichichi)" : "⚽ Top Scorers (Pichichi)"}
            </h3>
            <div className="space-y-2.5 text-xs">
              {(insights.playerLeaders?.scorers ?? []).slice(0, 8).map((p, idx) => (
                <div key={p.playerId} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-4 font-bold text-[var(--text-muted)]">
                      {formatInt(idx + 1)}
                    </span>
                    {p.clubLogo && (
                      <img src={p.clubLogo} alt="" className="h-4 w-4 object-contain" />
                    )}
                    <div className="min-w-0">
                      <Link
                        href={`/players-compare/?a=${encodeURIComponent(p.playerId)}`}
                        className="block truncate font-semibold text-[var(--text)] hover:text-[var(--brand-text)]"
                      >
                        {p.name}
                      </Link>
                      <span className="text-[10px] text-[var(--text-muted)]">{p.clubName}</span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-display text-sm font-bold text-[var(--brand-text)]">
                      {formatInt(p.value)}
                    </div>
                    {p.per90 != null && (
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatDecimal(p.per90)}/90
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Assisters */}
          <div className="card-surface p-4" style={{ borderTop: "3px solid var(--info)" }}>
            <h3 className="mb-3 font-display text-base font-bold text-[var(--text)]">
              {lang === "th" ? "🎯 ผู้นำแอสซิสต์ (Playmakers)" : "🎯 Top Assisters"}
            </h3>
            <div className="space-y-2.5 text-xs">
              {(insights.playerLeaders?.assists ?? []).slice(0, 8).map((p, idx) => (
                <div key={p.playerId} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-4 font-bold text-[var(--text-muted)]">
                      {formatInt(idx + 1)}
                    </span>
                    {p.clubLogo && (
                      <img src={p.clubLogo} alt="" className="h-4 w-4 object-contain" />
                    )}
                    <div className="min-w-0">
                      <Link
                        href={`/players-compare/?a=${encodeURIComponent(p.playerId)}`}
                        className="block truncate font-semibold text-[var(--text)] hover:text-[var(--info-text)]"
                      >
                        {p.name}
                      </Link>
                      <span className="text-[10px] text-[var(--text-muted)]">{p.clubName}</span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-display text-sm font-bold text-[var(--info-text)]">
                      {formatInt(p.value)}
                    </div>
                    {p.per90 != null && (
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatDecimal(p.per90)}/90
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Best G+A / 90 */}
          <div className="card-surface p-4" style={{ borderTop: "3px solid var(--success)" }}>
            <h3 className="mb-3 font-display text-base font-bold text-[var(--text)]">
              {lang === "th" ? "⚡ ประสิทธิภาพสูงสุด (G+A / 90)" : "⚡ Best G+A / 90"}
            </h3>
            <div className="space-y-2.5 text-xs">
              {efficiencyLeaders.map((p, idx) => (
                <div key={p.playerId} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-4 font-bold text-[var(--text-muted)]">
                      {formatInt(idx + 1)}
                    </span>
                    {p.clubLogo && (
                      <img src={p.clubLogo} alt="" className="h-4 w-4 object-contain" />
                    )}
                    <div className="min-w-0">
                      <Link
                        href={`/players-compare/?a=${encodeURIComponent(p.playerId)}`}
                        className="block truncate font-semibold text-[var(--text)] hover:text-[var(--success-text)]"
                      >
                        {p.name}
                      </Link>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {p.clubName} · {formatInt(p.goals)}G {formatInt(p.assists)}A
                      </span>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-display text-sm font-bold text-[var(--success-text)]">
                      {formatDecimal(p.gaPer90)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">G+A/90</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Facebook Thai Storylines Panel */}
      <section id="fb-storylines" className="scroll-mt-24">
        <div className="card-surface p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider" style={{ backgroundColor: "var(--brand-soft)", color: "var(--brand-text)" }}>
                <Share2 size={12} />
                <span>{lang === "th" ? "แคปชันพร้อมโพสต์ Facebook" : "Facebook Thai Storylines"}</span>
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-[var(--text)]">
                {lang === "th"
                  ? "ประเด็นเด็ดลาลีกาพร้อมคัดลอกลงเพจ"
                  : "Auto-Generated Thai Storylines & Social Captions"}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {lang === "th"
                  ? `ฐานข้อมูลครอบคลุมตั้งแต่ฤดูกาล ${coverageFrom} ถึง ${insights.season} (สัปดาห์ที่ ${formatInt(insights.latestMatchweek)})`
                  : `Dynamic dataset coverage from ${coverageFrom} through ${insights.season} (MW ${formatInt(insights.latestMatchweek)})`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(insights.storylines ?? []).map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-4"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                        style={{
                          backgroundColor: "var(--surface)",
                          color: "var(--brand-text)",
                        }}
                      >
                        {item.category}
                      </span>
                      {item.metricValue && (
                        <span className="font-display text-sm font-bold tabular-nums text-[var(--text)]">
                          {item.metricLabel ? `${item.metricLabel}: ` : ""}
                          {item.metricValue}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text)]">
                      {lang === "th" ? item.titleTh : item.titleEn}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {lang === "th" ? item.summaryTh : item.summaryEn}
                    </p>

                    {/* Thai Facebook Caption Box */}
                    <div
                      className="mt-3 whitespace-pre-line rounded-lg border p-3 font-sarabun text-xs leading-relaxed text-[var(--text)]"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border-light)",
                      }}
                    >
                      {item.captionTh}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {lang === "th"
                        ? `ช่วงข้อมูล: ${coverageFrom}–${insights.season}`
                        : `Coverage: ${coverageFrom}–${insights.season}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCaption(item.id, item.captionTh)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                      style={{
                        backgroundColor: isCopied ? "var(--success-fill)" : "var(--brand-fill)",
                      }}
                    >
                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      <span>
                        {isCopied
                          ? lang === "th"
                            ? "คัดลอกแล้ว!"
                            : "Copied!"
                          : lang === "th"
                            ? "คัดลอกแคปชัน"
                            : "Copy caption"}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
