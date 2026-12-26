"use client";

import React, { useState } from "react";
import { ChartFrame } from "@/components/ChartFrame";
import { formatDecimal, formatInt, formatPercent } from "@/lib/format";
import {
  RADAR_AXES,
  sharedAxes,
  type AxisKey,
  type AxisPercentiles,
  type DerivedPlayerProfile,
} from "./playerMetrics";
import type { Lang } from "@/store/useAppStore";

interface PlayerRadarChartProps {
  lang: Lang;
  profileA: DerivedPlayerProfile;
  profileB: DerivedPlayerProfile;
  pctA: AxisPercentiles;
  pctB: AxisPercentiles;
  peerScope: "samePos" | "allOutfield";
  onPeerScopeChange: (scope: "samePos" | "allOutfield") => void;
}

const COLOR_A = "#ff4b44";
const COLOR_B = "#2563eb";

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function wedgePath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarToCartesian(cx, cy, r, startDeg);
  const p2 = polarToCartesian(cx, cy, r, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
}

export function PlayerRadarChart({
  lang,
  profileA,
  profileB,
  pctA,
  pctB,
  peerScope,
  onPeerScopeChange,
}: PlayerRadarChartProps) {
  const [chartMode, setChartMode] = useState<"overlay" | "pizza">("overlay");
  const [selectedAxis, setSelectedAxis] = useState<AxisKey>("goals");

  // Only axes with source data for both players are drawn.
  const axes = sharedAxes(pctA, pctB).map((s) => s.axis);
  const activeAxisMeta = axes.find((a) => a.key === selectedAxis) ?? axes[0] ?? RADAR_AXES[0];

  const formatRawAxis = (profile: DerivedPlayerProfile, key: AxisKey) => {
    const meta = RADAR_AXES.find((a) => a.key === key);
    const val = profile.axesRaw[key];
    if (meta?.isPercent) return formatPercent(val);
    if (meta?.isInt) return formatInt(val);
    return formatDecimal(val);
  };

  const renderPizzaSvg = (
    profile: DerivedPlayerProfile,
    pct: AxisPercentiles,
    color: string
  ) => {
    const cx = 190;
    const cy = 185;
    const maxR = 122;
    const step = 360 / axes.length;

    return (
      <div className="flex flex-col items-center">
        <div className="mb-1 flex items-center gap-2 text-xs font-bold text-[var(--text)]">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
          <span>{profile.player.name}</span>
          <span className="text-[var(--text-muted)]">({profile.player.clubName})</span>
        </div>
        <svg viewBox="0 0 380 370" className="h-auto w-full max-w-[360px] select-none">
          {[25, 50, 75, 100].map((ring) => (
            <circle
              key={ring}
              cx={cx}
              cy={cy}
              r={(ring / 100) * maxR}
              fill="none"
              stroke="var(--border)"
              strokeDasharray={ring === 100 ? undefined : "3 3"}
            />
          ))}
          {axes.map((axis, idx) => {
            const startDeg = idx * step;
            const endDeg = (idx + 1) * step;
            const midDeg = startDeg + step / 2;
            const r = ((pct[axis.key] ?? 0) / 100) * maxR;
            const isSel = axis.key === selectedAxis;
            const lblPos = polarToCartesian(cx, cy, maxR + 28, midDeg);
            const valPos = polarToCartesian(cx, cy, Math.max(r - 16, 22), midDeg);

            return (
              <g
                key={axis.key}
                className="cursor-pointer"
                onClick={() => setSelectedAxis(axis.key)}
              >
                <path
                  d={wedgePath(cx, cy, maxR, startDeg + 1, endDeg - 1)}
                  fill="var(--bg-secondary)"
                  opacity={isSel ? 0.85 : 0.45}
                />
                <path
                  d={wedgePath(cx, cy, r, startDeg + 1, endDeg - 1)}
                  fill={color}
                  opacity={isSel ? 0.92 : 0.72}
                  stroke="var(--surface)"
                  strokeWidth={1.5}
                />
                <text
                  x={valPos.x}
                  y={valPos.y + 3}
                  textAnchor="middle"
                  fontSize={9.5}
                  fontWeight={700}
                  fill="#ffffff"
                >
                  {formatInt(pct[axis.key])}
                </text>
                <text
                  x={lblPos.x}
                  y={lblPos.y + 3}
                  textAnchor="middle"
                  fontSize={9.5}
                  fontWeight={isSel ? 700 : 500}
                  fill={isSel ? color : "var(--text-secondary)"}
                >
                  {lang === "th" ? axis.labelTh : axis.labelEn}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  // Overlay Radar Geometry
  const cx = 250;
  const cy = 205;
  const maxR = 140;
  const step = 360 / axes.length;

  const polygonPoints = (pct: AxisPercentiles) =>
    axes.map((axis, idx) => {
      const p = polarToCartesian(cx, cy, ((pct[axis.key] ?? 0) / 100) * maxR, idx * step);
      return `${p.x},${p.y}`;
    }).join(" ");

  return (
    <ChartFrame
      title={
        lang === "th"
          ? `เรดาร์เปอร์เซ็นไทล์ ${axes.length} มิติ (1–99)`
          : `${axes.length}-Axis Percentile Radar & Pizza (1–99)`
      }
      subtitle={
        peerScope === "samePos"
          ? lang === "th"
            ? "เทียบกับนักเตะตำแหน่งเดียวกันในลาลีกา · คลิกที่แกนเพื่อเจาะลึก"
            : "Ranked against same-position peers in La Liga · Click any axis to inspect"
          : lang === "th"
            ? "เทียบกับนักเตะเอาต์ฟิลด์ทุกคนในลาลีกา · คลิกที่แกนเพื่อเจาะลึก"
            : "Ranked against all La Liga outfield players · Click any axis to inspect"
      }
      exportName={`laliga-player-radar-${profileA.player.id}-${profileB.player.id}`}
      minHeight={420}
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Same Pos vs All Outfield */}
          <div
            className="inline-flex rounded-lg border p-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <button
              type="button"
              onClick={() => onPeerScopeChange("samePos")}
              className="rounded-md px-2 py-1 cursor-pointer"
              style={
                peerScope === "samePos"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                  : { color: "var(--text-muted)" }
              }
            >
              {lang === "th" ? "ตำแหน่งเดียวกัน" : "Same Pos"}
            </button>
            <button
              type="button"
              onClick={() => onPeerScopeChange("allOutfield")}
              className="rounded-md px-2 py-1 cursor-pointer"
              style={
                peerScope === "allOutfield"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                  : { color: "var(--text-muted)" }
              }
            >
              {lang === "th" ? "เอาต์ฟิลด์ทั้งหมด" : "All Outfield"}
            </button>
          </div>

          {/* Overlay vs Dual Pizza */}
          <div
            className="inline-flex rounded-lg border p-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            <button
              type="button"
              onClick={() => setChartMode("overlay")}
              className="rounded-md px-2 py-1 cursor-pointer"
              style={
                chartMode === "overlay"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                  : { color: "var(--text-muted)" }
              }
            >
              {lang === "th" ? "ซ้อนเรดาร์" : "Overlay"}
            </button>
            <button
              type="button"
              onClick={() => setChartMode("pizza")}
              className="rounded-md px-2 py-1 cursor-pointer"
              style={
                chartMode === "pizza"
                  ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                  : { color: "var(--text-muted)" }
              }
            >
              {lang === "th" ? "พิซซ่าคู่" : "Dual Pizza"}
            </button>
          </div>
        </div>
      }
    >
      {chartMode === "overlay" ? (
        <div className="flex flex-col items-center">
          <div className="mb-2 flex flex-wrap items-center justify-center gap-5 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: COLOR_A }} />
              <span>{profileA.player.name}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: COLOR_B }} />
              <span>{profileB.player.name}</span>
            </span>
          </div>

          <svg viewBox="0 0 500 410" className="h-auto w-full max-w-[520px] select-none">
            {[20, 40, 60, 80, 100].map((ring) => (
              <g key={ring}>
                <polygon
                  points={axes.map((_, idx) => {
                    const p = polarToCartesian(cx, cy, (ring / 100) * maxR, idx * step);
                    return `${p.x},${p.y}`;
                  }).join(" ")}
                  fill="none"
                  stroke="var(--border)"
                  strokeDasharray={ring === 100 ? undefined : "3 3"}
                />
                <text
                  x={cx + 4}
                  y={cy - (ring / 100) * maxR + 10}
                  fontSize={8.5}
                  fill="var(--text-muted)"
                >
                  {ring}
                </text>
              </g>
            ))}

            {/* Spokes & Clickable Axis Labels */}
            {axes.map((axis, idx) => {
              const deg = idx * step;
              const edge = polarToCartesian(cx, cy, maxR, deg);
              const lbl = polarToCartesian(cx, cy, maxR + 28, deg);
              const isSel = axis.key === selectedAxis;
              return (
                <g
                  key={axis.key}
                  className="cursor-pointer"
                  onClick={() => setSelectedAxis(axis.key)}
                >
                  <line
                    x1={cx}
                    y1={cy}
                    x2={edge.x}
                    y2={edge.y}
                    stroke={isSel ? "var(--brand)" : "var(--border)"}
                    strokeWidth={isSel ? 1.8 : 1}
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y + 3}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={isSel ? 700 : 600}
                    fill={isSel ? "var(--brand)" : "var(--text-secondary)"}
                  >
                    {lang === "th" ? axis.labelTh : axis.labelEn}
                  </text>
                </g>
              );
            })}

            {/* Player A & B Polygons */}
            <polygon
              points={polygonPoints(pctA)}
              fill={COLOR_A}
              fillOpacity={0.22}
              stroke={COLOR_A}
              strokeWidth={2.4}
            />
            <polygon
              points={polygonPoints(pctB)}
              fill={COLOR_B}
              fillOpacity={0.2}
              stroke={COLOR_B}
              strokeWidth={2.4}
            />

            {/* Vertices */}
            {axes.map((axis, idx) => {
              const deg = idx * step;
              const pA = polarToCartesian(cx, cy, ((pctA[axis.key] ?? 0) / 100) * maxR, deg);
              const pB = polarToCartesian(cx, cy, ((pctB[axis.key] ?? 0) / 100) * maxR, deg);
              return (
                <g
                  key={axis.key}
                  className="cursor-pointer"
                  onClick={() => setSelectedAxis(axis.key)}
                >
                  <circle cx={pA.x} cy={pA.y} r={3.5} fill={COLOR_A} />
                  <circle cx={pB.x} cy={pB.y} r={3.5} fill={COLOR_B} />
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {renderPizzaSvg(profileA, pctA, COLOR_A)}
          {renderPizzaSvg(profileB, pctB, COLOR_B)}
        </div>
      )}

      {/* Clickable Axis Selector Strip & Selected Axis Callout */}
      <div className="mt-4 space-y-3 border-t pt-4" style={{ borderColor: "var(--border-light)" }}>
        <div className="flex flex-wrap gap-1.5">
          {axes.map((axis) => {
            const active = axis.key === selectedAxis;
            return (
              <button
                key={axis.key}
                type="button"
                onClick={() => setSelectedAxis(axis.key)}
                className="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                style={
                  active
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
                {lang === "th" ? axis.labelTh : axis.labelEn}
              </button>
            );
          })}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border)",
          }}
        >
          <span className="font-bold text-[var(--text)]">
            {lang === "th" ? activeAxisMeta.labelTh : activeAxisMeta.labelEn}
          </span>
          <div className="flex flex-wrap items-center gap-5 tabular-nums">
            <span>
              <strong style={{ color: COLOR_A }}>{profileA.player.name}</strong>:{" "}
              <strong>{formatRawAxis(profileA, selectedAxis)}</strong> (
              {formatInt(pctA[selectedAxis])}th pct)
            </span>
            <span>
              <strong style={{ color: COLOR_B }}>{profileB.player.name}</strong>:{" "}
              <strong>{formatRawAxis(profileB, selectedAxis)}</strong> (
              {formatInt(pctB[selectedAxis])}th pct)
            </span>
          </div>
        </div>
      </div>
    </ChartFrame>
  );
}
