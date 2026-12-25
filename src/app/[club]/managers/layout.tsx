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
    title: `${meta.name} Managers`,
    description: `${meta.name} (${meta.nameTh}) managerial history in La Liga: tenure records, win rate, PPG, and tactical eras.`,
    canonicalPath: `/${club}/managers/`,
  });
}

export default function ClubManagersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
