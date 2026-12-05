import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { MiscClient } from "./MiscClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubMiscPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <MiscClient />;
}
