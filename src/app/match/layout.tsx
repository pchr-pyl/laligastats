import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Match Report",
  description:
    "Full La Liga match report with scores, xG flow, shot maps, lineups, team statistics, player stats, and passing networks.",
  canonicalPath: "/match/",
});

export default function MatchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
