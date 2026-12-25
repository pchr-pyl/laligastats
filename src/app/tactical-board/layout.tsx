import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Tactical Board Studio",
  description:
    "Interactive football tactical board studio with La Liga club squads, formations, animated scenes, drawing arrows, and exportable diagrams.",
  canonicalPath: "/tactical-board/",
});

export default function TacticalBoardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
