import React from "react";
import type { Metadata } from "next";
import { buildRouteMetadata, getClubMetaBySlug } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ club: string }>;
}): Promise<Metadata> {
  const { club } = await params;
  const meta = getClubMetaBySlug(club);
  return buildRouteMetadata({
    title: `${meta.name} Seasons Archive`,
    description: `${meta.name} (${meta.nameTh}) season-by-season La Liga archive: finishes, points, PPG, goals, xG, and multi-year trajectory.`,
    canonicalPath: `/${club}/season/`,
  });
}

export default function ClubSeasonLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
