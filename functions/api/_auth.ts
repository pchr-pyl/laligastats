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
      ...extraHeaders,
    },
  });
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

/**
 * Strictly FAIL-CLOSED admin authentication guard.
 * - If `env.ADMIN_TOKEN` is unset or empty, ALWAYS returns 503 Service Unavailable.
 * - If the request lacks a valid matching token, ALWAYS returns 401 Unauthorized.
 * - Returns `null` only when authenticated.
 */
export function requireAdminAuth(context: PagesContext): Response | null {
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

  const providedToken = extractAdminToken(context.request);
  if (!providedToken || !timingSafeEqual(providedToken, configuredToken)) {
    return jsonResponse(
      {
        ok: false,
        error: "Unauthorized: invalid or missing admin credentials.",
      },
      401,
      { "WWW-Authenticate": 'Bearer realm="laligastats-admin"' }
    );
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
