import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Best of 2026 — La Liga Calendar-Year Recap",
  description:
    "Verified 2026 calendar-year Spanish La Liga recap (Jan 1 – Dec 31, 2026): Attacking Kings, 23-club calendar-year table, biggest team carriers, match highlights, and methodology.",
  canonicalPath: "/recap2026/",
});

export default function Recap2026Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
