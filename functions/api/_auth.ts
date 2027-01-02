import type { D1Database, PagesContext } from "./_types";

export function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...extraHeaders,
    },
  });
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For") ||
    "anon"
  )
    .split(",")[0]
    .trim()
    .slice(0, 64);
}

/**
 * Normalizes a page path to a single leading slash so protocol-relative paths
 * like `//evil.com` cannot be stored.
 */
export function sanitizePagePath(raw: unknown): string {
  if (typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed) return "/";
  return `/${trimmed.replace(/^\/+/, "")}`.slice(0, 300);
}

/**
 * Constant-time UTF-8 string comparison to prevent timing side-channels.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);

  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;

  for (let i = 0; i < maxLen; i += 1) {
    const aVal = i < aBytes.length ? aBytes[i] : 0;
    const bVal = i < bBytes.length ? bBytes[i] : 0;
    diff |= aVal ^ bVal;
  }

  return diff === 0;
}

/**
 * Extracts admin token from `Authorization: Bearer <token>` or `X-Admin-Token`.
 */
export function extractAdminToken(request: Request): string | null {
  const authHeader = request.headers.get("Authorization");
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  const headerToken = request.headers.get("X-Admin-Token");
  if (headerToken && headerToken.trim().length > 0) {
    return headerToken.trim();
  }

  return null;
}

const ADMIN_AUTH_MAX_FAILURES = 10;
const ADMIN_AUTH_WINDOW_SEC = 900;

/**
 * Strictly FAIL-CLOSED admin authentication guard with KV-backed failure throttling.
 * - If `env.ADMIN_TOKEN` is unset or empty, ALWAYS returns 503 Service Unavailable.
 * - If the client IP exceeded failed auth attempts, returns 429 Too Many Requests.
 * - If the request lacks a valid matching token, ALWAYS returns 401 Unauthorized.
 * - Returns `null` only when authenticated.
 */
export async function requireAdminAuth(context: PagesContext): Promise<Response | null> {
  const configuredToken = context.env.ADMIN_TOKEN?.trim();
  if (!configuredToken) {
    return jsonResponse(
      {
        ok: false,
        error: "Admin access is disabled: ADMIN_TOKEN is not configured.",
      },
      503
    );
  }

  const kv = context.env.CACHE_KV;
  const rateKey = `rl:admin-auth:${getClientIp(context.request)}`;
  let failedCount = 0;

  if (kv) {
    try {
      const rawCount = await kv.get(rateKey, { type: "text" });
      failedCount = rawCount ? Number(rawCount) || 0 : 0;
      if (failedCount >= ADMIN_AUTH_MAX_FAILURES) {
        return jsonResponse(
          {
            ok: false,
            error: "Too many failed authentication attempts. Please try again later.",
          },
          429,
          { "Retry-After": String(ADMIN_AUTH_WINDOW_SEC) }
        );
      }
    } catch {
      // Continue fail-closed token verification if KV is temporarily unavailable
    }
  }

  const providedToken = extractAdminToken(context.request);
  if (!providedToken || !timingSafeEqual(providedToken, configuredToken)) {
    if (kv) {
      context.waitUntil(
        kv
          .put(rateKey, String(failedCount + 1), {
            expirationTtl: ADMIN_AUTH_WINDOW_SEC,
          })
          .catch(() => undefined)
      );
    }

    return jsonResponse(
      {
        ok: false,
        error: "Unauthorized: invalid or missing admin credentials.",
      },
      401,
      { "WWW-Authenticate": 'Bearer realm="laligastats-admin"' }
    );
  }

  if (kv && failedCount > 0) {
    context.waitUntil(kv.delete(rateKey).catch(() => undefined));
  }

  return null;
}

export async function recordAdminAudit(
  db: D1Database | undefined,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown>,
  request: Request
): Promise<void> {
  if (!db) return;

  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For") ||
    "unknown";

  try {
    await db
      .prepare(
        `INSERT INTO admin_audit (action, target_type, target_id, details, actor, ip)
         VALUES (?, ?, ?, ?, 'admin', ?)`
      )
      .bind(action, targetType, targetId, JSON.stringify(details), ip)
      .run();
  } catch {
    // Non-fatal audit logging failure
  }
}
