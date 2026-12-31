"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { formatDecimal, formatInt } from "@/lib/format";
import { Crest } from "@/components/dx/bits";
import { RECAP_2026 } from "@/data/recap2026";

const SESSION_KEY = "laligastats-recap2026-dismissed";

export function BestOf2026Modal({ suppress = false }: { suppress?: boolean }) {
  const lang = useAppStore((s) => s.lang);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const dismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Ignore storage access errors in restricted browsing contexts
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (suppress) {
      setOpen(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") return;
    } catch {
      // Proceed if sessionStorage is unavailable
    }
    setOpen(true);
  }, [suppress]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const leader = RECAP_2026.calendarTable[0];
  const topGa = RECAP_2026.attackingKings.ga[0];
  const topScorer = RECAP_2026.attackingKings.goals[0];

  return (
    <dialog
      ref={dialogRef}
      className="dx-pop"
      aria-labelledby="best-of-2026-title"
      aria-describedby="best-of-2026-desc"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) dismiss();
      }}
    >
      {open && (
        <div className="dx-pop-card">
          <div className="dx-pop-head">
            <div className="dx-pop-top">
              <p className="dx-hero-badge">
                <i aria-hidden data-live />
                <Sparkles size={13} aria-hidden />
                {lang === "th"
                  ? "ที่สุดแห่งปี 2026 · ลาลีกา"
                  : "BEST OF 2026 · LA LIGA"}
              </p>
              <button
                type="button"
                className="dx-pop-close"
                onClick={dismiss}
                aria-label={lang === "th" ? "ปิดหน้าต่างสรุปปี 2026" : "Close 2026 recap modal"}
              >
                <X size={19} aria-hidden />
              </button>
            </div>

            <h2 id="best-of-2026-title">
              {lang === "th" ? "สรุปที่สุดลาลีกาปี 2026" : "Best of 2026 Recap"}
            </h2>
            <p id="best-of-2026-desc" className="dx-pop-lede">
              {lang === "th"
                ? `รวมสถิติปีปฏิทิน ${formatInt(RECAP_2026.window.totalMatches)} นัด ${formatInt(RECAP_2026.window.totalGoals)} ประตู — ราชาเกมรุก ตาราง 23 ทีม ความคม xG คัมแบ็ก สถิติต่อเนื่อง แจ็คผู้ฆ่ายักษ์ พลิกล็อก และแฮตทริก`
                : `${formatInt(RECAP_2026.window.totalMatches)} league matches, ${formatInt(RECAP_2026.window.totalGoals)} goals — attacking kings, 23-club table, xG efficiency, comebacks, streaks, Giant Killers, upsets & hat-tricks.`}
            </p>
          </div>

          <div className="dx-pop-body">
            <ul className="dx-pop-stats">
              <li>
                <span className="dx-pop-stat-label">
                  {lang === "th" ? "แชมป์ปีปฏิทิน" : "Calendar-Year #1"}
                </span>
                <strong className="dx-pop-stat-val">
                  {formatInt(leader.pts)}
                  <small>{lang === "th" ? "แต้ม" : "pts"}</small>
                </strong>
                <span className="dx-pop-stat-sub">
                  <Crest slug={leader.slug} size={18} />
                  <span>
                    {lang === "th" ? leader.nameTh : leader.name} ·{" "}
                    {formatDecimal(leader.ppg)} PPG
                  </span>
                </span>
              </li>

              <li>
                <span className="dx-pop-stat-label">
                  {lang === "th" ? "G+A สูงสุด" : "Most G+A"}
                </span>
                <strong className="dx-pop-stat-val">
                  {formatInt(topGa.value)}
                  <small>G+A</small>
                </strong>
                <span className="dx-pop-stat-sub">
                  <Crest slug={topGa.clubSlug} size={18} />
                  <span>
                    {topGa.player} ({formatInt(topGa.goals)}G · {formatInt(topGa.assists)}A)
                  </span>
                </span>
              </li>

              <li>
                <span className="dx-pop-stat-label">
                  {lang === "th" ? "ดาวซัลโว 2026" : "Top Scorer"}
                </span>
                <strong className="dx-pop-stat-val">
                  {formatInt(topScorer.value)}
                  <small>{lang === "th" ? "ประตู" : "goals"}</small>
                </strong>
                <span className="dx-pop-stat-sub">
                  <Crest slug={topScorer.clubSlug} size={18} />
                  <span>
                    {topScorer.player} · {lang === "th" ? topScorer.clubNameTh : topScorer.clubName}
                  </span>
                </span>
              </li>
            </ul>

            <p className="dx-pop-scope">
              {lang === "th"
                ? "นับเฉพาะเกมลาลีกา 1 ม.ค. – 31 ธ.ค. 2026 (Europe/Madrid) ครอบคลุมฤดูกาล 2025/26 และ 2026/27"
                : "La Liga matches only · Jan 1 – Dec 31, 2026 (Europe/Madrid), spanning 2025/26 & 2026/27."}
            </p>

            <div className="dx-pop-actions">
              <Link
                prefetch={false}
                href="/recap2026/"
                className="dx-btn dx-btn-accent"
                onClick={dismiss}
              >
                <span>{lang === "th" ? "เปิดดูสรุปปี 2026" : "Explore 2026 Recap"}</span>
                <ArrowRight size={17} aria-hidden />
              </Link>
              <button
                type="button"
                className="dx-btn"
                onClick={dismiss}
              >
                {lang === "th" ? "ไว้ทีหลัง" : "Maybe later"}
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
