"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  Database,
  Eye,
  FileWarning,
  Inbox,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDateShort, formatInt, formatPercent } from "@/lib/format";
import type { AdminOverviewData, FeedbackRecord } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";

const SESSION_TOKEN_KEY = "laligastats-admin-session-token";

type StatusFilter = "all" | "open" | "resolved" | "archived";

type AuthErrorKind =
  | null
  | { code: 503; detail?: string }
  | { code: 401; detail?: string }
  | { code: 429; detail?: string }
  | { code: 404; detail?: string }
  | { code: "network"; detail?: string };

export default function AdminDashboardPage() {
  const lang = useAppStore((s) => s.lang);

  // Strictly fail-closed: verified is ONLY true after a live 200 OK server response.
  const [tokenInput, setTokenInput] = useState("");
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorKind>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [loadedScreenshots, setLoadedScreenshots] = useState<Record<number, string>>({});
  const [loadingScreenshotId, setLoadingScreenshotId] = useState<number | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const lightboxCloseRef = React.useRef<HTMLButtonElement | null>(null);
  const lightboxTriggerRef = React.useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!lightboxSrc) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      lightboxCloseRef.current?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setLightboxSrc(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      lightboxTriggerRef.current?.focus?.();
    };
  }, [lightboxSrc]);

  const fetchOverview = useCallback(
    async (token: string, filter: StatusFilter = "all", fromSession = false) => {
      setLoading(true);
      setActionError(null);
      if (!fromSession) {
        setAuthError(null);
      }

      const query = filter !== "all" ? `?status=${encodeURIComponent(filter)}` : "";
      try {
        const res = await fetch(`/api/admin/overview${query}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          cache: "no-store",
        });

        const contentType = res.headers.get("content-type") || "";
        const isJson = contentType.includes("application/json");

        if (res.status === 503) {
          const payload = isJson ? await res.json().catch(() => null) : null;
          setVerified(false);
          setOverview(null);
          setAuthError({ code: 503, detail: payload?.error });
          return false;
        }

        if (res.status === 401) {
          const payload = isJson ? await res.json().catch(() => null) : null;
          try {
            sessionStorage.removeItem(SESSION_TOKEN_KEY);
          } catch {
            // ignore
          }
          setActiveToken(null);
          setVerified(false);
          setOverview(null);
          setAuthError({ code: 401, detail: payload?.error });
          return false;
        }

        if (res.status === 429) {
          const payload = isJson ? await res.json().catch(() => null) : null;
          setVerified(false);
          setOverview(null);
          setAuthError({ code: 429, detail: payload?.error });
          return false;
        }

        if (res.status === 404 || !isJson) {
          setVerified(false);
          setOverview(null);
          setAuthError({
            code: 404,
            detail: `HTTP ${res.status}`,
          });
          return false;
        }

        const data = (await res.json()) as AdminOverviewData & { error?: string };
        if (!res.ok || !data || data.ok !== true) {
          setVerified(false);
          setOverview(null);
          setAuthError({
            code: "network",
            detail: data?.error || `HTTP ${res.status}`,
          });
          return false;
        }

        try {
          sessionStorage.setItem(SESSION_TOKEN_KEY, token);
        } catch {
          // ignore storage unavailability
        }

        setActiveToken(token);
        setOverview(data);
        setVerified(true);
        setAuthError(null);
        return true;
      } catch (err) {
        setVerified(false);
        setOverview(null);
        setAuthError({
          code: "network",
          detail: err instanceof Error ? err.message : "Network error",
        });
        return false;
      } finally {
        setLoading(false);
        setCheckingSession(false);
      }
    },
    []
  );

  // Verify any existing sessionStorage token on mount (never displays cached/mock data first)
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = sessionStorage.getItem(SESSION_TOKEN_KEY);
    } catch {
      saved = null;
    }

    if (saved && saved.trim()) {
      void fetchOverview(saved.trim(), "all", true);
    } else {
      setCheckingSession(false);
    }
  }, [fetchOverview]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tokenInput.trim();
    if (!trimmed) return;
    const ok = await fetchOverview(trimmed, statusFilter, false);
    if (ok) {
      setTokenInput("");
    }
  };

  const handleSignOut = () => {
    try {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } catch {
      // ignore
    }
    setActiveToken(null);
    setVerified(false);
    setOverview(null);
    setTokenInput("");
    setAuthError(null);
    setActionError(null);
    setLoadedScreenshots({});
    setLoadingScreenshotId(null);
    setLightboxSrc(null);
    setConfirmDeleteId(null);
  };

  const handleOpenScreenshot = async (
    item: FeedbackRecord,
    triggerEl: HTMLElement | null
  ) => {
    lightboxTriggerRef.current = triggerEl;
    const cached = loadedScreenshots[item.id] || item.screenshotDataUrl;
    if (cached) {
      setLightboxSrc(cached);
      return;
    }
    if (!activeToken || loadingScreenshotId === item.id) return;

    setLoadingScreenshotId(item.id);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/admin/feedback?id=${encodeURIComponent(String(item.id))}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${activeToken}`,
            Accept: "application/json",
          },
          cache: "no-store",
        }
      );

      if (res.status === 401 || res.status === 503 || res.status === 429) {
        handleSignOut();
        setAuthError({ code: res.status as 401 | 503 | 429 });
        return;
      }

      const payload = (await res.json().catch(() => null)) as
        | { ok?: boolean; screenshotDataUrl?: string | null; error?: string }
        | null;

      if (!res.ok || !payload?.ok || !payload.screenshotDataUrl) {
        setActionError(
          payload?.error ||
            (lang === "th"
              ? "ไม่สามารถโหลดภาพหน้าจอได้"
              : "Failed to load feedback screenshot")
        );
        return;
      }

      setLoadedScreenshots((prev) => ({
        ...prev,
        [item.id]: payload.screenshotDataUrl as string,
      }));
      setLightboxSrc(payload.screenshotDataUrl);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to load screenshot");
    } finally {
      setLoadingScreenshotId(null);
    }
  };

  const handleFilterChange = (nextFilter: StatusFilter) => {
    setStatusFilter(nextFilter);
    if (activeToken && verified) {
      void fetchOverview(activeToken, nextFilter, false);
    }
  };

  const handleUpdateFeedback = async (
    item: FeedbackRecord,
    nextStatus: "open" | "resolved" | "archived"
  ) => {
    if (!activeToken) return;
    setBusyId(item.id);
    setActionError(null);
    try {
      const note =
        noteDrafts[item.id] !== undefined ? noteDrafts[item.id] : item.adminNote ?? undefined;
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${activeToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          id: item.id,
          status: nextStatus,
          adminNote: note,
        }),
      });

      if (res.status === 401 || res.status === 503) {
        handleSignOut();
        setAuthError({ code: res.status as 401 | 503 });
        return;
      }

      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.ok) {
        setActionError(
          payload?.error ||
            (lang === "th"
              ? "ไม่สามารถอัปเดตสถานะข้อเสนอแนะได้"
              : "Failed to update feedback status")
        );
        return;
      }

      await fetchOverview(activeToken, statusFilter, false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFeedback = async (id: number) => {
    if (!activeToken) return;
    setConfirmDeleteId(null);
    setBusyId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/feedback?id=${encodeURIComponent(String(id))}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${activeToken}`,
          Accept: "application/json",
        },
      });

      if (res.status === 401 || res.status === 503) {
        handleSignOut();
        setAuthError({ code: res.status as 401 | 503 });
        return;
      }

      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.ok) {
        setActionError(
          payload?.error ||
            (lang === "th"
              ? "ไม่สามารถลบข้อเสนอแนะได้"
              : "Failed to delete feedback item")
        );
        return;
      }

      await fetchOverview(activeToken, statusFilter, false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  // Computed KPI metrics (strict 2-decimal rule for rates, integers for counts)
  const totalFeedbackCount = useMemo(() => {
    if (!overview) return 0;
    const c = overview.countsByStatus;
    return c.open + c.resolved + c.archived;
  }, [overview]);

  const resolutionRatePct = useMemo<number | null>(() => {
    if (!overview || totalFeedbackCount === 0) return null;
    return (overview.countsByStatus.resolved / totalFeedbackCount) * 100;
  }, [overview, totalFeedbackCount]);

  // ==================== LOCKED / AUTH SCREEN ====================
  if (!verified || !overview) {
    return (
      <section className="mx-auto flex min-h-[70dvh] max-w-lg flex-col justify-center py-8">
        <div className="card-elevated p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3.5">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "var(--brand-soft)",
                color: "var(--brand-text)",
              }}
            >
              <Lock size={22} aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {lang === "th" ? "แดชบอร์ดผู้ดูแลระบบ" : "Admin Dashboard"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {lang === "th"
                  ? "พื้นที่ควบคุมแบบ Fail-Closed ข้อมูลจะแสดงเฉพาะเมื่อยืนยันโทเค็นกับ Cloudflare Pages Functions สำเร็จเท่านั้น"
                  : "Fail-closed operator console. No analytics or feedback records are exposed until server-side token verification succeeds."}
              </p>
            </div>
          </div>

          {/* Security Notice */}
          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
              color: "var(--text-secondary)",
            }}
          >
            <ShieldCheck size={15} className="shrink-0" style={{ color: "var(--success-text)" }} aria-hidden="true" />
            <span>
              {lang === "th"
                ? "โทเค็นจะเก็บไว้ใน sessionStorage เท่านั้น และถูกล้างเมื่อปิดแท็บหรือออกจากระบบ"
                : "Token is kept in sessionStorage only and cleared on sign out or tab close."}
            </span>
          </div>

          {/* Auth / Server Status Error Banners */}
          {authError?.code === 503 && (
            <div
              role="alert"
              className="rounded-xl border p-4 text-xs space-y-1.5"
              style={{
                backgroundColor: "var(--warning-soft)",
                borderColor: "var(--warning)",
                color: "var(--text)",
              }}
            >
              <div className="flex items-center gap-2 font-bold" style={{ color: "var(--warning-text)" }}>
                <ShieldAlert size={16} aria-hidden="true" />
                <span>
                  {lang === "th"
                    ? "HTTP 503 — ระบบปิดการเข้าถึงชั่วคราว"
                    : "HTTP 503 — Console Temporarily Unavailable"}
                </span>
              </div>
              <p className="leading-relaxed">
                {lang === "th"
                  ? "บริการผู้ดูแลระบบยังไม่ได้เปิดใช้งานในสภาพแวดล้อมนี้ ระบบจะปิดการเข้าถึงโดยอัตโนมัติเพื่อความปลอดภัย"
                  : "Operator access is not enabled in this environment. Access remains closed by default for security."}
              </p>
            </div>
          )}

          {authError?.code === 401 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                borderColor: "var(--danger)",
                color: "var(--danger-text)",
              }}
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-bold">
                  {lang === "th" ? "ข้อมูลรับรองผู้ดูแลระบบไม่ถูกต้อง (HTTP 401)" : "Invalid credentials (HTTP 401)"}
                </div>
                <p className="mt-0.5">
                  {lang === "th"
                    ? "กรุณาตรวจสอบโทเค็นแล้วลองใหม่อีกครั้ง"
                    : "Please verify your operator token and try again."}
                </p>
              </div>
            </div>
          )}

          {authError?.code === 429 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
              style={{
                backgroundColor: "var(--warning-soft)",
                borderColor: "var(--warning)",
                color: "var(--text)",
              }}
            >
              <ShieldAlert size={16} className="mt-0.5 shrink-0" style={{ color: "var(--warning-text)" }} aria-hidden="true" />
              <div>
                <div className="font-bold" style={{ color: "var(--warning-text)" }}>
                  {lang === "th" ? "ลองเข้าสู่ระบบผิดพลาดหลายครั้งเกินไป (HTTP 429)" : "Too many attempts (HTTP 429)"}
                </div>
                <p className="mt-0.5 text-[var(--text-secondary)]">
                  {lang === "th"
                    ? "กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
                    : "Authentication is temporarily rate-limited. Please wait and try again."}
                </p>
              </div>
            </div>
          )}

          {(authError?.code === 404 || authError?.code === "network") && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
              style={{
                backgroundColor: "var(--info-soft)",
                borderColor: "var(--info)",
                color: "var(--text)",
              }}
            >
              <FileWarning size={16} className="mt-0.5 shrink-0" style={{ color: "var(--info-text)" }} aria-hidden="true" />
              <div className="space-y-1">
                <div className="font-bold" style={{ color: "var(--info-text)" }}>
                  {lang === "th"
                    ? "ไม่สามารถเชื่อมต่อบริการผู้ดูแลระบบได้"
                    : "Admin service unavailable"}
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  {lang === "th"
                    ? "หน้านี้ต้องเชื่อมต่อกับบริการฝั่งเซิร์ฟเวอร์จึงจะปลดล็อกได้ ระบบยังคงล็อกไว้เพื่อความปลอดภัย"
                    : "This console requires the live server runtime to authenticate. Access remains closed in preview mode."}
                </p>
              </div>
            </div>
          )}

          {checkingSession ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              {lang === "th" ? "กำลังตรวจสอบสิทธิ์กับเซิร์ฟเวอร์..." : "Verifying server credentials..."}
            </div>
          ) : (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-token-input"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  {lang === "th" ? "โทเค็นผู้ดูแลระบบ (Bearer Token)" : "Admin Token (Bearer Token)"}
                </label>
                <div className="relative">
                  <KeyRound
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  />
                  <input
                    id="admin-token-input"
                    type="password"
                    autoComplete="off"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder={
                      lang === "th" ? "วาง ADMIN_TOKEN ที่นี่..." : "Enter ADMIN_TOKEN..."
                    }
                    className="h-10 w-full rounded-xl border pl-9 pr-3 text-sm focus:border-[var(--brand-text)]"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !tokenInput.trim()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition-opacity disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                style={{ backgroundColor: "var(--brand-fill)" }}
              >
                <Lock size={15} />
                <span>
                  {loading
                    ? lang === "th"
                      ? "กำลังตรวจสอบ..."
                      : "Verifying..."
                    : lang === "th"
                    ? "ปลดล็อกคอนโซล"
                    : "Unlock Console"}
                </span>
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

  // ==================== VERIFIED ADMIN CONSOLE ====================
  const { stats, countsByStatus, feedback, dbBound } = overview;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {lang === "th" ? "แดชบอร์ดผู้ดูแลระบบ" : "Admin Dashboard"}
            </h1>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{
                backgroundColor: dbBound ? "var(--success-soft)" : "var(--warning-soft)",
                color: dbBound ? "var(--success-text)" : "var(--warning-text)",
              }}
            >
              <Database size={12} />
              <span>
                {dbBound
                  ? lang === "th"
                    ? "D1 เชื่อมต่อแล้ว"
                    : "D1 Connected"
                  : lang === "th"
                  ? "ยังไม่ได้ผูก D1"
                  : "D1 Unbound"}
              </span>
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {lang === "th"
              ? "สถิติการเข้าชมจริงจาก Cloudflare D1 และกล่องจัดการข้อเสนอแนะผู้ใช้งาน"
              : "Live Cloudflare D1 pageview analytics and user feedback triage console."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => activeToken && fetchOverview(activeToken, statusFilter, false)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:border-[var(--brand)] cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>{lang === "th" ? "รีเฟรช" : "Refresh"}</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <LogOut size={14} />
            <span>{lang === "th" ? "ออกจากระบบ" : "Sign out"}</span>
          </button>
        </div>
      </div>

      {/* Warning if D1 not bound */}
      {!dbBound && (
        <div
          className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: "var(--warning-soft)",
            borderColor: "var(--warning)",
          }}
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" style={{ color: "var(--warning-text)" }} aria-hidden="true" />
          <div>
            <span className="font-bold">
              {lang === "th"
                ? "ยังไม่ได้เชื่อมต่อฐานข้อมูล"
                : "Database storage is not connected"}
            </span>
            <p className="mt-0.5 text-[var(--text-secondary)]">
              {lang === "th"
                ? "ยืนยันตัวตนสำเร็จแล้ว กรุณาตรวจสอบการตั้งค่าฐานข้อมูลในระบบโฮสติ้งเพื่อบันทึกยอดเข้าชมและข้อเสนอแนะ"
                : "Authentication succeeded. Configure the database binding in your hosting settings to store pageviews and feedback."}
            </p>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger-text)",
          }}
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label={lang === "th" ? "ปิดข้อความแจ้งเตือน" : "Dismiss error"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md cursor-pointer"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ==================== ANALYTICS KPI GRID ==================== */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>{lang === "th" ? "ยอดเข้าชม (7 วัน)" : "Pageviews (7d)"}</span>
            <Eye size={14} />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums">
            {formatInt(stats.views7d)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatInt(stats.sessions7d)} {lang === "th" ? "เซสชัน" : "sessions"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>{lang === "th" ? "ยอดเข้าชม (30 วัน)" : "Pageviews (30d)"}</span>
            <BarChart3 size={14} />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums">
            {formatInt(stats.views30d)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatInt(stats.sessions30d)} {lang === "th" ? "เซสชัน" : "sessions"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>{lang === "th" ? "หน้าที่ถูกเข้าชม" : "Unique Paths"}</span>
            <Inbox size={14} />
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums">
            {formatInt(stats.topPages.length)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {lang === "th" ? "30 วันล่าสุด" : "Last 30 days"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>{lang === "th" ? "ข้อเสนอแนะรอดำเนินการ" : "Open Feedback"}</span>
            <MessageSquare size={14} />
          </div>
          <div
            className="mt-2 font-display text-2xl font-bold tabular-nums"
            style={{ color: countsByStatus.open > 0 ? "var(--brand-text)" : "var(--text)" }}
          >
            {formatInt(countsByStatus.open)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatInt(totalFeedbackCount)} {lang === "th" ? "ทั้งหมด" : "total items"}
          </div>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
            <span>{lang === "th" ? "อัตราการแก้ไข" : "Resolution Rate"}</span>
            <CheckCircle2 size={14} />
          </div>
          <div
            className="mt-2 font-display text-2xl font-bold tabular-nums"
            style={{ color: "var(--success-text)" }}
          >
            {formatPercent(resolutionRatePct)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
            {formatInt(countsByStatus.resolved)} / {formatInt(totalFeedbackCount)}{" "}
            {lang === "th" ? "แก้ไขแล้ว" : "resolved"}
          </div>
        </div>
      </div>

      {/* ==================== DAILY CHART + TOP PAGES ==================== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Daily Pageviews Bar Chart */}
        <div className="card-surface p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">
                {lang === "th" ? "แนวโน้มผู้เข้าชมรายวัน (30 วัน)" : "Daily Pageviews (30d)"}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {lang === "th" ? "จำนวนการเปิดหน้าเว็บต่อวัน" : "Recorded pageview beacons per UTC day"}
              </p>
            </div>
          </div>

          {stats.dailyTrend.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-xl border border-dashed text-xs text-[var(--text-muted)]">
              {lang === "th" ? "ยังไม่มีข้อมูลผู้เข้าชมในช่วง 30 วันที่ผ่านมา" : "No pageviews recorded in the last 30 days"}
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailyTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    tickFormatter={(v: string) => v.slice(5)}
                    axisLine={{ stroke: "var(--border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface-elevated)",
                      borderColor: "var(--border)",
                      borderRadius: 10,
                      fontSize: 12,
                      color: "var(--text)",
                    }}
                  />
                  <Bar dataKey="views" fill="var(--brand)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Pages Table */}
        <div className="card-surface p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="font-display text-lg font-bold">
              {lang === "th" ? "หน้ายอดนิยม (30 วัน)" : "Top Pages (30d)"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lang === "th" ? "จัดอันดับตามจำนวนการเข้าชมสูงสุด" : "Ranked by total recorded pageviews"}
            </p>
          </div>

          {stats.topPages.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-xl border border-dashed text-xs text-[var(--text-muted)]">
              {lang === "th" ? "ยังไม่มีข้อมูลหน้ายอดนิยม" : "No pageview paths recorded yet"}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="pb-2 font-semibold">{lang === "th" ? "เส้นทางหน้า" : "Path"}</th>
                    <th className="pb-2 text-right font-semibold">{lang === "th" ? "เข้าชม" : "Views"}</th>
                    <th className="pb-2 text-right font-semibold">{lang === "th" ? "สัดส่วน" : "Share"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-light)" }}>
                  {stats.topPages.map((row) => {
                    const share = stats.views30d > 0 ? (row.views / stats.views30d) * 100 : null;
                    return (
                      <tr key={row.path}>
                        <td className="py-2 pr-2 font-mono text-[11px] font-medium truncate max-w-[200px]">
                          {row.path}
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">
                          {formatInt(row.views)}
                        </td>
                        <td className="py-2 text-right tabular-nums text-[var(--text-secondary)]">
                          {formatPercent(share)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ==================== FEEDBACK INBOX ==================== */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">
              {lang === "th" ? "กล่องข้อความข้อเสนอแนะ" : "Feedback Inbox"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "ตรวจสอบรายงานบั๊ก ข้อเสนอแนะ ภาพหน้าจอ และจัดการสถานะ"
                : "Review bug reports, feature ideas, screenshots, and triage statuses."}
            </p>
          </div>

          {/* Status Filter Pills */}
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border p-1 text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border)",
            }}
          >
            {(
              [
                { id: "all", en: "All", th: "ทั้งหมด", count: totalFeedbackCount },
                { id: "open", en: "Open", th: "รอดำเนินการ", count: countsByStatus.open },
                { id: "resolved", en: "Resolved", th: "แก้ไขแล้ว", count: countsByStatus.resolved },
                { id: "archived", en: "Archived", th: "จัดเก็บ", count: countsByStatus.archived },
              ] as const
            ).map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => handleFilterChange(pill.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  <span>{lang === "th" ? pill.th : pill.en}</span>
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
                    style={
                      active
                        ? { backgroundColor: "rgba(255,255,255,0.2)", color: "#ffffff" }
                        : { backgroundColor: "var(--surface)", color: "var(--text-secondary)" }
                    }
                  >
                    {formatInt(pill.count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Feedback Items List */}
        {feedback.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center text-xs text-[var(--text-muted)]">
            {lang === "th"
              ? "ไม่มีรายการข้อเสนอแนะในหมวดหมู่นี้"
              : "No feedback records in this status filter."}
          </div>
        ) : (
          <div className="space-y-3">
            {feedback.map((item) => {
              const isBusy = busyId === item.id;
              const noteVal =
                noteDrafts[item.id] !== undefined ? noteDrafts[item.id] : item.adminNote ?? "";

              const catStyle =
                item.category === "bug"
                  ? { bg: "var(--danger-soft)", fg: "var(--danger-text)" }
                  : item.category === "suggestion"
                  ? { bg: "var(--info-soft)", fg: "var(--info-text)" }
                  : { bg: "var(--surface)", fg: "var(--text-secondary)" };

              const statusStyle =
                item.status === "resolved"
                  ? { bg: "var(--success-soft)", fg: "var(--success-text)" }
                  : item.status === "archived"
                  ? { bg: "var(--surface)", fg: "var(--text-secondary)" }
                  : { bg: "var(--warning-soft)", fg: "var(--warning-text)" };

              return (
                <article
                  key={item.id}
                  className="rounded-xl border p-4 space-y-3"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border)",
                  }}
                >
                  {/* Meta Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-[var(--text-muted)]">
                        #{formatInt(item.id)}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                        style={{ backgroundColor: catStyle.bg, color: catStyle.fg }}
                      >
                        {item.category}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                        style={{ backgroundColor: statusStyle.bg, color: statusStyle.fg }}
                      >
                        {item.status}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                        {item.pagePath}
                      </span>
                      <span className="rounded border px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
                        {item.lang}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      {item.email && <span className="font-medium">{item.email}</span>}
                      <span>{formatDateShort(item.createdAt, lang)}</span>
                    </div>
                  </div>

                  {/* Message + Optional Screenshot Thumbnail */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <p className="flex-1 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">
                      {item.message}
                    </p>

                    {(item.hasScreenshot || item.screenshotDataUrl) && (
                      <button
                        type="button"
                        disabled={loadingScreenshotId === item.id}
                        onClick={(e) => {
                          void handleOpenScreenshot(item, e.currentTarget);
                        }}
                        className="group relative flex h-20 w-32 shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border cursor-pointer disabled:opacity-60"
                        style={{
                          borderColor: "var(--border)",
                          backgroundColor: "var(--surface)",
                        }}
                        title={lang === "th" ? "คลิกเพื่อโหลดและดูภาพหน้าจอ" : "Click to load and preview screenshot"}
                      >
                        {loadedScreenshots[item.id] || item.screenshotDataUrl ? (
                          <>
                            <img
                              src={loadedScreenshots[item.id] || item.screenshotDataUrl || ""}
                              alt={`Feedback #${item.id} screenshot`}
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-center text-[10px] font-semibold text-white">
                              {lang === "th" ? "ดูภาพใหญ่" : "Preview"}
                            </span>
                          </>
                        ) : (
                          <>
                            <Eye size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
                            <span className="px-2 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
                              {loadingScreenshotId === item.id
                                ? lang === "th"
                                  ? "กำลังโหลด..."
                                  : "Loading..."
                                : lang === "th"
                                ? "ดูภาพหน้าจอ"
                                : "Load screenshot"}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Admin Note + Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: "var(--border)" }}>
                    <input
                      type="text"
                      aria-label={
                        lang === "th"
                          ? `หมายเหตุผู้ดูแลสำหรับ #${item.id}`
                          : `Admin note for feedback #${item.id}`
                      }
                      value={noteVal}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder={
                        lang === "th" ? "บันทึกหมายเหตุผู้ดูแล..." : "Optional admin note..."
                      }
                      className="h-8 min-w-[200px] flex-1 rounded-lg border px-2.5 text-xs"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text)",
                      }}
                    />

                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.status !== "resolved" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateFeedback(item, "resolved")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                          style={{ backgroundColor: "var(--success-fill)" }}
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          <span>{lang === "th" ? "แก้ไขแล้ว" : "Resolve"}</span>
                        </button>
                      )}

                      {item.status !== "open" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateFeedback(item, "open")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          style={{
                            backgroundColor: "var(--surface)",
                            borderColor: "var(--border)",
                          }}
                        >
                          <RotateCcw size={13} />
                          <span>{lang === "th" ? "เปิดใหม่" : "Reopen"}</span>
                        </button>
                      )}

                      {item.status !== "archived" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateFeedback(item, "archived")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          style={{
                            backgroundColor: "var(--surface)",
                            borderColor: "var(--border)",
                          }}
                        >
                          <Archive size={13} />
                          <span>{lang === "th" ? "จัดเก็บ" : "Archive"}</span>
                        </button>
                      )}

                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1.5" role="group" aria-label={lang === "th" ? "ยืนยันการลบ" : "Confirm delete"}>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteFeedback(item.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                            style={{ backgroundColor: "var(--danger-fill)" }}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            <span>{lang === "th" ? "ยืนยันลบ" : "Confirm Delete"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold cursor-pointer"
                            style={{
                              backgroundColor: "var(--surface)",
                              borderColor: "var(--border)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            {lang === "th" ? "ยกเลิก" : "Cancel"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors hover:border-[var(--danger-text)] hover:text-[var(--danger-text)] disabled:opacity-50 cursor-pointer"
                          style={{
                            backgroundColor: "var(--surface)",
                            borderColor: "var(--border)",
                          }}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>{lang === "th" ? "ลบ" : "Delete"}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ==================== SCREENSHOT LIGHTBOX PREVIEW ==================== */}
      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === "th" ? "ภาพหน้าจอข้อเสนอแนะ" : "Feedback screenshot preview"}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setLightboxSrc(null)}
        >
          <div
            className="relative max-h-[90dvh] max-w-5xl overflow-hidden rounded-2xl border bg-black shadow-2xl"
            style={{ borderColor: "var(--border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={lightboxCloseRef}
              type="button"
              onClick={() => setLightboxSrc(null)}
              aria-label={lang === "th" ? "ปิดภาพหน้าจอ" : "Close screenshot preview"}
              className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black cursor-pointer"
            >
              <X size={18} aria-hidden="true" />
            </button>
            <img
              src={lightboxSrc}
              alt={lang === "th" ? "ภาพหน้าจอข้อเสนอแนะ" : "Feedback screenshot preview"}
              className="max-h-[88dvh] max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
