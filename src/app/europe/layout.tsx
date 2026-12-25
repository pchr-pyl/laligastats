import type { Metadata } from "next";
import { buildRouteMetadata } from "@/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Spanish Clubs in Europe",
  description:
    "UEFA Champions League, Europa League, and Conference League campaign archive, trophy history, and stage matrix for La Liga clubs.",
  canonicalPath: "/europe/",
});

export default function EuropeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
