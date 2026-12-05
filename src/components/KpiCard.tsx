"use client";

import React from "react";
import Link from "next/link";

export interface KpiCardProps {
  label: string;
  title: string;
  value: string | number;
  subtitle?: string;
  accentColor?: string;
  clubLogo?: string | null;
  clubName?: string;
  href?: string;
  onClick?: () => void;
  className?: string;
}

export function KpiCard({
  label,
  title,
  value,
  subtitle,
  accentColor = "var(--brand)",
  clubLogo,
  clubName,
  href,
  onClick,
  className = "",
}: KpiCardProps) {
  const cardContent = (
    <div
      className={`card-surface flex h-full flex-col justify-between gap-3 p-4 transition-all ${
        href || onClick ? "hover:-translate-y-0.5 hover:shadow-md cursor-pointer" : ""
      } ${className}`}
      style={{
        borderTopWidth: "3px",
        borderTopStyle: "solid",
        borderTopColor: accentColor,
      }}
      onClick={onClick}
    >
      {/* Top Row: Uppercase muted label + optional club logo top-right */}
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
          {label}
        </span>
        {clubLogo && (
          <img
            src={clubLogo}
            alt={clubName || title}
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 object-contain"
          />
        )}
      </div>

      {/* Bottom Row: Title bottom-left + Trirong serif value bottom-right */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[var(--text)]">
            {title}
          </div>
          {subtitle && (
            <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
              {subtitle}
            </div>
          )}
        </div>
        <div className="shrink-0 font-display text-2xl font-bold leading-none tabular-nums text-[var(--text)] sm:text-[26px]">
          {value}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus:outline-none">
        {cardContent}
      </Link>
    );
  }

  return cardContent;
}
