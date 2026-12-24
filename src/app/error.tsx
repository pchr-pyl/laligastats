"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const lang = useAppStore((s) => s.lang);

  useEffect(() => {
    console.error("Route error boundary caught:", error);
  }, [error]);

  return (
    <section
      role="alert"
      className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-4 py-12 text-center"
    >
      <div
        className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border"
        style={{
          backgroundColor: "var(--danger-soft)",
          borderColor: "var(--danger)",
          color: "var(--danger-text)",
        }}
      >
        <AlertTriangle size={32} aria-hidden="true" />
      </div>

      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
        {lang === "th" ? "เกิดข้อผิดพลาดในการแสดงผล" : "Something went wrong"}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
        {lang === "th"
          ? "ไม่สามารถโหลดข้อมูลหรือแสดงหน้านี้ได้ในขณะนี้ กรุณาลองใหม่อีกครั้งหรือกลับไปหน้าหลัก"
          : "We could not load or render this view right now. Please try again or return to the homepage."}
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: "var(--brand-fill)" }}
        >
          <RotateCcw size={16} aria-hidden="true" />
          <span>{lang === "th" ? "ลองใหม่อีกครั้ง" : "Try again"}</span>
        </button>

        <Link
          href="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors hover:border-[var(--brand-text)]"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--text)",
          }}
        >
          <Home size={16} aria-hidden="true" />
          <span>{lang === "th" ? "กลับหน้าหลัก" : "Back Home"}</span>
        </Link>
      </div>
    </section>
  );
}
