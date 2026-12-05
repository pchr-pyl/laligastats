"use client";

import React from "react";
import {
  ArrowRight,
  Circle,
  Eraser,
  Highlighter,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pen,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  Spline,
  CircleDot,
  Ellipsis,
} from "lucide-react";
import {
  TACTICAL_COLORS,
  TACTICAL_TOOLS,
  type DrawingToolId,
} from "@/components/tactical/presets";
import type { Lang } from "@/store/useAppStore";

interface TacticalToolbarProps {
  lang: Lang;
  activeTool: DrawingToolId;
  strokeColor: string;
  strokeWidth: number;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  onSelectTool: (tool: DrawingToolId) => void;
  onSelectColor: (hex: string) => void;
  onCycleStrokeWidth: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDeleteSelected: () => void;
}

function ToolIcon({ id }: { id: DrawingToolId }) {
  switch (id) {
    case "select":
      return <MousePointer2 size={16} />;
    case "line":
      return <Minus size={16} />;
    case "arrow":
      return <ArrowRight size={16} />;
    case "dashed-arrow":
      return <MoveUpRight size={16} strokeDasharray="3 2" />;
    case "curved-arrow":
      return <Spline size={16} />;
    case "freehand":
      return <Pen size={16} />;
    case "circle":
      return <Circle size={16} />;
    case "rect":
      return <Square size={16} />;
    case "zone":
      return <Highlighter size={16} />;
    case "ellipse":
      return <Ellipsis size={16} />;
    case "text":
      return <Type size={16} />;
    case "ball":
      return <CircleDot size={16} />;
    case "eraser":
      return <Eraser size={16} />;
  }
}

export function TacticalToolbar({
  lang,
  activeTool,
  strokeColor,
  strokeWidth,
  canUndo,
  canRedo,
  hasSelection,
  onSelectTool,
  onSelectColor,
  onCycleStrokeWidth,
  onUndo,
  onRedo,
  onDeleteSelected,
}: TacticalToolbarProps) {
  return (
    <aside
      aria-label="Drawing toolbar"
      className="flex w-[54px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r py-2"
      style={{
        backgroundColor: "var(--tb-bar)",
        borderColor: "var(--tb-border)",
      }}
    >
      {/* 13 Drawing Tools */}
      <div className="flex flex-col items-center gap-1">
        {TACTICAL_TOOLS.map((tool) => {
          const active = activeTool === tool.id;
          const label = lang === "th" ? tool.labelTh : tool.labelEn;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              title={`${label} (${tool.shortcut})`}
              aria-label={`${label} (${tool.shortcut})`}
              className="group relative flex h-8 w-9 items-center justify-center rounded-lg border transition-all cursor-pointer"
              style={
                active
                  ? {
                      backgroundColor: "var(--tb-accent)",
                      borderColor: "var(--tb-accent)",
                      color: "#ffffff",
                    }
                  : {
                      backgroundColor: "transparent",
                      borderColor: "transparent",
                      color: "var(--tb-text)",
                    }
              }
            >
              <ToolIcon id={tool.id} />
              <span
                className="pointer-events-none absolute bottom-0.5 right-0.5 text-[8px] font-bold leading-none opacity-70"
                style={{ color: active ? "#ffffff" : "var(--text-muted)" }}
              >
                {tool.shortcut}
              </span>
            </button>
          );
        })}
      </div>

      {/* Divider */}
      <div
        className="my-1 h-px w-7 shrink-0"
        style={{ backgroundColor: "var(--tb-border)" }}
      />

      {/* 5 Tactical Colors */}
      <div className="flex flex-col items-center gap-1.5 py-0.5">
        {TACTICAL_COLORS.map((c) => {
          const active = strokeColor.toLowerCase() === c.hex.toLowerCase();
          return (
            <button
              key={c.hex}
              type="button"
              onClick={() => onSelectColor(c.hex)}
              title={lang === "th" ? c.labelTh : c.labelEn}
              className="h-5 w-5 rounded-full transition-transform cursor-pointer"
              style={{
                backgroundColor: c.hex,
                border: active ? "2px solid var(--tb-accent)" : "1.5px solid rgba(148,163,184,0.6)",
                transform: active ? "scale(1.18)" : "scale(1)",
              }}
            />
          );
        })}
      </div>

      {/* Stroke Width Cycle Pill */}
      <button
        type="button"
        onClick={onCycleStrokeWidth}
        title={lang === "th" ? `ความหนาเส้น: ${strokeWidth}px` : `Stroke width: ${strokeWidth}px`}
        className="mt-0.5 flex h-7 w-9 items-center justify-center rounded-md border text-[10px] font-bold tabular-nums cursor-pointer"
        style={{
          backgroundColor: "var(--tb-input)",
          borderColor: "var(--tb-border)",
          color: "var(--tb-text)",
        }}
      >
        {strokeWidth}px
      </button>

      {/* Divider */}
      <div
        className="my-1 h-px w-7 shrink-0"
        style={{ backgroundColor: "var(--tb-border)" }}
      />

      {/* Undo / Redo / Delete Selected */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title={lang === "th" ? "เลิกทำ (Ctrl+Z)" : "Undo (Ctrl+Z)"}
          className="flex h-8 w-9 items-center justify-center rounded-lg border transition-opacity disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--tb-input)",
            borderColor: "var(--tb-border)",
            color: "var(--tb-text)",
          }}
        >
          <Undo2 size={15} />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title={lang === "th" ? "ทำซ้ำ (Ctrl+Y)" : "Redo (Ctrl+Y)"}
          className="flex h-8 w-9 items-center justify-center rounded-lg border transition-opacity disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--tb-input)",
            borderColor: "var(--tb-border)",
            color: "var(--tb-text)",
          }}
        >
          <Redo2 size={15} />
        </button>
        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={!hasSelection}
          title={lang === "th" ? "ลบเส้นที่เลือก (Del)" : "Delete selected (Del)"}
          className="flex h-8 w-9 items-center justify-center rounded-lg border transition-opacity disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: hasSelection ? "var(--danger-soft)" : "var(--tb-input)",
            borderColor: hasSelection ? "var(--danger)" : "var(--tb-border)",
            color: hasSelection ? "var(--danger)" : "var(--tb-text)",
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </aside>
  );
}
