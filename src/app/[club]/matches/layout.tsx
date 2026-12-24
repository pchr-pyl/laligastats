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
    title: `${meta.name} Matches & Results`,
    description: `${meta.name} (${meta.nameTh}) La Liga match logs, scores, fixtures, xG timelines, and competition results.`,
    canonicalPath: `/${club}/matches/`,
  });
}

export default function ClubMatchesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
