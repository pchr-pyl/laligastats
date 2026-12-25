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
    title: `${meta.name} Defense & xGA`,
    description: `${meta.name} (${meta.nameTh}) La Liga defensive analytics: expected goals against (xGA), clean sheets, shots conceded, pressing, and goalkeeping trends.`,
    canonicalPath: `/${club}/defense/`,
  });
}

export default function ClubDefenseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
