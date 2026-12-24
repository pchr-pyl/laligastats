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
    title: `${meta.name} Squad`,
    description: `${meta.name} (${meta.nameTh}) La Liga squad statistics: minutes, goals, assists, expected goals, and player roles.`,
    canonicalPath: `/${club}/squad/`,
  });
}

export default function ClubSquadLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
