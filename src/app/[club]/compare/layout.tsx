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
    title: `${meta.name} Compare`,
    description: `Compare ${meta.name} (${meta.nameTh}) across seasons and rivals in points, expected goals, attack, defense, and tactical output.`,
    canonicalPath: `/${club}/compare/`,
  });
}

export default function ClubCompareLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
