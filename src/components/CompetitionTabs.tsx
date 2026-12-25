"use client";

import React from "react";
import { COMP_META, COMP_ORDER, getCompLabel, type CompGroup } from "@/lib/competitions";
import { useAppStore } from "@/store/useAppStore";

export interface CompetitionTabsProps {
  value: CompGroup;
  onChange: (comp: CompGroup) => void;
  counts?: Partial<Record<CompGroup, number>>;
  available?: CompGroup[];
  className?: string;
}

function hexToLuminance(hex: string): number | null {
  const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const r = parseInt(m[1].slice(0, 2), 16) / 255;
  const g = parseInt(m[1].slice(2, 4), 16) / 255;
  const b = parseInt(m[1].slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getCompTextColor(bgHex: string): string {
  const lum = hexToLuminance(bgHex);
  if (lum === null) return "#ffffff";
  const whiteContrast = (1.05) / (lum + 0.05);
  const darkContrast = (lum + 0.05) / (0.0086 + 0.05);
  return darkContrast > whiteContrast ? "#111827" : "#ffffff";
}

function getSafeCompBg(comp: CompGroup, fallback: string): string {
  if (comp === "all" || comp === "laliga") return "#d9322c";
  if (comp === "copa_del_rey") return "#b45309";
  if (comp === "supercopa") return "#7e22ce";
  if (comp === "europe") return "#1d4ed8";
  return fallback;
}

export function CompetitionTabs({
  value,
  onChange,
  counts,
  available,
  className = "",
}: CompetitionTabsProps) {
  const lang = useAppStore((s) => s.lang);
  const items = available && available.length > 0 ? available : COMP_ORDER;

  return (
    <div className="relative max-w-full">
      <div
        role="tablist"
        aria-label={lang === "th" ? "ตัวกรองรายการแข่งขัน" : "Competition filter"}
        className={`flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border p-1 pr-6 sm:inline-flex sm:flex-wrap sm:rounded-full sm:pr-1 ${className}`}
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border)",
        }}
      >
        {items.map((comp) => {
          const active = value === comp;
          const meta = COMP_META[comp];
          const count = counts?.[comp];
          const isDisabled = !active && count !== undefined && count === 0 && comp !== "all";
          const activeBg = getSafeCompBg(comp, meta.color);
          const activeFg = getCompTextColor(activeBg);

          return (
            <button
              key={comp}
              role="tab"
              type="button"
              aria-selected={active}
              disabled={isDisabled}
              onClick={() => onChange(comp)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              style={
                active
                  ? {
                      backgroundColor: activeBg,
                      color: activeFg,
                      boxShadow: "0 1px 4px rgba(0, 0, 0, 0.16)",
                    }
                  : {
                      color: "var(--text-secondary)",
                    }
              }
            >
              <span>{getCompLabel(comp, lang, true)}</span>
              {count !== undefined && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[11px] tabular-nums"
                  style={
                    active
                      ? {
                          backgroundColor:
                            activeFg === "#111827"
                              ? "rgba(17,24,39,0.14)"
                              : "rgba(0,0,0,0.28)",
                          color: activeFg,
                        }
                      : { backgroundColor: "var(--surface)", color: "var(--text-secondary)" }
                  }
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* Right-edge scroll fade cue on mobile */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-px right-px w-8 rounded-r-2xl sm:hidden"
        style={{
          background: "linear-gradient(to left, var(--bg-secondary) 20%, transparent)",
        }}
      />
    </div>
  );
}
