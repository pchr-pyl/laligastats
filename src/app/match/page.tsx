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
      <div className="dx">
        <div className="dx-notice">
          <h1>{t(lang, "match.notFoundTitle")}</h1>
          <p>{t(lang, "match.notFoundDesc")}</p>
          <Link prefetch={false} href="/" className="dx-btn dx-btn-solid">
            <ArrowLeft size={14} aria-hidden />
            <span>{t(lang, "match.backHome")}</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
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
        <div className="dx" aria-busy="true">
          <div className="dx-skel" />
        </div>
      }
    >
      <MatchPageContent />
    </Suspense>
  );
}
