import { jsonResponse } from "./_auth";
import type { PagesFunction } from "./_types";

interface TrackPayload {
  path?: unknown;
  referrer?: unknown;
  lang?: unknown;
  theme?: unknown;
  sessionId?: unknown;
}

export const onRequestPost: PagesFunction = async (context) => {
  let body: TrackPayload = {};
  try {
    body = (await context.request.json()) as TrackPayload;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const rawPath = typeof body.path === "string" ? body.path.trim() : "/";
  const path = (rawPath.startsWith("/") ? rawPath : `/${rawPath}`).slice(0, 300);
  const referrer =
    typeof body.referrer === "string" ? body.referrer.trim().slice(0, 500) : null;
  const lang = body.lang === "th" ? "th" : "en";
  const theme = body.theme === "dark" ? "dark" : "light";
  const sessionId =
    typeof body.sessionId === "string" ? body.sessionId.trim().slice(0, 120) : null;

  const userAgent = (context.request.headers.get("User-Agent") || "").slice(0, 300);
  const country = context.request.headers.get("CF-IPCountry") || null;

  if (!context.env.DB) {
    return jsonResponse({ ok: true, stored: false, mode: "local-unbound" }, 200);
  }

  try {
    await context.env.DB.prepare(
      `INSERT INTO pageviews (path, referrer, user_agent, country, lang, theme, session_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(path, referrer, userAgent, country, lang, theme, sessionId)
      .run();

    return jsonResponse({ ok: true, stored: true }, 200);
  } catch (err) {
    console.error("POST /api/track error:", err);
    return jsonResponse(
      {
        ok: false,
        error: "Failed to store pageview",
      },
      500
    );
  }
};
