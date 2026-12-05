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

type FeedbackCategory = "bug" | "suggestion" | "other";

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

  const readImageFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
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
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            readImageFile(file);
            break;
          }
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeFeedback();
      }
    };

    window.addEventListener("paste", handlePaste);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("paste", handlePaste);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [feedbackOpen, readImageFile, closeFeedback]);

  const resetForm = () => {
    setMessage("");
    setEmail("");
    setScreenshotDataUrl(null);
    setStatus("idle");
    setErrorMsg(null);
  };

  const handleClose = () => {
    closeFeedback();
    if (status === "success") {
      resetForm();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 3 || submitting) return;

    setSubmitting(true);
    setStatus("idle");
    setErrorMsg(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  return (
    <>
      {/* Persistent Bottom-Right Circular Red Trigger */}
      <button
        type="button"
        onClick={openFeedback}
        aria-label={t(lang, "feedback.button")}
        title={t(lang, "feedback.button")}
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
        style={{
          backgroundColor: "var(--brand)",
          boxShadow: "0 8px 24px rgba(255, 75, 68, 0.42)",
        }}
      >
        <MessageSquarePlus size={20} />
      </button>

      {/* Modal Overlay */}
      {feedbackOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 sm:p-6"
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
                          onClick={() => setCategory(cat.id)}
                          className="flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition-all cursor-pointer"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--brand-soft)",
                                  borderColor: "var(--brand)",
                                  color: "var(--brand)",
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
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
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
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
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
                    accept="image/*"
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

                <div className="flex items-center justify-between pt-1">
                  <span className="truncate text-[11px] text-[var(--text-muted)]">
                    {pathname}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting || message.trim().length < 3}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: "var(--brand)" }}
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
