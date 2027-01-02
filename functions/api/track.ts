import { getClientIp, jsonResponse, sanitizePagePath } from "./_auth";
import type { PagesFunction } from "./_types";

interface TrackPayload {
  path?: unknown;
  referrer?: unknown;
  lang?: unknown;
  theme?: unknown;
  sessionId?: unknown;
}

const ALLOWED_TRACK_ORIGIN_RE = /^https:\/\/(?:[a-z0-9-]+\.)?laligastats\.pages\.dev$/i;
const MAX_TRACK_BODY_BYTES = 4096;
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT_WINDOW_SEC = 60;

function isTrustedTrackOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin !== null) {
    return ALLOWED_TRACK_ORIGIN_RE.test(origin.trim());
  }

  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      return ALLOWED_TRACK_ORIGIN_RE.test(refOrigin);
    } catch {
      return false;
    }
  }

  return false;
}

export const onRequestPost: PagesFunction = async (context) => {
  if (!isTrustedTrackOrigin(context.request)) {
    return jsonResponse({ ok: false, error: "Forbidden origin" }, 403);
  }

  const contentLength = context.request.headers.get("Content-Length");
  if (contentLength && Number(contentLength) > MAX_TRACK_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "Payload too large" }, 413);
  }

  if (context.env.CACHE_KV) {
    const clientIp = getClientIp(context.request);
    const rateKey = `rl:track:${clientIp}`;
    try {
      const currentRaw = await context.env.CACHE_KV.get(rateKey, { type: "text" });
      const count = currentRaw ? Number(currentRaw) || 0 : 0;
      if (count >= RATE_LIMIT_MAX) {
        return jsonResponse(
          { ok: false, error: "Too many tracking requests" },
          429,
          { "Retry-After": String(RATE_LIMIT_WINDOW_SEC) }
        );
      }
      await context.env.CACHE_KV.put(rateKey, String(count + 1), {
        expirationTtl: RATE_LIMIT_WINDOW_SEC,
      });
    } catch {
      // Fail open gracefully if KV rate-limit counter is unavailable
    }
  }

  let body: TrackPayload = {};
  try {
    const rawBody = await context.request.text();
    if (rawBody.length > MAX_TRACK_BODY_BYTES) {
      return jsonResponse({ ok: false, error: "Payload too large" }, 413);
    }
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
    }
    body = parsed as TrackPayload;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const path = sanitizePagePath(body.path);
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
