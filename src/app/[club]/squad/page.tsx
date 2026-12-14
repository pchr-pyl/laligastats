import React from "react";
import { getStaticClubSlugs, hasClubRecords } from "@/lib/staticClubs";
import { SquadClient } from "./SquadClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }) {
  const { club } = await params;
  return hasClubRecords(club, "squad") ? {} : { robots: { index: false } };
}

export default async function ClubSquadPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <SquadClient />;
}
