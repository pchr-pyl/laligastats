import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { DefenseClient } from "./DefenseClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubDefensePage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <DefenseClient />;
}
