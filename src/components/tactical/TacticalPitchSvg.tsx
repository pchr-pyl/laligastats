"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  PITCH_SURFACES,
  type DrawingToolId,
  type PitchOrientation,
  type PitchSurfaceId,
  type PitchView,
  type ZoneGridId,
} from "@/components/tactical/presets";
import type { Lang } from "@/store/useAppStore";
import type {
  BallState,
  PitchPlayerToken,
  TacticalDrawing,
  TeamConfig,
  TeamSide,
} from "@/store/useTacticalStore";

export interface InterpolatedFrame {
  homePlayers: PitchPlayerToken[];
  awayPlayers: PitchPlayerToken[];
  ball: BallState;
}

export interface TacticalPitchSvgProps {
  lang: Lang;
  svgRef: React.RefObject<SVGSVGElement | null>;
  surface: PitchSurfaceId;
  pitchView: PitchView;
  orientation: PitchOrientation;
  zoneGrid: ZoneGridId;
  homeTeam: TeamConfig;
  awayTeam: TeamConfig;
  homePlayers: PitchPlayerToken[];
  awayPlayers: PitchPlayerToken[];
  ball: BallState;
  drawings: TacticalDrawing[];
  activeTool: DrawingToolId;
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  fillOpacity: number;
  textSize: number;
  selectedDrawingId: string | null;
  tokenSize: number;
  showNames: boolean;
  showNumbers: boolean;
  showPositions: boolean;
  isPlaying: boolean;
  onStartDrag: () => void;
  onMovePlayer: (side: TeamSide, tokenId: string, x: number, y: number) => void;
  onMoveBall: (x: number, y: number, visible?: boolean) => void;
  onAddDrawing: (drawing: TacticalDrawing) => void;
  onSelectDrawing: (id: string | null) => void;
  onDeleteDrawing: (id: string) => void;
}

const PAD = 35;
const LONG = 1050;
const SHORT = 680;

function makeDrawingId(): string {
  return `drw-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36).slice(-4)}`;
}

function getViewBox(orientation: PitchOrientation, pitchView: PitchView): string {
  if (orientation === "horizontal") {
    if (pitchView === "left") return `0 0 ${PAD + LONG / 2 + 40} ${SHORT + PAD * 2}`;
    if (pitchView === "right") return `${PAD + LONG / 2 - 40} 0 ${PAD + LONG / 2 + 40} ${SHORT + PAD * 2}`;
    return `0 0 ${LONG + PAD * 2} ${SHORT + PAD * 2}`;
  }
  // Vertical: width = SHORT + PAD*2 (750), height = LONG + PAD*2 (1120)
  if (pitchView === "left") return `0 ${PAD + LONG / 2 - 40} ${SHORT + PAD * 2} ${PAD + LONG / 2 + 40}`;
  if (pitchView === "right") return `0 0 ${SHORT + PAD * 2} ${PAD + LONG / 2 + 40}`;
  return `0 0 ${SHORT + PAD * 2} ${LONG + PAD * 2}`;
}

export function TacticalPitchSvg({
  lang,
  svgRef,
  surface,
  pitchView,
  orientation,
  zoneGrid,
  homeTeam,
  awayTeam,
  homePlayers,
  awayPlayers,
  ball,
  drawings,
  activeTool,
  strokeColor,
  strokeWidth,
  strokeOpacity,
  fillOpacity,
  textSize,
  selectedDrawingId,
  tokenSize,
  showNames,
  showNumbers,
  showPositions,
  isPlaying,
  onStartDrag,
  onMovePlayer,
  onMoveBall,
  onAddDrawing,
  onSelectDrawing,
  onDeleteDrawing,
}: TacticalPitchSvgProps) {
  const surfaceCfg = useMemo(
    () => PITCH_SURFACES.find((s) => s.id === surface) ?? PITCH_SURFACES[0],
    [surface]
  );

  const [draggingTarget, setDraggingTarget] = useState<
    | { kind: "player"; side: TeamSide; tokenId: string }
    | { kind: "ball" }
    | null
  >(null);

  const [draftDrawing, setDraftDrawing] = useState<TacticalDrawing | null>(null);
  const [textInputPos, setTextInputPos] = useState<{
    nx: number;
    ny: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [textValue, setTextValue] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const isHoriz = orientation === "horizontal";
  const viewBox = getViewBox(orientation, pitchView);

  const toSvg = (nx: number, ny: number): { x: number; y: number } => {
    if (isHoriz) {
      return {
        x: PAD + (nx / 100) * LONG,
        y: PAD + (ny / 100) * SHORT,
      };
    }
    return {
      x: PAD + (ny / 100) * SHORT,
      y: PAD + ((100 - nx) / 100) * LONG,
    };
  };

  const clientToNorm = (clientX: number, clientY: number): { nx: number; ny: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(ctm.inverse());

    if (isHoriz) {
      return {
        nx: ((svgPt.x - PAD) / LONG) * 100,
        ny: ((svgPt.y - PAD) / SHORT) * 100,
      };
    }
    return {
      nx: 100 - ((svgPt.y - PAD) / LONG) * 100,
      ny: ((svgPt.x - PAD) / SHORT) * 100,
    };
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isPlaying) return;
    if (e.button !== 0) return;

    const coords = clientToNorm(e.clientX, e.clientY);
    if (!coords) return;

    if (activeTool === "select") {
      onSelectDrawing(null);
      return;
    }

    if (activeTool === "eraser") {
      return;
    }

    if (activeTool === "ball") {
      onStartDrag();
      onMoveBall(coords.nx, coords.ny, true);
      return;
    }

    if (activeTool === "text") {
      const rect = containerRef.current?.getBoundingClientRect();
      setTextInputPos({
        nx: Number(coords.nx.toFixed(2)),
        ny: Number(coords.ny.toFixed(2)),
        clientX: rect ? e.clientX - rect.left : 200,
        clientY: rect ? e.clientY - rect.top : 200,
      });
      setTextValue("");
      return;
    }

    // Start drawing shape / arrow / freehand
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    const nx = Number(coords.nx.toFixed(2));
    const ny = Number(coords.ny.toFixed(2));
    const draft: TacticalDrawing = {
      id: makeDrawingId(),
      type: activeTool,
      x1: nx,
      y1: ny,
      x2: nx,
      y2: ny,
      points: activeTool === "freehand" ? [{ x: nx, y: ny }] : undefined,
      color: strokeColor,
      strokeWidth,
      opacity: strokeOpacity,
      fillOpacity,
      textSize,
    };
    setDraftDrawing(draft);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingTarget && !draftDrawing) return;
    const coords = clientToNorm(e.clientX, e.clientY);
    if (!coords) return;

    if (draggingTarget) {
      if (draggingTarget.kind === "player") {
        onMovePlayer(draggingTarget.side, draggingTarget.tokenId, coords.nx, coords.ny);
      } else {
        onMoveBall(coords.nx, coords.ny, true);
      }
      return;
    }

    if (draftDrawing) {
      const nx = Number(coords.nx.toFixed(2));
      const ny = Number(coords.ny.toFixed(2));
      if (draftDrawing.type === "freehand") {
        setDraftDrawing((prev) => {
          if (!prev) return null;
          const pts = prev.points ?? [];
          const last = pts[pts.length - 1];
          if (last && Math.hypot(last.x - nx, last.y - ny) < 0.6) return prev;
          return { ...prev, x2: nx, y2: ny, points: [...pts, { x: nx, y: ny }] };
        });
      } else {
        setDraftDrawing((prev) => (prev ? { ...prev, x2: nx, y2: ny } : null));
      }
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingTarget) {
      setDraggingTarget(null);
      try {
        (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    if (draftDrawing) {
      try {
        (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const dist = Math.hypot(draftDrawing.x2 - draftDrawing.x1, draftDrawing.y2 - draftDrawing.y1);
      const hasPoints =
        draftDrawing.type === "freehand" && (draftDrawing.points?.length ?? 0) > 2;
      if (dist >= 1.2 || hasPoints) {
        onAddDrawing(draftDrawing);
      }
      setDraftDrawing(null);
    }
  };

  const commitTextDrawing = () => {
    if (textInputPos && textValue.trim()) {
      onAddDrawing({
        id: makeDrawingId(),
        type: "text",
        x1: textInputPos.nx,
        y1: textInputPos.ny,
        x2: textInputPos.nx,
        y2: textInputPos.ny,
        text: textValue.trim(),
        color: strokeColor,
        strokeWidth,
        opacity: strokeOpacity,
        fillOpacity,
        textSize,
      });
    }
    setTextInputPos(null);
    setTextValue("");
  };

  const startPlayerDrag = (
    e: React.PointerEvent<SVGGElement>,
    side: TeamSide,
    tokenId: string
  ) => {
    if (isPlaying) return;
    if (activeTool !== "select") return;
    e.stopPropagation();
    onStartDrag();
    setDraggingTarget({ kind: "player", side, tokenId });
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const startBallDrag = (e: React.PointerEvent<SVGGElement>) => {
    if (isPlaying) return;
    if (activeTool !== "select" && activeTool !== "ball") return;
    e.stopPropagation();
    onStartDrag();
    setDraggingTarget({ kind: "ball" });
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  // Pitch dimensions & markings helpers
  const pitchX = PAD;
  const pitchY = PAD;
  const pitchW = isHoriz ? LONG : SHORT;
  const pitchH = isHoriz ? SHORT : LONG;

  // Build grass stripes (12 stripes along the long axis)
  const stripes = useMemo(() => {
    const count = 12;
    const arr: Array<{ x: number; y: number; w: number; h: number; fill: string }> = [];
    for (let i = 0; i < count; i += 1) {
      const fill = i % 2 === 0 ? surfaceCfg.turfA : surfaceCfg.turfB;
      if (isHoriz) {
        const sw = LONG / count;
        arr.push({ x: PAD + i * sw, y: PAD, w: sw + 0.5, h: SHORT, fill });
      } else {
        const sh = LONG / count;
        arr.push({ x: PAD, y: PAD + i * sh, w: SHORT, h: sh + 0.5, fill });
      }
    }
    return arr;
  }, [isHoriz, surfaceCfg.turfA, surfaceCfg.turfB]);

  // Render tactical zone grid overlays
  const renderZoneGrid = () => {
    if (zoneGrid === "off") return null;
    const zLine = surfaceCfg.zoneLine;
    const zText = surfaceCfg.zoneText;

    const line = (nx1: number, ny1: number, nx2: number, ny2: number, key: string, dash = "7 6") => {
      const p1 = toSvg(nx1, ny1);
      const p2 = toSvg(nx2, ny2);
      return (
        <line
          key={key}
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={zLine}
          strokeOpacity={0.34}
          strokeWidth={1.5}
          strokeDasharray={dash}
        />
      );
    };

    const rectNorm = (
      nx1: number,
      ny1: number,
      nx2: number,
      ny2: number,
      fill: string,
      fillOp: number,
      stroke: string,
      key: string
    ) => {
      const a = toSvg(nx1, ny1);
      const b = toSvg(nx2, ny2);
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      return (
        <rect
          key={key}
          x={x}
          y={y}
          width={w}
          height={h}
          fill={fill}
          fillOpacity={fillOp}
          stroke={stroke}
          strokeOpacity={0.55}
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
      );
    };

    const labelNorm = (nx: number, ny: number, text: string, key: string, size = 12) => {
      const p = toSvg(nx, ny);
      return (
        <text
          key={key}
          x={p.x}
          y={p.y}
          fill={zText}
          fontSize={size}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          {text}
        </text>
      );
    };

    if (zoneGrid === "channels5") {
      const ys = [18, 37, 63, 82];
      const names = [
        { y: 9, label: "LW" },
        { y: 27.5, label: "LHS" },
        { y: 50, label: "CENTER" },
        { y: 72.5, label: "RHS" },
        { y: 91, label: "RW" },
      ];
      return (
        <g>
          {rectNorm(0, 18, 100, 37, "#38bdf8", 0.06, zLine, "hs-l")}
          {rectNorm(0, 63, 100, 82, "#38bdf8", 0.06, zLine, "hs-r")}
          {ys.map((y) => line(0, y, 100, y, `c5-${y}`))}
          {names.map((n) => labelNorm(50, n.y, n.label, `c5-lbl-${n.label}`, 12))}
        </g>
      );
    }

    if (zoneGrid === "pep20") {
      const ys = [18, 37, 63, 82];
      const xs = [16.5, 34, 50, 66, 83.5];
      return (
        <g>
          {rectNorm(16.5, 18, 83.5, 37, "#facc15", 0.05, zLine, "pep-hs-l")}
          {rectNorm(16.5, 63, 83.5, 82, "#facc15", 0.05, zLine, "pep-hs-r")}
          {ys.map((y) => line(0, y, 100, y, `pep-y-${y}`))}
          {xs.map((x) => line(x, 0, x, 100, `pep-x-${x}`))}
          {labelNorm(50, 27.5, "JdP LHS", "pep-l", 11)}
          {labelNorm(50, 72.5, "JdP RHS", "pep-r", 11)}
        </g>
      );
    }

    if (zoneGrid === "zone14") {
      return (
        <g>
          {/* Attacking Zone 14 (Right side) & Defending Zone 14 (Left side) */}
          {rectNorm(66.7, 35, 83.5, 65, "#facc15", 0.16, "#facc15", "z14-att")}
          {labelNorm(75.1, 50, "ZONE 14", "z14-att-lbl", 13)}
          {rectNorm(16.5, 35, 33.3, 65, "#facc15", 0.1, "#facc15", "z14-def")}
          {labelNorm(24.9, 50, "ZONE 14", "z14-def-lbl", 12)}
          {/* Flank Pressing Traps */}
          {rectNorm(52, 0, 78, 17, "#ff4b44", 0.13, "#ff4b44", "trap-tl")}
          {labelNorm(65, 8.5, "PRESS TRAP", "trap-tl-lbl", 10)}
          {rectNorm(52, 83, 78, 100, "#ff4b44", 0.13, "#ff4b44", "trap-br")}
          {labelNorm(65, 91.5, "PRESS TRAP", "trap-br-lbl", 10)}
        </g>
      );
    }

    if (zoneGrid === "zones18") {
      const xs = [16.67, 33.33, 50, 66.67, 83.33];
      const ys = [33.33, 66.67];
      const cells: React.ReactNode[] = [];
      let zoneNum = 1;
      for (let col = 0; col < 6; col += 1) {
        for (let row = 0; row < 3; row += 1) {
          const cx = (col + 0.5) * (100 / 6);
          const cy = (row + 0.5) * (100 / 3);
          const isZ14 = zoneNum === 14;
          if (isZ14) {
            cells.push(
              rectNorm(
                col * (100 / 6),
                row * (100 / 3),
                (col + 1) * (100 / 6),
                (row + 1) * (100 / 3),
                "#facc15",
                0.18,
                "#facc15",
                `z18-highlight-${zoneNum}`
              )
            );
          }
          cells.push(labelNorm(cx, cy, `Z${zoneNum}`, `z18-num-${zoneNum}`, isZ14 ? 14 : 11));
          zoneNum += 1;
        }
      }
      return (
        <g>
          {xs.map((x) => line(x, 0, x, 100, `z18-x-${x}`))}
          {ys.map((y) => line(0, y, 100, y, `z18-y-${y}`))}
          {cells}
        </g>
      );
    }

    if (zoneGrid === "thirds") {
      return (
        <g>
          {line(33.33, 0, 33.33, 100, "th-1", "10 6")}
          {line(66.67, 0, 66.67, 100, "th-2", "10 6")}
          {labelNorm(16.67, 6, "DEFENSIVE THIRD", "th-lbl-1", 12)}
          {labelNorm(50, 6, "MIDDLE THIRD", "th-lbl-2", 12)}
          {labelNorm(83.33, 6, "ATTACKING THIRD", "th-lbl-3", 12)}
        </g>
      );
    }

    return null;
  };

  // Render a single drawing primitive
  const renderDrawing = (d: TacticalDrawing, isDraft = false) => {
    const p1 = toSvg(d.x1, d.y1);
    const p2 = toSvg(d.x2, d.y2);
    const isSelected = !isDraft && selectedDrawingId === d.id;

    const handleDrawingClick = (e: React.MouseEvent) => {
      if (isDraft || isPlaying) return;
      e.stopPropagation();
      if (activeTool === "eraser") {
        onDeleteDrawing(d.id);
      } else if (activeTool === "select") {
        onSelectDrawing(d.id);
      }
    };

    const cursorClass =
      activeTool === "eraser"
        ? "cursor-pointer hover:opacity-60"
        : activeTool === "select"
        ? "cursor-pointer"
        : "";

    const renderArrowHead = (fromX: number, fromY: number, tipX: number, tipY: number) => {
      const angle = Math.atan2(tipY - fromY, tipX - fromX);
      const size = Math.max(10, d.strokeWidth * 3.6);
      const leftX = tipX - size * Math.cos(angle - Math.PI / 6.5);
      const leftY = tipY - size * Math.sin(angle - Math.PI / 6.5);
      const rightX = tipX - size * Math.cos(angle + Math.PI / 6.5);
      const rightY = tipY - size * Math.sin(angle + Math.PI / 6.5);
      return (
        <polygon
          points={`${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`}
          fill={d.color}
          fillOpacity={d.opacity}
        />
      );
    };

    if (d.type === "line" || d.type === "arrow" || d.type === "dashed-arrow") {
      const dash = d.type === "dashed-arrow" ? `${d.strokeWidth * 3} ${d.strokeWidth * 2.2}` : undefined;
      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          {isSelected && (
            <line
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#ffffff"
              strokeWidth={d.strokeWidth + 6}
              strokeOpacity={0.35}
              strokeLinecap="round"
            />
          )}
          {/* Fat invisible hit target */}
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke="transparent"
            strokeWidth={Math.max(16, d.strokeWidth + 12)}
          />
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={d.color}
            strokeWidth={d.strokeWidth}
            strokeOpacity={d.opacity}
            strokeDasharray={dash}
            strokeLinecap="round"
          />
          {(d.type === "arrow" || d.type === "dashed-arrow") &&
            Math.hypot(p2.x - p1.x, p2.y - p1.y) > 8 &&
            renderArrowHead(p1.x, p1.y, p2.x, p2.y)}
        </g>
      );
    }

    if (d.type === "curved-arrow") {
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bend = Math.min(90, dist * 0.28);
      const cx = mx - (dy / dist) * bend;
      const cy = my + (dx / dist) * bend;
      const pathD = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;

      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          {isSelected && (
            <path
              d={pathD}
              fill="none"
              stroke="#ffffff"
              strokeWidth={d.strokeWidth + 6}
              strokeOpacity={0.35}
              strokeLinecap="round"
            />
          )}
          <path d={pathD} fill="none" stroke="transparent" strokeWidth={18} />
          <path
            d={pathD}
            fill="none"
            stroke={d.color}
            strokeWidth={d.strokeWidth}
            strokeOpacity={d.opacity}
            strokeLinecap="round"
          />
          {dist > 10 && renderArrowHead(cx, cy, p2.x, p2.y)}
        </g>
      );
    }

    if (d.type === "freehand" && d.points && d.points.length > 1) {
      const pathD = d.points
        .map((pt, idx) => {
          const sp = toSvg(pt.x, pt.y);
          return `${idx === 0 ? "M" : "L"} ${sp.x.toFixed(1)} ${sp.y.toFixed(1)}`;
        })
        .join(" ");
      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          {isSelected && (
            <path
              d={pathD}
              fill="none"
              stroke="#ffffff"
              strokeWidth={d.strokeWidth + 6}
              strokeOpacity={0.35}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          <path d={pathD} fill="none" stroke="transparent" strokeWidth={18} />
          <path
            d={pathD}
            fill="none"
            stroke={d.color}
            strokeWidth={d.strokeWidth}
            strokeOpacity={d.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    }

    if (d.type === "circle") {
      const r = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          <circle
            cx={p1.x}
            cy={p1.y}
            r={r}
            fill={d.color}
            fillOpacity={d.fillOpacity}
            stroke={isSelected ? "#ffffff" : d.color}
            strokeWidth={isSelected ? d.strokeWidth + 2 : d.strokeWidth}
            strokeOpacity={d.opacity}
          />
        </g>
      );
    }

    if (d.type === "ellipse") {
      const rx = Math.abs(p2.x - p1.x);
      const ry = Math.abs(p2.y - p1.y);
      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          <ellipse
            cx={p1.x}
            cy={p1.y}
            rx={rx}
            ry={ry}
            fill={d.color}
            fillOpacity={d.fillOpacity}
            stroke={isSelected ? "#ffffff" : d.color}
            strokeWidth={isSelected ? d.strokeWidth + 2 : d.strokeWidth}
            strokeOpacity={d.opacity}
          />
        </g>
      );
    }

    if (d.type === "rect" || d.type === "zone") {
      const x = Math.min(p1.x, p2.x);
      const y = Math.min(p1.y, p2.y);
      const w = Math.abs(p2.x - p1.x);
      const h = Math.abs(p2.y - p1.y);
      const isZone = d.type === "zone";
      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx={isZone ? 8 : 3}
            fill={d.color}
            fillOpacity={isZone ? Math.max(0.18, d.fillOpacity) : d.fillOpacity}
            stroke={isSelected ? "#ffffff" : d.color}
            strokeWidth={isSelected ? d.strokeWidth + 2 : d.strokeWidth}
            strokeOpacity={d.opacity}
            strokeDasharray={isZone ? "8 5" : undefined}
          />
        </g>
      );
    }

    if (d.type === "text" && d.text) {
      const padX = 10;
      const approxW = Math.max(48, d.text.length * (d.textSize * 0.62) + padX * 2);
      const h = d.textSize + 12;
      return (
        <g key={d.id} onClick={handleDrawingClick} className={cursorClass}>
          <rect
            x={p1.x - approxW / 2}
            y={p1.y - h / 2}
            width={approxW}
            height={h}
            rx={6}
            fill="#0f172a"
            fillOpacity={0.78}
            stroke={isSelected ? "#ffffff" : d.color}
            strokeWidth={isSelected ? 2 : 1.2}
          />
          <text
            x={p1.x}
            y={p1.y}
            fill={d.color}
            fontSize={d.textSize}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="central"
            style={{ userSelect: "none" }}
          >
            {d.text}
          </text>
        </g>
      );
    }

    return null;
  };

  // Render player tokens
  const renderPlayerToken = (
    token: PitchPlayerToken,
    side: TeamSide,
    team: TeamConfig
  ) => {
    const pos = toSvg(token.x, token.y);
    const radius = 17.5 * tokenSize;
    const fill = token.isGk ? team.gkColor : team.kitColor;
    const numColor = token.isGk ? "#ffffff" : team.numberColor;
    const ringColor = side === "home" ? "#ffffff" : "#e2e8f0";
    const isLightKit = fill.toLowerCase() === "#f8fafc" || fill.toLowerCase() === "#ffffff";

    const handlePlayerKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
      if (isPlaying) return;
      const step = e.shiftKey ? 5 : 1.5;
      let dx = 0;
      let dy = 0;
      if (e.key === "ArrowLeft") dx = -step;
      else if (e.key === "ArrowRight") dx = step;
      else if (e.key === "ArrowUp") dy = -step;
      else if (e.key === "ArrowDown") dy = step;
      else return;
      e.preventDefault();
      e.stopPropagation();
      onStartDrag();
      const nx = Math.max(2, Math.min(98, token.x + (isHoriz ? dx : -dy)));
      const ny = Math.max(2, Math.min(98, token.y + (isHoriz ? dy : dx)));
      onMovePlayer(side, token.id, Number(nx.toFixed(2)), Number(ny.toFixed(2)));
    };

    return (
      <g
        key={token.id}
        role="button"
        tabIndex={0}
        aria-label={`${token.name} #${token.number} (${token.role}) at ${Math.round(token.x)}, ${Math.round(token.y)}. Use arrow keys to move.`}
        transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
        onPointerDown={(e) => startPlayerDrag(e, side, token.id)}
        onKeyDown={handlePlayerKeyDown}
        style={{
          cursor: activeTool === "select" && !isPlaying ? "grab" : "default",
          userSelect: "none",
        }}
      >
        {/* Subtle Drop Shadow */}
        <circle cx={0} cy={3} r={radius + 1} fill="#000000" fillOpacity={0.34} />

        {/* Main Jersey Token */}
        <circle
          cx={0}
          cy={0}
          r={radius}
          fill={fill}
          stroke={isLightKit ? "#334155" : ringColor}
          strokeWidth={2.5}
        />

        {/* Inner subtle highlight */}
        <circle
          cx={0}
          cy={0}
          r={Math.max(4, radius - 3)}
          fill="none"
          stroke={isLightKit ? "rgba(15,23,42,0.12)" : "rgba(255,255,255,0.22)"}
          strokeWidth={1}
        />

        {/* Jersey Number */}
        {showNumbers && (
          <text
            aria-hidden="true"
            x={0}
            y={0.5}
            fill={numColor}
            fontSize={Math.max(10, 12.5 * tokenSize)}
            fontWeight={800}
            textAnchor="middle"
            dominantBaseline="central"
            style={{ pointerEvents: "none" }}
          >
            {token.number}
          </text>
        )}

        {/* Position / Role Mini-Badge */}
        {showPositions && (
          <g aria-hidden="true" transform={`translate(${radius * 0.72}, ${-radius * 0.72})`}>
            <rect
              x={-13}
              y={-7.5}
              width={26}
              height={14}
              rx={4}
              fill="#0f172a"
              fillOpacity={0.86}
              stroke="rgba(255,255,255,0.35)"
              strokeWidth={0.8}
            />
            <text
              x={0}
              y={0}
              fill="#f8fafc"
              fontSize={8.5}
              fontWeight={700}
              textAnchor="middle"
              dominantBaseline="central"
              style={{ pointerEvents: "none" }}
            >
              {token.role.slice(0, 3)}
            </text>
          </g>
        )}

        {/* Player Name Pill */}
        {showNames && (
          <g aria-hidden="true" transform={`translate(0, ${radius + 11})`}>
            <rect
              x={-Math.max(28, token.name.length * 3.5 + 10)}
              y={-8.5}
              width={Math.max(56, token.name.length * 7 + 20)}
              height={16}
              rx={5}
              fill="#0f172a"
              fillOpacity={0.8}
            />
            <text
              x={0}
              y={0}
              fill="#f8fafc"
              fontSize={10.5}
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="central"
              style={{ pointerEvents: "none" }}
            >
              {token.name.length > 14 ? `${token.name.slice(0, 13)}…` : token.name}
            </text>
          </g>
        )}
      </g>
    );
  };

  // Render Football marker
  const renderBall = () => {
    if (!ball.visible) return null;
    const pos = toSvg(ball.x, ball.y);
    const r = 10.5 * Math.max(0.85, Math.min(1.25, tokenSize));

    const handleBallKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
      if (isPlaying) return;
      const step = e.shiftKey ? 5 : 1.5;
      let dx = 0;
      let dy = 0;
      if (e.key === "ArrowLeft") dx = -step;
      else if (e.key === "ArrowRight") dx = step;
      else if (e.key === "ArrowUp") dy = -step;
      else if (e.key === "ArrowDown") dy = step;
      else return;
      e.preventDefault();
      e.stopPropagation();
      onStartDrag();
      const nx = Math.max(2, Math.min(98, ball.x + (isHoriz ? dx : -dy)));
      const ny = Math.max(2, Math.min(98, ball.y + (isHoriz ? dy : dx)));
      onMoveBall(Number(nx.toFixed(2)), Number(ny.toFixed(2)), true);
    };

    return (
      <g
        role="button"
        tabIndex={0}
        aria-label={`Ball at ${Math.round(ball.x)}, ${Math.round(ball.y)}. Use arrow keys to move.`}
        transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
        onPointerDown={startBallDrag}
        onKeyDown={handleBallKeyDown}
        style={{
          cursor:
            (activeTool === "select" || activeTool === "ball") && !isPlaying
              ? "grab"
              : "default",
        }}
      >
        <circle cx={0} cy={2.5} r={r + 1} fill="#000000" fillOpacity={0.4} />
        <circle cx={0} cy={0} r={r} fill="#ffffff" stroke="#0f172a" strokeWidth={1.6} />
        {/* Classic center pentagon + seam dots */}
        <polygon
          points={`0,${-r * 0.42} ${r * 0.4},${-r * 0.12} ${r * 0.25},${r * 0.35} ${-r * 0.25},${r * 0.35} ${-r * 0.4},${-r * 0.12}`}
          fill="#0f172a"
        />
        <circle cx={0} cy={-r * 0.82} r={r * 0.16} fill="#0f172a" />
        <circle cx={r * 0.78} cy={-r * 0.24} r={r * 0.16} fill="#0f172a" />
        <circle cx={r * 0.48} cy={r * 0.68} r={r * 0.16} fill="#0f172a" />
        <circle cx={-r * 0.48} cy={r * 0.68} r={r * 0.16} fill="#0f172a" />
        <circle cx={-r * 0.78} cy={-r * 0.24} r={r * 0.16} fill="#0f172a" />
      </g>
    );
  };

  // FIFA Pitch markings rendered in orientation-aware SVG coordinates
  const renderPitchLines = () => {
    const lc = surfaceCfg.lineColor;
    const lo = surfaceCfg.lineOpacity;
    const sw = 2.4;

    if (isHoriz) {
      const midX = PAD + LONG / 2;
      const midY = PAD + SHORT / 2;
      const paW = 165;
      const paH = 403;
      const gaW = 55;
      const gaH = 183;
      const penDist = 110;
      const goalW = 14;
      const goalH = 74;

      return (
        <g stroke={lc} strokeOpacity={lo} strokeWidth={sw} fill="none">
          {/* Outer Touchline & Goal Lines */}
          <rect x={PAD} y={PAD} width={LONG} height={SHORT} />
          {/* Halfway Line */}
          <line x1={midX} y1={PAD} x2={midX} y2={PAD + SHORT} />
          {/* Center Circle & Spot */}
          <circle cx={midX} cy={midY} r={91.5} />
          <circle cx={midX} cy={midY} r={3.5} fill={lc} fillOpacity={lo} />

          {/* Left Penalty Area & 6-Yard Box */}
          <rect x={PAD} y={midY - paH / 2} width={paW} height={paH} />
          <rect x={PAD} y={midY - gaH / 2} width={gaW} height={gaH} />
          <circle cx={PAD + penDist} cy={midY} r={3.2} fill={lc} fillOpacity={lo} />
          {/* Left Penalty Arc */}
          <path d={`M ${PAD + paW} ${midY - 73} A 91.5 91.5 0 0 1 ${PAD + paW} ${midY + 73}`} />
          {/* Left Goal */}
          <rect
            x={PAD - goalW}
            y={midY - goalH / 2}
            width={goalW}
            height={goalH}
            fill="rgba(255,255,255,0.1)"
          />

          {/* Right Penalty Area & 6-Yard Box */}
          <rect x={PAD + LONG - paW} y={midY - paH / 2} width={paW} height={paH} />
          <rect x={PAD + LONG - gaW} y={midY - gaH / 2} width={gaW} height={gaH} />
          <circle cx={PAD + LONG - penDist} cy={midY} r={3.2} fill={lc} fillOpacity={lo} />
          {/* Right Penalty Arc */}
          <path
            d={`M ${PAD + LONG - paW} ${midY - 73} A 91.5 91.5 0 0 0 ${PAD + LONG - paW} ${midY + 73}`}
          />
          {/* Right Goal */}
          <rect
            x={PAD + LONG}
            y={midY - goalH / 2}
            width={goalW}
            height={goalH}
            fill="rgba(255,255,255,0.1)"
          />

          {/* Corner Arcs */}
          <path d={`M ${PAD + 14} ${PAD} A 14 14 0 0 1 ${PAD} ${PAD + 14}`} />
          <path d={`M ${PAD + LONG - 14} ${PAD} A 14 14 0 0 0 ${PAD + LONG} ${PAD + 14}`} />
          <path d={`M ${PAD} ${PAD + SHORT - 14} A 14 14 0 0 1 ${PAD + 14} ${PAD + SHORT}`} />
          <path
            d={`M ${PAD + LONG} ${PAD + SHORT - 14} A 14 14 0 0 0 ${PAD + LONG - 14} ${PAD + SHORT}`}
          />
        </g>
      );
    }

    // Vertical orientation pitch markings
    const midX = PAD + SHORT / 2;
    const midY = PAD + LONG / 2;
    const paH = 165;
    const paW = 403;
    const gaH = 55;
    const gaW = 183;
    const penDist = 110;
    const goalH = 14;
    const goalW = 74;

    return (
      <g stroke={lc} strokeOpacity={lo} strokeWidth={sw} fill="none">
        <rect x={PAD} y={PAD} width={SHORT} height={LONG} />
        <line x1={PAD} y1={midY} x2={PAD + SHORT} y2={midY} />
        <circle cx={midX} cy={midY} r={91.5} />
        <circle cx={midX} cy={midY} r={3.5} fill={lc} fillOpacity={lo} />

        {/* Top Penalty Area */}
        <rect x={midX - paW / 2} y={PAD} width={paW} height={paH} />
        <rect x={midX - gaW / 2} y={PAD} width={gaW} height={gaH} />
        <circle cx={midX} cy={PAD + penDist} r={3.2} fill={lc} fillOpacity={lo} />
        <path d={`M ${midX - 73} ${PAD + paH} A 91.5 91.5 0 0 0 ${midX + 73} ${PAD + paH}`} />
        <rect
          x={midX - goalW / 2}
          y={PAD - goalH}
          width={goalW}
          height={goalH}
          fill="rgba(255,255,255,0.1)"
        />

        {/* Bottom Penalty Area */}
        <rect x={midX - paW / 2} y={PAD + LONG - paH} width={paW} height={paH} />
        <rect x={midX - gaW / 2} y={PAD + LONG - gaH} width={gaW} height={gaH} />
        <circle cx={midX} cy={PAD + LONG - penDist} r={3.2} fill={lc} fillOpacity={lo} />
        <path
          d={`M ${midX - 73} ${PAD + LONG - paH} A 91.5 91.5 0 0 1 ${midX + 73} ${PAD + LONG - paH}`}
        />
        <rect
          x={midX - goalW / 2}
          y={PAD + LONG}
          width={goalW}
          height={goalH}
          fill="rgba(255,255,255,0.1)"
        />

        {/* Corner Arcs */}
        <path d={`M ${PAD + 14} ${PAD} A 14 14 0 0 1 ${PAD} ${PAD + 14}`} />
        <path d={`M ${PAD + SHORT - 14} ${PAD} A 14 14 0 0 0 ${PAD + SHORT} ${PAD + 14}`} />
        <path d={`M ${PAD} ${PAD + LONG - 14} A 14 14 0 0 1 ${PAD + 14} ${PAD + LONG}`} />
        <path
          d={`M ${PAD + SHORT} ${PAD + LONG - 14} A 14 14 0 0 0 ${PAD + SHORT - 14} ${PAD + LONG}`}
        />
      </g>
    );
  };

  const svgCursor =
    activeTool === "select"
      ? "default"
      : activeTool === "eraser"
      ? "not-allowed"
      : activeTool === "text"
      ? "text"
      : "crosshair";

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden p-3 sm:p-4 select-none"
      style={{ backgroundColor: "var(--tb-canvas)" }}
    >
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        className="max-h-full max-w-full rounded-xl shadow-xl"
        style={{
          cursor: svgCursor,
          touchAction: "none",
          backgroundColor: surfaceCfg.apron,
        }}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
      >
        {/* Outer Apron */}
        <rect
          x={0}
          y={0}
          width={isHoriz ? LONG + PAD * 2 : SHORT + PAD * 2}
          height={isHoriz ? SHORT + PAD * 2 : LONG + PAD * 2}
          fill={surfaceCfg.apron}
        />

        {/* Mowed Grass Stripes */}
        <g>
          {stripes.map((s, idx) => (
            <rect key={idx} x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill} />
          ))}
        </g>

        {/* Subtle Watermark */}
        <text
          x={pitchX + pitchW / 2}
          y={pitchY + pitchH - 14}
          fill={surfaceCfg.lineColor}
          fillOpacity={0.18}
          fontSize={12}
          fontWeight={700}
          letterSpacing={2}
          textAnchor="middle"
          style={{ pointerEvents: "none", userSelect: "none" }}
        >
          LALIGA STATS • TACTICAL STUDIO
        </text>

        {/* FIFA Pitch Markings */}
        {renderPitchLines()}

        {/* Tactical Zone Grid Overlay */}
        {renderZoneGrid()}

        {/* Drawings Layer */}
        <g>
          {drawings.map((d) => renderDrawing(d, false))}
          {draftDrawing && renderDrawing(draftDrawing, true)}
        </g>

        {/* Away Players */}
        <g>{awayPlayers.map((tok) => renderPlayerToken(tok, "away", awayTeam))}</g>

        {/* Home Players */}
        <g>{homePlayers.map((tok) => renderPlayerToken(tok, "home", homeTeam))}</g>

        {/* Draggable Football Marker */}
        {renderBall()}
      </svg>

      {/* Inline Text Tool Popover */}
      {textInputPos && (
        <div
          className="absolute z-30 flex items-center gap-1.5 rounded-lg border p-1.5 shadow-lg"
          style={{
            left: Math.min(
              Math.max(16, textInputPos.clientX - 90),
              (containerRef.current?.clientWidth ?? 400) - 240
            ),
            top: Math.max(16, textInputPos.clientY - 24),
            backgroundColor: "var(--tb-card)",
            borderColor: "var(--tb-border)",
          }}
        >
          <input
            type="text"
            autoFocus
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitTextDrawing();
              if (e.key === "Escape") {
                setTextInputPos(null);
                setTextValue("");
              }
            }}
            placeholder={lang === "th" ? "ป้ายข้อความ..." : "Label..."}
            className="w-36 rounded border px-2 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
              color: "var(--tb-text)",
            }}
          />
          <button
            type="button"
            onClick={commitTextDrawing}
            className="rounded px-2 py-1 text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--tb-accent)" }}
          >
            {lang === "th" ? "เพิ่ม" : "Add"}
          </button>
          <button
            type="button"
            onClick={() => {
              setTextInputPos(null);
              setTextValue("");
            }}
            className="rounded px-1.5 py-1 text-xs cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
