import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { MatchesClient } from "./MatchesClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubMatchesPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <MatchesClient />;
}
