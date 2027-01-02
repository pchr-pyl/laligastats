import { getClientIp, jsonResponse, sanitizePagePath } from "./_auth";
import type { PagesFunction } from "./_types";

type FeedbackCategory = "bug" | "suggestion" | "other";

interface FeedbackPayload {
  category?: unknown;
  message?: unknown;
  email?: unknown;
  screenshotDataUrl?: unknown;
  pagePath?: unknown;
  lang?: unknown;
}

const VALID_CATEGORIES = new Set<FeedbackCategory>(["bug", "suggestion", "other"]);
const MAX_SCREENSHOT_BYTES = 2_500_000;
const MAX_FEEDBACK_BODY_BYTES = 3_000_000;
const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_SEC = 600;

export const onRequestPost: PagesFunction = async (context) => {
  const contentLength = context.request.headers.get("Content-Length");
  if (contentLength && Number(contentLength) > MAX_FEEDBACK_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "Payload exceeds maximum size limit" }, 413);
  }

  let body: FeedbackPayload = {};
  try {
    body = (await context.request.json()) as FeedbackPayload;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const category =
    typeof body.category === "string" &&
    VALID_CATEGORIES.has(body.category as FeedbackCategory)
      ? (body.category as FeedbackCategory)
      : null;

  if (!category) {
    return jsonResponse(
      { ok: false, error: "Category must be one of: bug, suggestion, other" },
      400
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length < 3 || message.length > 4000) {
    return jsonResponse(
      { ok: false, error: "Message must be between 3 and 4000 characters" },
      400
    );
  }

  const email =
    typeof body.email === "string" && body.email.trim().length > 0
      ? body.email.trim().slice(0, 200)
      : null;

  if (context.env.CACHE_KV) {
    const clientIp = getClientIp(context.request);
    const rateKey = `rl:feedback:${clientIp}`;
    try {
      const currentRaw = await context.env.CACHE_KV.get(rateKey, { type: "text" });
      const count = currentRaw ? Number(currentRaw) || 0 : 0;
      if (count >= RATE_LIMIT_MAX) {
        return jsonResponse(
          { ok: false, error: "Too many submissions. Please try again later." },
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

  let screenshotDataUrl: string | null = null;
  if (typeof body.screenshotDataUrl === "string" && body.screenshotDataUrl.length > 0) {
    if (!RASTER_DATA_URL_RE.test(body.screenshotDataUrl)) {
      return jsonResponse(
        { ok: false, error: "Invalid screenshot format. Allowed types: PNG, JPEG, WebP." },
        400
      );
    }
    if (body.screenshotDataUrl.length > MAX_SCREENSHOT_BYTES) {
      return jsonResponse({ ok: false, error: "Screenshot exceeds 2.5MB limit" }, 413);
    }
    screenshotDataUrl = body.screenshotDataUrl;
  }

  const pagePath = sanitizePagePath(body.pagePath);
  const lang = body.lang === "th" ? "th" : "en";
  const userAgent = (context.request.headers.get("User-Agent") || "").slice(0, 300);

  if (!context.env.DB) {
    return jsonResponse(
      { ok: true, stored: false, mode: "local-unbound", id: null },
      200
    );
  }

  try {
    const result = await context.env.DB.prepare(
      `INSERT INTO feedback (category, message, email, screenshot_data_url, page_path, lang, user_agent, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open')`
    )
      .bind(category, message, email, screenshotDataUrl, pagePath, lang, userAgent)
      .run();

    const insertedId = result.meta?.last_row_id ?? null;

    if (context.env.CACHE_KV) {
      context.waitUntil(
        context.env.CACHE_KV.put(
          "feedback:latest",
          JSON.stringify({
            id: insertedId,
            category,
            pagePath,
            createdAt: new Date().toISOString(),
          }),
          { expirationTtl: 3600 }
        ).catch(() => undefined)
      );
    }

    return jsonResponse({ ok: true, stored: true, id: insertedId }, 201);
  } catch (err) {
    console.error("POST /api/feedback error:", err);
    return jsonResponse(
      {
        ok: false,
        error: "Failed to save feedback",
      },
      500
    );
  }
};
