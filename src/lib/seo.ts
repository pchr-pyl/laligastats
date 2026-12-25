import fs from "fs";
import path from "path";
import type { Metadata } from "next";

export const SITE_URL = "https://laligastats.pages.dev";
export const SITE_NAME = "La Liga Stats";
export const DEFAULT_TITLE = "La Liga Stats — Spanish La Liga Club Analytics";
export const DEFAULT_DESCRIPTION =
  "Editorial bilingual (EN/TH) analytics platform for Spanish La Liga clubs: matchweek time-travel standings, expected goals (xG), tactical match reports, club dossiers, European campaigns, player & club comparisons, and tactical board studio.";

export const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "La Liga Stats — Spanish La Liga Club Analytics",
} as const;

export const BASE_OG: NonNullable<Metadata["openGraph"]> = {
  type: "website",
  siteName: SITE_NAME,
  locale: "en_US",
  alternateLocale: ["th_TH"],
  images: [OG_IMAGE],
};

interface RawClubEntry {
  slug?: string;
  name?: string;
  nameTh?: string;
  shortName?: string;
  stadium?: string;
  city?: string;
}

interface RawClubsFile {
  clubs?: RawClubEntry[];
}

let cachedClubMap: Map<string, RawClubEntry> | null = null;

function loadClubMap(): Map<string, RawClubEntry> {
  if (cachedClubMap) return cachedClubMap;
  const map = new Map<string, RawClubEntry>();
  const candidates = [
    path.join(process.cwd(), "data", "clubs.json"),
    path.join(process.cwd(), "public", "data", "clubs.json"),
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(raw) as RawClubsFile | RawClubEntry[];
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.clubs)
          ? parsed.clubs
          : [];
      for (const item of list) {
        if (item?.slug && !map.has(item.slug)) {
          map.set(item.slug, item);
        }
      }
      if (map.size > 0) break;
    } catch {
      // fall through to next candidate
    }
  }

  cachedClubMap = map;
  return map;
}

export function getClubMetaBySlug(slug: string): {
  slug: string;
  name: string;
  nameTh: string;
  stadium?: string;
  city?: string;
} {
  const found = loadClubMap().get(slug);
  if (found?.name) {
    return {
      slug,
      name: found.name,
      nameTh: found.nameTh || found.name,
      stadium: found.stadium,
      city: found.city,
    };
  }
  const titleCased = slug
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
  return {
    slug,
    name: titleCased || slug,
    nameTh: titleCased || slug,
  };
}

export function buildRouteMetadata({
  title,
  description,
  canonicalPath,
  noindex = false,
}: {
  title: string;
  description: string;
  canonicalPath?: string;
  noindex?: boolean;
}): Metadata {
  const normalizedPath = canonicalPath
    ? canonicalPath.endsWith("/")
      ? canonicalPath
      : `${canonicalPath}/`
    : undefined;
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;

  return {
    title,
    description,
    ...(normalizedPath && !noindex
      ? {
          alternates: {
            canonical: normalizedPath,
          },
        }
      : {}),
    ...(noindex
      ? {
          robots: {
            index: false,
            follow: false,
            nocache: true,
          },
        }
      : {}),
    openGraph: {
      ...BASE_OG,
      title: fullTitle,
      description,
      ...(normalizedPath && !noindex ? { url: `${SITE_URL}${normalizedPath}` } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [OG_IMAGE.url],
    },
  };
}

export function buildWebsiteJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
    inLanguage: ["en", "th"],
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/og-image.png`,
      },
    },
  };
}
