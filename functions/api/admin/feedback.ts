import { jsonResponse, recordAdminAudit, requireAdminAuth } from "../_auth";
import type { PagesFunction } from "../_types";

type FeedbackStatus = "open" | "resolved" | "archived";
const VALID_STATUSES = new Set<FeedbackStatus>(["open", "resolved", "archived"]);

interface PatchPayload {
  id?: unknown;
  status?: unknown;
  adminNote?: unknown;
}

interface ScreenshotRow {
  id: number;
  screenshot_data_url: string | null;
}

export const onRequestGet: PagesFunction = async (context) => {
  const authError = await requireAdminAuth(context);
  if (authError) return authError;

  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ ok: false, error: "Database binding DB is not configured" }, 503);
  }

  const url = new URL(context.request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: "Valid feedback id is required" }, 400);
  }

  try {
    const row = await db
      .prepare(`SELECT id, screenshot_data_url FROM feedback WHERE id = ?`)
      .bind(id)
      .first<ScreenshotRow>();

    if (!row) {
      return jsonResponse({ ok: false, error: "Feedback item not found" }, 404);
    }

    return jsonResponse(
      {
        ok: true,
        id: row.id,
        screenshotDataUrl: row.screenshot_data_url ?? null,
      },
      200
    );
  } catch (err) {
    console.error("GET /api/admin/feedback error:", err);
    return jsonResponse(
      {
        ok: false,
        error: "Failed to load feedback screenshot",
      },
      500
    );
  }
};

export const onRequestPatch: PagesFunction = async (context) => {
  const authError = await requireAdminAuth(context);
  if (authError) return authError;

  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ ok: false, error: "Database binding DB is not configured" }, 503);
  }

  let body: PatchPayload = {};
  try {
    body = (await context.request.json()) as PatchPayload;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: "Valid feedback id is required" }, 400);
  }

  const status =
    typeof body.status === "string" && VALID_STATUSES.has(body.status as FeedbackStatus)
      ? (body.status as FeedbackStatus)
      : null;
  if (!status) {
    return jsonResponse(
      { ok: false, error: "status must be one of: open, resolved, archived" },
      400
    );
  }

  const adminNote =
    typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 1000) : null;

  try {
    const result = await db
      .prepare(
        `UPDATE feedback
         SET status = ?,
             admin_note = COALESCE(?, admin_note),
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      )
      .bind(status, adminNote, id)
      .run();

    if ((result.meta?.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: "Feedback item not found" }, 404);
    }

    context.waitUntil(
      recordAdminAudit(
        db,
        "feedback.update",
        "feedback",
        String(id),
        { status, hasNote: adminNote !== null },
        context.request
      )
    );

    return jsonResponse({ ok: true, id, status }, 200);
  } catch (err) {
    console.error("PATCH /api/admin/feedback error:", err);
    return jsonResponse(
      {
        ok: false,
        error: "Failed to update feedback",
      },
      500
    );
  }
};

export const onRequestDelete: PagesFunction = async (context) => {
  const authError = await requireAdminAuth(context);
  if (authError) return authError;

  const db = context.env.DB;
  if (!db) {
    return jsonResponse({ ok: false, error: "Database binding DB is not configured" }, 503);
  }

  const url = new URL(context.request.url);
  let idParam = url.searchParams.get("id");
  if (!idParam) {
    try {
      const body = (await context.request.json()) as { id?: unknown };
      if (body && body.id !== undefined) {
        idParam = String(body.id);
      }
    } catch {
      // ignore empty body
    }
  }

  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: "Valid feedback id is required" }, 400);
  }

  try {
    const result = await db
      .prepare(`DELETE FROM feedback WHERE id = ?`)
      .bind(id)
      .run();

    if ((result.meta?.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: "Feedback item not found" }, 404);
    }

    context.waitUntil(
      recordAdminAudit(db, "feedback.delete", "feedback", String(id), {}, context.request)
    );

    return jsonResponse({ ok: true, id, deleted: true }, 200);
  } catch (err) {
    console.error("DELETE /api/admin/feedback error:", err);
    return jsonResponse(
      {
        ok: false,
        error: "Failed to delete feedback",
      },
      500
    );
  }
};
