"use client";

import React, { useState } from "react";
import {
  Copy,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import type { Lang } from "@/store/useAppStore";
import { useTacticalStore } from "@/store/useTacticalStore";

interface TacticalTimelineProps {
  lang: Lang;
  playbackProgress: number; // 0..1 overall across scenes
  onTogglePlay: () => void;
  onResetPlayback: () => void;
}

const SPEEDS: Array<0.5 | 1 | 1.5 | 2> = [0.5, 1, 1.5, 2];

export function TacticalTimeline({
  lang,
  playbackProgress,
  onTogglePlay,
  onResetPlayback,
}: TacticalTimelineProps) {
  const scenes = useTacticalStore((s) => s.scenes);
  const activeSceneIndex = useTacticalStore((s) => s.activeSceneIndex);
  const isPlaying = useTacticalStore((s) => s.isPlaying);
  const loop = useTacticalStore((s) => s.loop);
  const playbackSpeed = useTacticalStore((s) => s.playbackSpeed);

  const selectScene = useTacticalStore((s) => s.selectScene);
  const addScene = useTacticalStore((s) => s.addScene);
  const duplicateScene = useTacticalStore((s) => s.duplicateScene);
  const deleteScene = useTacticalStore((s) => s.deleteScene);
  const renameScene = useTacticalStore((s) => s.renameScene);
  const setSceneNote = useTacticalStore((s) => s.setSceneNote);
  const setLoop = useTacticalStore((s) => s.setLoop);
  const setPlaybackSpeed = useTacticalStore((s) => s.setPlaybackSpeed);

  const [renamingIndex, setRenamingIndex] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const activeScene = scenes[activeSceneIndex] ?? scenes[0];

  const startRename = (idx: number, currentName: string) => {
    setRenamingIndex(idx);
    setRenameDraft(currentName);
  };

  const commitRename = () => {
    if (renamingIndex !== null) {
      renameScene(renamingIndex, renameDraft);
      setRenamingIndex(null);
    }
  };

  return (
    <footer
      aria-label="Scene animation timeline"
      className="shrink-0 border-t px-3 py-2 space-y-2"
      style={{
        backgroundColor: "var(--tb-bar)",
        borderColor: "var(--tb-border)",
        color: "var(--tb-text)",
      }}
    >
      {/* Row 1: Playback Controls + Coaching Note */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={scenes.length < 2}
            title={
              scenes.length < 2
                ? lang === "th"
                  ? "เพิ่มอย่างน้อย 2 ซีนเพื่อเล่นแอนิเมชัน"
                  : "Add at least 2 scenes to animate"
                : isPlaying
                ? lang === "th"
                  ? "หยุด (Space)"
                  : "Pause (Space)"
                : lang === "th"
                ? "เล่นแอนิเมชัน (Space)"
                : "Play animation (Space)"
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-white transition-opacity cursor-pointer disabled:cursor-not-allowed"
            style={
              scenes.length < 2
                ? {
                    backgroundColor: "var(--tb-input)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--tb-border)",
                  }
                : { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
            }
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            <span>
              {isPlaying
                ? lang === "th"
                  ? "หยุด"
                  : "Pause"
                : lang === "th"
                ? "เล่น"
                : "Play"}
            </span>
          </button>

          <button
            type="button"
            onClick={onResetPlayback}
            title={lang === "th" ? "รีเซ็ตกลับซีนแรก" : "Reset to Scene 1"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            <RotateCcw size={13} />
          </button>

          <button
            type="button"
            onClick={() => selectScene(Math.max(0, activeSceneIndex - 1))}
            disabled={activeSceneIndex === 0}
            title={lang === "th" ? "ซีนก่อนหน้า" : "Previous scene"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            <SkipBack size={13} />
          </button>

          <button
            type="button"
            onClick={() => selectScene(Math.min(scenes.length - 1, activeSceneIndex + 1))}
            disabled={activeSceneIndex >= scenes.length - 1}
            title={lang === "th" ? "ซีนถัดไป" : "Next scene"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            <SkipForward size={13} />
          </button>

          <button
            type="button"
            onClick={() => setLoop(!loop)}
            title={lang === "th" ? "เล่นวนซ้ำ" : "Loop playback"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
            style={
              loop
                ? {
                    backgroundColor: "var(--brand-soft)",
                    borderColor: "var(--tb-accent)",
                    color: "var(--tb-accent)",
                  }
                : {
                    backgroundColor: "var(--tb-input)",
                    borderColor: "var(--tb-border)",
                    color: "var(--text-muted)",
                  }
            }
          >
            <Repeat size={13} />
          </button>

          {/* Speed Selector */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setPlaybackSpeed(sp)}
                className="rounded-md px-1.5 py-1 tabular-nums transition-colors cursor-pointer"
                style={
                  playbackSpeed === sp
                    ? { backgroundColor: "var(--tb-card)", color: "var(--tb-accent)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {/* Playback Progress Bar when multi-scene */}
        {scenes.length > 1 && (
          <div className="hidden lg:flex items-center gap-2 w-32">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--tb-input)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.round(playbackProgress * 100)}%`,
                  backgroundColor: "var(--tb-accent)",
                }}
              />
            </div>
            <span className="text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
              {activeSceneIndex + 1}/{scenes.length}
            </span>
          </div>
        )}

        {/* Per-Scene Coaching Note */}
        <div className="flex flex-1 items-center gap-2 min-w-[200px]">
          <span className="text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
            {lang === "th" ? "โน้ตโค้ช:" : "Note:"}
          </span>
          <input
            type="text"
            value={activeScene?.note ?? ""}
            onChange={(e) => setSceneNote(e.target.value)}
            aria-label={lang === "th" ? "โน้ตโค้ชสำหรับซีนนี้" : "Coaching note for this scene"}
            placeholder={
              lang === "th"
                ? "จดคำอธิบายแท็กติกสำหรับซีนนี้..."
                : "Add coaching note for this scene..."
            }
            className="h-8 w-full rounded-lg border px-2.5 text-xs"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
              color: "var(--tb-text)",
            }}
          />
        </div>
      </div>

      {/* Row 2: Multi-Scene Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {scenes.map((scene, idx) => {
          const active = idx === activeSceneIndex;
          const isRenaming = renamingIndex === idx;

          return (
            <div
              key={scene.id}
              className="group flex items-center gap-1 rounded-lg border px-2 py-1 text-xs shrink-0 transition-all"
              style={
                active
                  ? {
                      backgroundColor: "var(--tb-card)",
                      borderColor: "var(--tb-accent)",
                      color: "var(--tb-text)",
                    }
                  : {
                      backgroundColor: "var(--tb-input)",
                      borderColor: "var(--tb-border)",
                      color: "var(--text-muted)",
                    }
              }
            >
              {isRenaming ? (
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setRenamingIndex(null);
                  }}
                  className="w-28 rounded border px-1 py-0.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--tb-bar)",
                    borderColor: "var(--tb-accent)",
                    color: "var(--tb-text)",
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => selectScene(idx)}
                  onDoubleClick={() => startRename(idx, scene.name)}
                  className="flex items-center gap-1.5 font-semibold cursor-pointer"
                >
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold tabular-nums"
                    style={
                      active
                        ? { backgroundColor: "var(--tb-accent)", color: "#ffffff" }
                        : { backgroundColor: "var(--tb-hover)", color: "var(--text-muted)" }
                    }
                  >
                    {idx + 1}
                  </span>
                  <span className="max-w-[135px] truncate">{scene.name}</span>
                </button>
              )}

              {active && !isRenaming && (
                <div className="ml-1 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => startRename(idx, scene.name)}
                    aria-label={lang === "th" ? "เปลี่ยนชื่อซีน" : "Rename scene"}
                    title={lang === "th" ? "เปลี่ยนชื่อซีน" : "Rename scene"}
                    className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--tb-hover)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateScene(idx)}
                    aria-label={lang === "th" ? "ทำสำเนาซีน" : "Duplicate scene"}
                    title={lang === "th" ? "ทำสำเนาซีน" : "Duplicate scene"}
                    className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--tb-hover)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    <Copy size={12} />
                  </button>
                  {scenes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteScene(idx)}
                      aria-label={lang === "th" ? "ลบซีน" : "Delete scene"}
                      title={lang === "th" ? "ลบซีน" : "Delete scene"}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={addScene}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed px-2.5 py-1 text-xs font-semibold transition-colors hover:border-[var(--tb-accent)] hover:text-[var(--tb-accent)] shrink-0 cursor-pointer"
          style={{
            borderColor: "var(--tb-border)",
            color: "var(--text-muted)",
          }}
        >
          <Plus size={13} />
          <span>{lang === "th" ? "เพิ่มซีน" : "Add Scene"}</span>
        </button>
      </div>
    </footer>
  );
}
