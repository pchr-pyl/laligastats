"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { useAppStore } from "@/store/useAppStore";
import { t } from "@/lib/i18n";

function MatchPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lang = useAppStore((s) => s.lang);
  const matchId = searchParams.get("id") || searchParams.get("match");

  if (!matchId || !matchId.trim()) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <div className="card-surface flex flex-col items-center gap-3 p-8 text-center">
          <h1 className="font-display text-2xl font-bold text-[var(--text)]">
            {t(lang, "match.notFoundTitle")}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {t(lang, "match.notFoundDesc")}
          </p>
          <Link
            href="/"
            className="mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--brand-fill)" }}
          >
            <ArrowLeft size={14} />
            <span>{t(lang, "match.backHome")}</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="py-2">
      <h1 className="sr-only">
        {lang === "th" ? "รายงานการแข่งขันลาลีกา" : "La Liga Match Report"}
      </h1>
      <MatchDetailModal
        matchId={matchId.trim()}
        standalone
        onClose={() => router.push("/")}
      />
    </div>
  );
}

export default function MatchStandalonePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1060px] py-8" aria-busy="true">
          <div className="card-surface h-[680px] animate-pulse" />
        </div>
      }
    >
      <MatchPageContent />
    </Suspense>
  );
}
