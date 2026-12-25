import React from "react";
import type { Metadata } from "next";
import { ClubShell } from "@/components/ClubShell";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { SITE_URL, buildRouteMetadata, getClubMetaBySlug } from "@/lib/seo";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ club: string }>;
}): Promise<Metadata> {
  const { club } = await params;
  const meta = getClubMetaBySlug(club);
  return buildRouteMetadata({
    title: `${meta.name} Stats & Analytics`,
    description: `${meta.name} (${meta.nameTh}) La Liga dossier: multi-season standings, expected goals (xG), attack & defense metrics, squad data, match results, managers, and tactical trends.`,
    canonicalPath: `/${club}/`,
  });
}

export default async function ClubLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ club: string }>;
}) {
  const { club } = await params;
  const meta = getClubMetaBySlug(club);
  const teamJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SportsTeam",
    name: meta.name,
    sport: "Football",
    memberOf: {
      "@type": "SportsOrganization",
      name: "La Liga",
    },
    url: `${SITE_URL}/${club}/`,
    ...(meta.stadium
      ? {
          location: {
            "@type": "StadiumOrArena",
            name: meta.stadium,
            ...(meta.city ? { addressLocality: meta.city } : {}),
          },
        }
      : {}),
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: teamJsonLd }}
      />
      <ClubShell slug={club}>{children}</ClubShell>
    </>
  );
}
