import React from "react";
import { getStaticClubSlugs, hasClubRecords } from "@/lib/staticClubs";
import { ManagersClient } from "./ManagersClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export async function generateMetadata({ params }: { params: Promise<{ club: string }> }) {
  const { club } = await params;
  return hasClubRecords(club, "managers") ? {} : { robots: { index: false } };
}

export default async function ClubManagersPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <ManagersClient />;
}
