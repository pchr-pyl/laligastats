import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Clubs Comparison",
  description:
    "Compare Spanish La Liga clubs head-to-head across points, expected goals (xG), attack, defense, possession, and multi-season performance.",
  canonicalPath: "/clubs-compare/",
});

export default function ClubsCompareLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
