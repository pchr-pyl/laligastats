import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "League Insights & Records",
  description:
    "Multi-season Spanish La Liga storylines, title races, goal timing trends, tactical records, and xG over/under-performance insights.",
  canonicalPath: "/insights/",
});

export default function InsightsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
