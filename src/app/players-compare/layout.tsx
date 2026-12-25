import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Players Comparison",
  description:
    "Head-to-head La Liga player comparison across goals, assists, expected goals, minutes, per-90 rates, and radar profiles.",
  canonicalPath: "/players-compare/",
});

export default function PlayersCompareLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
