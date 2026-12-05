import React from "react";
import { getStaticClubSlugs } from "@/lib/staticClubs";
import { AttackClient } from "./AttackClient";

export function generateStaticParams() {
  return getStaticClubSlugs().map((club) => ({ club }));
}

export default async function ClubAttackPage({
  params,
}: {
  params: Promise<{ club: string }>;
}) {
  await params;
  return <AttackClient />;
}
