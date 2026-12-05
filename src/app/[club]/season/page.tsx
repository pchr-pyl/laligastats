import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { SeasonClient } from "./SeasonClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubSeasonPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <SeasonClient />;
}
