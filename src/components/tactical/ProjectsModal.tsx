"use client";

import React from "react";
import { FilePlus2, FolderOpen, Save, Trash2, X } from "lucide-react";
import { formatDateShort } from "@/lib/format";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import type { Lang } from "@/store/useAppStore";
import { useTacticalStore } from "@/store/useTacticalStore";

interface ProjectsModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
}

export function ProjectsModal({ open, lang, onClose }: ProjectsModalProps) {
  const projectId = useTacticalStore((s) => s.projectId);
  const projectName = useTacticalStore((s) => s.projectName);
  const savedProjects = useTacticalStore((s) => s.savedProjects);
  const saveCurrentProject = useTacticalStore((s) => s.saveCurrentProject);
  const loadProject = useTacticalStore((s) => s.loadProject);
  const createNewProject = useTacticalStore((s) => s.createNewProject);
  const deleteProject = useTacticalStore((s) => s.deleteProject);
  const dialogRef = useDialogA11y<HTMLDivElement>({ open, onClose });

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--tb-panel)",
          borderColor: "var(--tb-border)",
          color: "var(--tb-text)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{
            backgroundColor: "var(--tb-bar)",
            borderColor: "var(--tb-border)",
          }}
        >
          <div className="flex items-center gap-2">
            <FolderOpen size={17} style={{ color: "var(--tb-accent)" }} />
            <h2 id="projects-modal-title" className="font-display text-base font-bold">
              {lang === "th" ? "โปรเจกต์แท็กติกที่บันทึกไว้" : "Saved Tactical Projects"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === "th" ? "ปิดหน้าต่าง" : "Close modal"}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--tb-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3" style={{ borderColor: "var(--tb-border)" }}>
          <div className="text-xs text-[var(--text-muted)]">
            {lang === "th" ? "กำลังแก้ไข:" : "Active:"}{" "}
            <span className="font-semibold text-[var(--tb-text)]">{projectName}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => saveCurrentProject()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--brand-fill)" }}
            >
              <Save size={13} />
              <span>{lang === "th" ? "บันทึกโปรเจกต์นี้" : "Save Current"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                createNewProject();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--tb-card)",
                borderColor: "var(--tb-border)",
              }}
            >
              <FilePlus2 size={13} />
              <span>{lang === "th" ? "สร้างใหม่" : "New Plan"}</span>
            </button>
          </div>
        </div>

        {/* Project List */}
        <div className="max-h-[340px] overflow-y-auto p-4 space-y-2">
          {savedProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-center text-xs text-[var(--text-muted)]">
              {lang === "th"
                ? "ยังไม่มีโปรเจกต์ที่บันทึก กด 'บันทึกโปรเจกต์นี้' เพื่อเก็บลงเครื่อง (localStorage)"
                : "No saved projects yet. Click 'Save Current' to snapshot this tactical plan in localStorage."}
            </div>
          ) : (
            savedProjects.map((proj) => {
              const isCurrent = proj.id === projectId;
              return (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-3 rounded-xl border p-3"
                  style={{
                    backgroundColor: "var(--tb-card)",
                    borderColor: isCurrent ? "var(--tb-accent)" : "var(--tb-border)",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{proj.name}</span>
                      {isCurrent && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: "var(--brand-soft)",
                            color: "var(--tb-accent)",
                          }}
                        >
                          {lang === "th" ? "ปัจจุบัน" : "Active"}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {proj.homeTeam.shortName} vs {proj.awayTeam.shortName} •{" "}
                      {proj.scenes.length} {lang === "th" ? "ซีน" : proj.scenes.length === 1 ? "scene" : "scenes"} •{" "}
                      {formatDateShort(proj.updatedAt, lang)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        loadProject(proj.id);
                        onClose();
                      }}
                      className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:border-[var(--tb-accent)] hover:text-[var(--tb-accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                      }}
                    >
                      {lang === "th" ? "เปิด" : "Load"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteProject(proj.id)}
                      aria-label={lang === "th" ? "ลบโปรเจกต์" : "Delete project"}
                      className="rounded-lg border p-1.5 text-[var(--text-muted)] hover:border-[var(--danger)] hover:text-[var(--danger-text)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
