"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Download, Maximize2, Minimize2, Shrink, X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { t } from "@/lib/i18n";

export interface ChartFrameProps {
  title: string;
  subtitle?: string;
  exportName?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  minHeight?: number;
  fitHeight?: number;
  className?: string;
}

function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "laligastats-chart"
  );
}

export function ChartFrame({
  title,
  subtitle,
  exportName,
  actions,
  children,
  minHeight = 320,
  fitHeight = 260,
  className = "",
}: ChartFrameProps) {
  const lang = useAppStore((s) => s.lang);
  const [fitMode, setFitMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const inlineBodyRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen]);

  const handleExportPng = useCallback(async () => {
    const container = fullscreen ? modalBodyRef.current : inlineBodyRef.current;
    if (!container || exporting) return;

    setExporting(true);
    try {
      const styles = getComputedStyle(document.documentElement);
      const bgColor = styles.getPropertyValue("--surface").trim() || "#ffffff";
      const textColor = styles.getPropertyValue("--text").trim() || "#18181b";
      const mutedColor = styles.getPropertyValue("--text-muted").trim() || "#71717a";

      const existingCanvas = container.querySelector("canvas");
      const svg =
        container.querySelector("svg.recharts-surface") ||
        container.querySelector("svg");

      const padding = 24;
      const headerHeight = subtitle ? 52 : 36;
      const footerHeight = 22;
      const scale = 2;
      const filename = `${slugifyFilename(exportName || title)}.png`;

      if (svg) {
        const rect = svg.getBoundingClientRect();
        const width = Math.max(Math.round(rect.width), 480);
        const height = Math.max(Math.round(rect.height), 260);

        const clone = svg.cloneNode(true) as SVGSVGElement;
        clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        clone.setAttribute("width", String(width));
        clone.setAttribute("height", String(height));

        // Inline CSS variable references inside SVG so standalone canvas rendering resolves colors
        const serializer = new XMLSerializer();
        let svgMarkup = serializer.serializeToString(clone);
        const varMatches = svgMarkup.match(/var\(--[a-zA-Z0-9-]+\)/g);
        if (varMatches) {
          const uniqueVars = Array.from(new Set(varMatches));
          for (const v of uniqueVars) {
            const varName = v.slice(4, -1);
            const resolved = styles.getPropertyValue(varName).trim();
            if (resolved) {
              svgMarkup = svgMarkup.replaceAll(v, resolved);
            }
          }
        }

        const svgBlob = new Blob([svgMarkup], {
          type: "image/svg+xml;charset=utf-8",
        });
        const url = URL.createObjectURL(svgBlob);

        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = reject;
            image.src = url;
          });

          const totalW = width + padding * 2;
          const totalH = height + headerHeight + footerHeight + padding * 2;

          const canvas = document.createElement("canvas");
          canvas.width = totalW * scale;
          canvas.height = totalH * scale;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;

          ctx.scale(scale, scale);
          ctx.fillStyle = bgColor;
          ctx.fillRect(0, 0, totalW, totalH);

          // Title & Subtitle
          ctx.fillStyle = textColor;
          ctx.font = '700 18px Georgia, "Times New Roman", serif';
          ctx.fillText(title, padding, padding + 18);

          if (subtitle) {
            ctx.fillStyle = mutedColor;
            ctx.font = "400 12px system-ui, sans-serif";
            ctx.fillText(subtitle, padding, padding + 36);
          }

          ctx.drawImage(img, padding, padding + headerHeight, width, height);

          // Watermark
          ctx.fillStyle = mutedColor;
          ctx.font = "500 11px system-ui, sans-serif";
          ctx.fillText("La Liga Stats • laligastats.pages.dev", padding, totalH - 12);

          const link = document.createElement("a");
          link.download = filename;
          link.href = canvas.toDataURL("image/png");
          link.click();
        } finally {
          URL.revokeObjectURL(url);
        }
      } else if (existingCanvas) {
        const link = document.createElement("a");
        link.download = filename;
        link.href = existingCanvas.toDataURL("image/png");
        link.click();
      }
    } finally {
      setExporting(false);
    }
  }, [exportName, exporting, fullscreen, subtitle, title]);

  const toolbarButtons = (
    <div className="flex flex-wrap items-center gap-1.5">
      {actions}
      {!fullscreen && (
        <button
          type="button"
          onClick={() => setFitMode((v) => !v)}
          title={t(lang, "common.fit")}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
          style={
            fitMode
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
          <Shrink size={12} />
          <span>{t(lang, "common.fit")}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setFullscreen((v) => !v)}
        title={t(lang, "common.fullscreen")}
        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border)",
          color: "var(--text-secondary)",
        }}
      >
        {fullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        <span className="hidden sm:inline">{t(lang, "common.fullscreen")}</span>
      </button>

      <button
        type="button"
        onClick={handleExportPng}
        disabled={exporting}
        title={t(lang, "common.exportPng")}
        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] disabled:opacity-50 cursor-pointer"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border)",
          color: "var(--text-secondary)",
        }}
      >
        <Download size={12} />
        <span>{t(lang, "common.exportPng")}</span>
      </button>
    </div>
  );

  return (
    <>
      <section className={`card-surface flex flex-col p-4 sm:p-5 ${className}`}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold leading-snug text-[var(--text)]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
            )}
          </div>
          {toolbarButtons}
        </div>

        <div
          ref={inlineBodyRef}
          className="relative w-full overflow-x-auto"
          style={{
            minHeight: `${fitMode ? fitHeight : minHeight}px`,
            maxHeight: fitMode ? `${fitHeight + 40}px` : undefined,
          }}
        >
          {children}
        </div>
      </section>

      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFullscreen(false);
          }}
        >
          <div
            className="flex h-[88vh] w-full max-w-[1320px] flex-col rounded-2xl border p-5 sm:p-6"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text)]">
                  {title}
                </h3>
                {subtitle && (
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {toolbarButtons}
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  aria-label={t(lang, "common.close")}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div
              ref={modalBodyRef}
              className="relative min-h-0 flex-1 overflow-auto"
            >
              {children}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
