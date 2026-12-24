import type { ClubDossierData } from "./types";
import fs from "fs";
import path from "path";

export const FALLBACK_CLUB_SLUGS: readonly string[] = [
  "barcelona",
  "real-madrid",
  "atletico-madrid",
  "athletic-club",
  "real-betis",
  "sevilla",
  "real-sociedad",
  "alaves",
  "racing-santander",
  "villarreal",
  "espanyol",
  "osasuna",
  "deportivo-la-coruna",
  "rayo-vallecano",
  "celta-vigo",
  "valencia",
  "getafe",
  "levante",
  "elche",
  "malaga",
  "girona",
  "mallorca",
  "las-palmas",
  "leganes",
  "real-valladolid",
  "granada",
  "cadiz",
  "almeria",
  "eibar",
  "huesca",
  "real-oviedo",
  "sporting-gijon",
  "cordoba",
] as const;

interface RawClubsJson {
  clubs?: Array<{ slug?: string }>;
}

/**
 * Returns all La Liga club slugs for Next.js static export (`generateStaticParams`).
 * Reads `data/clubs.json` (and `public/data/clubs.json` fallback) at build time
 * and merges with the built-in 33-club fallback list.
 */
export function getStaticClubSlugs(): string[] {
  const slugSet = new Set<string>(FALLBACK_CLUB_SLUGS);

  const candidates = [
    path.join(process.cwd(), "data", "clubs.json"),
    path.join(process.cwd(), "public", "data", "clubs.json"),
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(raw) as RawClubsJson | Array<{ slug?: string }>;
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.clubs)
          ? parsed.clubs
          : [];
      for (const item of list) {
        if (item && typeof item.slug === "string" && item.slug.trim()) {
          slugSet.add(item.slug.trim());
        }
      }
    } catch {
      // Fall back safely to merged built-in list
    }
  }

  return Array.from(slugSet).sort((a, b) => a.localeCompare(b));
}

/** Match the empty states in ManagersClient and SquadClient at export time. */
export function hasClubRecords(slug: string, section: "managers" | "squad"): boolean {
  if (!/^[a-z0-9-]+$/.test(slug)) return false;
  const file = path.join(process.cwd(), "public", "data", "club", slug + ".json");
  const dossier: ClubDossierData = JSON.parse(fs.readFileSync(file, "utf8"));
  if (section === "managers") return dossier.managers.length > 0;
  if (dossier.wages?.players?.length) return true;
  return Array.isArray(dossier.squad)
    ? dossier.squad.length > 0
    : Object.values(dossier.squad).some((players) => players.length > 0);
}
