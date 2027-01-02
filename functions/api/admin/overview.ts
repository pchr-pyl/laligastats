import { jsonResponse, requireAdminAuth } from "../_auth";
import type { PagesFunction } from "../_types";

interface CountRow {
  total: number;
  sessions: number;
}

interface TopPageRow {
  path: string;
  views: number;
}

interface DailyTrendRow {
  day: string;
  views: number;
}

interface StatusCountRow {
  status: string;
  count: number;
}

interface FeedbackDbRow {
  id: number;
  category: "bug" | "suggestion" | "other";
  message: string;
  email: string | null;
  has_screenshot: number;
  page_path: string;
  lang: string;
  status: "open" | "resolved" | "archived";
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

export const onRequestGet: PagesFunction = async (context) => {
  const authError = await requireAdminAuth(context);
  if (authError) return authError;

  const db = context.env.DB;
  if (!db) {
    return jsonResponse({
      ok: true,
      dbBound: false,
      stats: {
        views7d: 0,
        views30d: 0,
        sessions7d: 0,
        sessions30d: 0,
        topPages: [],
        dailyTrend: [],
      },
      countsByStatus: { open: 0, resolved: 0, archived: 0 },
      feedback: [],
    });
  }

  const url = new URL(context.request.url);
  const statusFilter = url.searchParams.get("status");
  const validStatus =
    statusFilter === "open" || statusFilter === "resolved" || statusFilter === "archived"
      ? statusFilter
      : null;

  try {
    const [row7d, row30d, topPagesRes, trendRes, statusCountsRes, feedbackRes] =
      await Promise.all([
        db
          .prepare(
            `SELECT COUNT(*) AS total, COUNT(DISTINCT COALESCE(session_id, CAST(id AS TEXT))) AS sessions
             FROM pageviews
             WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')`
          )
          .first<CountRow>(),
        db
          .prepare(
            `SELECT COUNT(*) AS total, COUNT(DISTINCT COALESCE(session_id, CAST(id AS TEXT))) AS sessions
             FROM pageviews
             WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')`
          )
          .first<CountRow>(),
        db
          .prepare(
            `SELECT path, COUNT(*) AS views
             FROM pageviews
             WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')
             GROUP BY path
             ORDER BY views DESC
             LIMIT 15`
          )
          .all<TopPageRow>(),
        db
          .prepare(
            `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS views
             FROM pageviews
             WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')
             GROUP BY day
             ORDER BY day ASC`
          )
          .all<DailyTrendRow>(),
        db
          .prepare(`SELECT status, COUNT(*) AS count FROM feedback GROUP BY status`)
          .all<StatusCountRow>(),
        validStatus
          ? db
              .prepare(
                `SELECT id, category, message, email,
                        CASE WHEN screenshot_data_url IS NOT NULL AND length(screenshot_data_url) > 0 THEN 1 ELSE 0 END AS has_screenshot,
                        page_path, lang, status, admin_note, created_at, updated_at
                 FROM feedback
                 WHERE status = ?
                 ORDER BY created_at DESC
                 LIMIT 100`
              )
              .bind(validStatus)
              .all<FeedbackDbRow>()
          : db
              .prepare(
                `SELECT id, category, message, email,
                        CASE WHEN screenshot_data_url IS NOT NULL AND length(screenshot_data_url) > 0 THEN 1 ELSE 0 END AS has_screenshot,
                        page_path, lang, status, admin_note, created_at, updated_at
                 FROM feedback
                 ORDER BY created_at DESC
                 LIMIT 100`
              )
              .all<FeedbackDbRow>(),
      ]);

    const countsByStatus = { open: 0, resolved: 0, archived: 0 };
    for (const r of statusCountsRes.results) {
      if (r.status === "open" || r.status === "resolved" || r.status === "archived") {
        countsByStatus[r.status] = Number(r.count) || 0;
      }
    }

    const feedback = feedbackRes.results.map((item) => ({
      id: item.id,
      category: item.category,
      message: item.message,
      email: item.email,
      hasScreenshot: Boolean(item.has_screenshot),
      screenshotDataUrl: null,
      pagePath: item.page_path,
      lang: item.lang,
      status: item.status,
      adminNote: item.admin_note,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    }));

    return jsonResponse({
      ok: true,
      dbBound: true,
      stats: {
        views7d: Number(row7d?.total) || 0,
        views30d: Number(row30d?.total) || 0,
        sessions7d: Number(row7d?.sessions) || 0,
        sessions30d: Number(row30d?.sessions) || 0,
        topPages: topPagesRes.results.map((p) => ({
          path: p.path,
          views: Number(p.views) || 0,
        })),
        dailyTrend: trendRes.results.map((d) => ({
          day: d.day,
          views: Number(d.views) || 0,
        })),
      },
      countsByStatus,
      feedback,
    });
  } catch (err) {
    console.error("GET /api/admin/overview error:", err);
    return jsonResponse(
      {
        ok: false,
        error: "Failed to load admin overview",
      },
      500
    );
  }
};
