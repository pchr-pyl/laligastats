import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { CompareClient } from "./CompareClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubComparePage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <CompareClient />;
}
