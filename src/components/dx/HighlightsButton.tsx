"use client";

import { Play } from "lucide-react";
import { highlightsFor, type HighlightsMatch } from "@/lib/highlights";
import { t } from "@/lib/i18n";
import { useAppStore } from "@/store/useAppStore";

/** Opens the match highlights on YouTube. Renders nothing until the match has finished. */
export function HighlightsButton({ match }: { match: HighlightsMatch }) {
  const lang = useAppStore((s) => s.lang);
  const link = highlightsFor(match);
  if (!link) return null;
  const label = t(lang, link.verified ? "match.watchHighlights" : "match.findHighlights");
  return (
    <a
      className="dx-btn dx-btn-video"
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t(lang, "match.highlightsAria", { label })}
    >
      <Play size={15} fill="currentColor" aria-hidden />
      <span>{label}</span>
    </a>
  );
}
