import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { OverviewClient } from "./OverviewClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubOverviewPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <OverviewClient />;
}
