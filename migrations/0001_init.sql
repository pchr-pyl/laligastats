-- D1 Migration 0001: Initial schema for La Liga Stats analytics, user feedback, and admin audit trail

CREATE TABLE IF NOT EXISTS pageviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  referrer TEXT,
  user_agent TEXT,
  country TEXT,
  lang TEXT DEFAULT 'en',
  theme TEXT DEFAULT 'light',
  session_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_pageviews_created_at ON pageviews (created_at);
CREATE INDEX IF NOT EXISTS idx_pageviews_path ON pageviews (path);
CREATE INDEX IF NOT EXISTS idx_pageviews_path_created ON pageviews (path, created_at);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL CHECK (category IN ('bug', 'suggestion', 'other')),
  message TEXT NOT NULL,
  email TEXT,
  screenshot_data_url TEXT,
  page_path TEXT NOT NULL DEFAULT '/',
  lang TEXT DEFAULT 'en',
  user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'archived')),
  admin_note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback (status);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_category ON feedback (category);

CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  actor TEXT NOT NULL DEFAULT 'admin',
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created_at ON admin_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_action ON admin_audit (action);
