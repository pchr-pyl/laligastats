import React from "react";
import { ClubShell } from "@/components/ClubShell";
import { getStaticClubSlugs } from "@/lib/staticClubs";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ club: string }>;
}) {
  const { club } = await params;
  return <ClubShell slug={club}>{children}</ClubShell>;
}
