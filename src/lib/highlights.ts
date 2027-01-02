import verified from "@/data/highlights.json";
import type { MatchDetailData } from "./types";

/**
 * Verified videos live in src/data/highlights.json as `{ "<match id>": "<https YouTube URL>" }`.
 * The file is maintained by hand. It sits outside data/ and public/data/, which the pipeline
 * regenerates, and no script writes to it, so a refresh or rebuild leaves it alone.
 */
const VERIFIED: Record<string, string> = verified;

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

/** Returns the normalised URL, or null for anything that is not an https YouTube address. */
export function youtubeUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw.trim());
    const ok =
      url.protocol === "https:" && YOUTUBE_HOSTS.has(url.hostname) && !url.port && !url.username && !url.password;
    return ok ? url.href : null;
  } catch {
    return null;
  }
}

export type HighlightsMatch = Pick<MatchDetailData, "id" | "status" | "competition" | "season"> & {
  home: { name: string; goals: number | null };
  away: { name: string; goals: number | null };
};

/** The verified video if there is one, otherwise a YouTube search; null until the match has finished. */
export function highlightsFor(m: HighlightsMatch): { url: string; verified: boolean } | null {
  if (m.status !== "played" || m.home.goals == null || m.away.goals == null) return null;
  const video = Object.hasOwn(VERIFIED, m.id) ? youtubeUrl(VERIFIED[m.id]) : null;
  if (video) return { url: video, verified: true };
  const query = `${m.home.name} ${m.home.goals}-${m.away.goals} ${m.away.name} ${m.competition} ${m.season} highlights`;
  return {
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
    verified: false,
  };
}
