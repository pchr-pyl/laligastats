"use client";

import Link from "next/link";
import { ArrowLeft, Compass, Home, BarChart3 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

export default function NotFound() {
  const lang = useAppStore((s) => s.lang);

  return (
    <section className="mx-auto flex min-h-[65dvh] max-w-xl flex-col items-center justify-center px-4 py-12 text-center">
      <div
        className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border"
        style={{
          backgroundColor: "var(--brand-soft)",
          borderColor: "var(--border)",
          color: "var(--brand-text)",
        }}
      >
        <Compass size={32} aria-hidden="true" />
      </div>

      <p
        className="text-xs font-bold tracking-[0.14em] uppercase"
        style={{ color: "var(--brand-text)" }}
      >
        HTTP 404
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {lang === "th" ? "ไม่พบหน้าที่คุณต้องการ" : "Page Not Found"}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
        {lang === "th"
          ? "ลิงก์นี้อาจถูกย้าย เปลี่ยนชื่อ หรือไม่มีอยู่ในคลังข้อมูล La Liga Stats"
          : "This route may have moved, been renamed, or does not exist in the La Liga Stats archive."}
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: "var(--brand-fill)" }}
        >
          <Home size={16} aria-hidden="true" />
          <span>{lang === "th" ? "กลับหน้าหลัก" : "Back to Standings"}</span>
        </Link>

        <Link
          href="/insights/"
          className="inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors hover:border-[var(--brand-text)]"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          <BarChart3 size={16} aria-hidden="true" />
          <span>{lang === "th" ? "สำรวจอินไซต์" : "Explore Insights"}</span>
        </Link>
      </div>

      <Link
        href="/clubs-compare/"
        className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--brand-text)]"
      >
        <ArrowLeft size={13} aria-hidden="true" />
        <span>
          {lang === "th" ? "เปรียบเทียบสโมสรลาลีกา" : "Compare La Liga clubs"}
        </span>
      </Link>
    </section>
  );
}
