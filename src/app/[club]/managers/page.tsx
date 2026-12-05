import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { ManagersClient } from "./ManagersClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubManagersPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <ManagersClient />;
}
