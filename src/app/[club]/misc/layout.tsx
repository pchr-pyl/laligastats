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
    title: `${meta.name} Misc & Records`,
    description: `${meta.name} (${meta.nameTh}) discipline, penalties, possession, attendance, and miscellaneous La Liga statistics.`,
    canonicalPath: `/${club}/misc/`,
  });
}

export default function ClubMiscLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
