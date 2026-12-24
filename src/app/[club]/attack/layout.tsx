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
    title: `${meta.name} Attack & xG`,
    description: `${meta.name} (${meta.nameTh}) La Liga attacking analytics: expected goals (xG), shots, chance creation, finishing trends, and scoring breakdowns.`,
    canonicalPath: `/${club}/attack/`,
  });
}

export default function ClubAttackLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
