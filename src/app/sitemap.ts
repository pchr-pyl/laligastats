import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site";
import { getStaticClubSlugs, hasClubRecords } from "@/lib/staticClubs";

export const dynamic = "force-static";

const publicPages = ["/", "/recap2026/", "/insights/", "/europe/", "/clubs-compare/", "/players-compare/", "/tactical-board/"];
const clubSections = ["", "matches/", "season/", "attack/", "defense/", "misc/", "compare/"];

export default function sitemap(): MetadataRoute.Sitemap {
  const clubPages = getStaticClubSlugs().flatMap((slug) => [
    ...clubSections.map((section) => `/${slug}/${section}`),
    ...(["squad", "managers"] as const)
      .filter((section) => hasClubRecords(slug, section))
      .map((section) => `/${slug}/${section}/`),
  ]);
  return [...publicPages, ...clubPages].map((path) => ({ url: SITE_ORIGIN + path }));
}
