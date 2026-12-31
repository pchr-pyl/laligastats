import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Best of 2026 — La Liga Calendar-Year Recap",
  description:
    "Verified 2026 calendar-year Spanish La Liga recap (Jan 1 – Dec 31, 2026): Attacking Kings, 23-club calendar-year table, biggest team carriers, xG over/underperformers, comebacks & late drama, streaks & H1/H2 swings, home/away splits, Top-5 mini-league, Giant Killers, xG upsets, hat-tricks & discipline.",
  canonicalPath: "/recap2026/",
});

export default function Recap2026Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
