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
    <div
      role="tablist"
      aria-label="Competition filter"
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border p-1 ${className}`}
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border)",
      }}
    >
      {items.map((comp) => {
        const active = value === comp;
        const meta = COMP_META[comp];
        const count = counts?.[comp];
        const isDisabled = count !== undefined && count === 0 && comp !== "all";

        return (
          <button
            key={comp}
            role="tab"
            type="button"
            aria-selected={active}
            disabled={isDisabled}
            onClick={() => onChange(comp)}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            style={
              active
                ? {
                    backgroundColor: meta.color,
                    color: "#ffffff",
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
                className="rounded-full px-1.5 py-0.5 text-[10px] tabular-nums"
                style={
                  active
                    ? { backgroundColor: "rgba(255,255,255,0.22)", color: "#ffffff" }
                    : { backgroundColor: "var(--surface)", color: "var(--text-muted)" }
                }
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
