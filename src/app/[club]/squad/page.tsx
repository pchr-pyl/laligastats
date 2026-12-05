import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { SquadClient } from "./SquadClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubSquadPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <SquadClient />;
}
