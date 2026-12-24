"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bug,
  CheckCircle2,
  ImagePlus,
  Lightbulb,
  MessageSquare,
  MessageSquarePlus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { t } from "@/lib/i18n";
import { useDialogA11y } from "@/hooks/useDialogA11y";

type FeedbackCategory = "bug" | "suggestion" | "other";
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function FeedbackModal() {
  const pathname = usePathname() || "/";
  const lang = useAppStore((s) => s.lang);
  const feedbackOpen = useAppStore((s) => s.feedbackOpen);
  const openFeedback = useAppStore((s) => s.openFeedback);
  const closeFeedback = useAppStore((s) => s.closeFeedback);

  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);
  const isAdminRoute = pathname.startsWith("/admin");

  const readImageFile = useCallback((file: File) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setErrorMsg(
        lang === "th"
          ? "รองรับเฉพาะไฟล์ภาพ PNG, JPG หรือ WebP เท่านั้น"
          : "Only PNG, JPEG, or WebP images are supported."
      );
      return;
    }
    if (file.size > 2_000_000) {
      setErrorMsg(
        lang === "th"
          ? "ไฟล์ภาพใหญ่เกิน 2MB กรุณาย่อขนาดก่อน"
          : "Screenshot must be smaller than 2MB."
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setScreenshotDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  }, [lang]);

  // Support Ctrl+V image paste while modal is open
  useEffect(() => {
    if (!feedbackOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (ALLOWED_IMAGE_TYPES.has(item.type)) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            readImageFile(file);
            break;
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("paste", handlePaste);
    };
  }, [feedbackOpen, readImageFile]);

  const resetForm = () => {
    setMessage("");
    setEmail("");
    setScreenshotDataUrl(null);
    setStatus("idle");
    setErrorMsg(null);
  };

  const handleClose = useCallback(() => {
    closeFeedback();
    if (status === "success") {
      resetForm();
    }
  }, [closeFeedback, status]);

  const dialogRef = useDialogA11y<HTMLDivElement>({
    open: feedbackOpen && !isAdminRoute,
    onClose: handleClose,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 3 || submitting || inFlightRef.current) return;

    inFlightRef.current = true;
    setSubmitting(true);
    setStatus("idle");
    setErrorMsg(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          category,
          message: message.trim(),
          email: email.trim() || undefined,
          screenshotDataUrl: screenshotDataUrl || undefined,
          pagePath: pathname,
          lang,
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setStatus("success");
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : t(lang, "feedback.error"));
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const categories: Array<{
    id: FeedbackCategory;
    labelKey: string;
    icon: React.ReactNode;
  }> = [
    { id: "bug", labelKey: "feedback.bug", icon: <Bug size={14} /> },
    { id: "suggestion", labelKey: "feedback.suggestion", icon: <Lightbulb size={14} /> },
    { id: "other", labelKey: "feedback.other", icon: <MessageSquare size={14} /> },
  ];

  if (isAdminRoute) return null;

  return (
    <>
      {/* Persistent Bottom-Right Circular Red Trigger */}
      <button
        type="button"
        onClick={openFeedback}
        aria-label={t(lang, "feedback.button")}
        title={t(lang, "feedback.button")}
        className="fixed z-40 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
        style={{
          bottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))",
          right: "calc(0.75rem + env(safe-area-inset-right, 0px))",
          backgroundColor: "var(--brand-fill)",
          boxShadow: "0 8px 24px rgba(200, 30, 26, 0.36)",
        }}
      >
        <MessageSquarePlus size={19} />
      </button>

      {/* Modal Overlay */}
      {feedbackOpen && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border p-5 sm:p-6"
            style={{
              backgroundColor: "var(--surface-elevated)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="feedback-modal-title"
                  className="font-display text-xl font-bold text-[var(--text)]"
                >
                  {t(lang, "feedback.title")}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t(lang, "feedback.subtitle")}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label={t(lang, "common.close")}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {status === "success" ? (
              <div className="mt-6 flex flex-col items-center py-4 text-center">
                <CheckCircle2 size={44} style={{ color: "var(--success)" }} />
                <p className="mt-3 text-sm font-semibold text-[var(--text)]">
                  {t(lang, "feedback.success")}
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="mt-5 rounded-full px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: "var(--brand)" }}
                >
                  {t(lang, "common.close")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                {/* Category Pills */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t(lang, "feedback.category")}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {categories.map((cat) => {
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setCategory(cat.id)}
                          className="flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-all cursor-pointer"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--brand-soft)",
                                  borderColor: "var(--brand)",
                                  color: "var(--brand-text)",
                                }
                              : {
                                  backgroundColor: "var(--bg-secondary)",
                                  borderColor: "var(--border)",
                                  color: "var(--text-secondary)",
                                }
                          }
                        >
                          {cat.icon}
                          {t(lang, cat.labelKey)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Message */}
                <div>
                  <label
                    htmlFor="feedback-message"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t(lang, "feedback.message")}
                  </label>
                  <textarea
                    id="feedback-message"
                    required
                    minLength={3}
                    maxLength={4000}
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={t(lang, "feedback.messagePlaceholder")}
                    className="w-full rounded-xl border px-3 py-2 text-sm focus:border-[var(--brand)]"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>

                {/* Optional Email */}
                <div>
                  <label
                    htmlFor="feedback-email"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t(lang, "feedback.email")}
                  </label>
                  <input
                    id="feedback-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t(lang, "feedback.emailPlaceholder")}
                    className="w-full rounded-xl border px-3 py-2 text-sm focus:border-[var(--brand)]"
                    style={{
                      backgroundColor: "var(--bg)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  />
                </div>

                {/* Screenshot Upload / Ctrl+V Paste */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t(lang, "feedback.screenshot")}
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label={t(lang, "feedback.screenshot")}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) readImageFile(file);
                    }}
                  />
                  {screenshotDataUrl ? (
                    <div
                      className="relative overflow-hidden rounded-xl border p-2"
                      style={{
                        backgroundColor: "var(--bg)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <img
                        src={screenshotDataUrl}
                        alt="Feedback screenshot preview"
                        className="max-h-36 w-full rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setScreenshotDataUrl(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                      >
                        <Trash2 size={13} />
                        {t(lang, "feedback.removeImage")}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-3 text-xs font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <ImagePlus size={16} />
                      {t(lang, "feedback.uploadImage")}
                    </button>
                  )}
                </div>

                {errorMsg && (
                  <p
                    className="rounded-lg px-3 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--danger-soft)",
                      color: "var(--danger)",
                    }}
                  >
                    {errorMsg}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="truncate rounded-md bg-[var(--bg-secondary)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                    {lang === "th" ? `หน้า: ${pathname}` : `Page: ${pathname}`}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting || message.trim().length < 3}
                    aria-busy={submitting}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    style={{ backgroundColor: "var(--brand-fill)" }}
                  >
                    <Send size={13} />
                    {submitting
                      ? t(lang, "feedback.submitting")
                      : t(lang, "feedback.submit")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
