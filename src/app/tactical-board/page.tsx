"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eraser,
  FolderOpen,
  Maximize2,
  Minimize2,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react";
import { ProjectsModal } from "@/components/tactical/ProjectsModal";
import { TacticalInspector } from "@/components/tactical/TacticalInspector";
import {
  TacticalPitchSvg,
  type InterpolatedFrame,
} from "@/components/tactical/TacticalPitchSvg";
import { TacticalTimeline } from "@/components/tactical/TacticalTimeline";
import { TacticalToolbar } from "@/components/tactical/TacticalToolbar";
import {
  TACTICAL_TOOLS,
  ZONE_GRID_OPTIONS,
  type PitchView,
  type ZoneGridId,
} from "@/components/tactical/presets";
import { useAppStore } from "@/store/useAppStore";
import {
  useTacticalStore,
  type PitchPlayerToken,
} from "@/store/useTacticalStore";

const STROKE_CYCLE = [2, 3, 4.5, 6];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolatePlayers(
  fromList: PitchPlayerToken[],
  toList: PitchPlayerToken[],
  t: number
): PitchPlayerToken[] {
  return fromList.map((fromTok, idx) => {
    const toTok = toList.find((p) => p.id === fromTok.id) ?? toList[idx] ?? fromTok;
    return {
      ...fromTok,
      x: lerp(fromTok.x, toTok.x, t),
      y: lerp(fromTok.y, toTok.y, t),
    };
  });
}

export default function TacticalBoardPage() {
  const lang = useAppStore((s) => s.lang);
  const toggleLang = useAppStore((s) => s.toggleLang);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const projectName = useTacticalStore((s) => s.projectName);
  const setProjectName = useTacticalStore((s) => s.setProjectName);
  const pitchView = useTacticalStore((s) => s.pitchView);
  const setPitchView = useTacticalStore((s) => s.setPitchView);
  const orientation = useTacticalStore((s) => s.orientation);
  const setOrientation = useTacticalStore((s) => s.setOrientation);
  const surface = useTacticalStore((s) => s.surface);
  const zoneGrid = useTacticalStore((s) => s.zoneGrid);
  const setZoneGrid = useTacticalStore((s) => s.setZoneGrid);
  const sidebarOpen = useTacticalStore((s) => s.sidebarOpen);
  const toggleSidebar = useTacticalStore((s) => s.toggleSidebar);

  const homeTeam = useTacticalStore((s) => s.homeTeam);
  const awayTeam = useTacticalStore((s) => s.awayTeam);
  const tokenSize = useTacticalStore((s) => s.tokenSize);
  const showNames = useTacticalStore((s) => s.showNames);
  const showNumbers = useTacticalStore((s) => s.showNumbers);
  const showPositions = useTacticalStore((s) => s.showPositions);

  const activeTool = useTacticalStore((s) => s.activeTool);
  const setActiveTool = useTacticalStore((s) => s.setActiveTool);
  const strokeColor = useTacticalStore((s) => s.strokeColor);
  const setStrokeColor = useTacticalStore((s) => s.setStrokeColor);
  const strokeWidth = useTacticalStore((s) => s.strokeWidth);
  const setStrokeWidth = useTacticalStore((s) => s.setStrokeWidth);
  const strokeOpacity = useTacticalStore((s) => s.strokeOpacity);
  const fillOpacity = useTacticalStore((s) => s.fillOpacity);
  const textSize = useTacticalStore((s) => s.textSize);
  const selectedDrawingId = useTacticalStore((s) => s.selectedDrawingId);
  const setSelectedDrawingId = useTacticalStore((s) => s.setSelectedDrawingId);

  const scenes = useTacticalStore((s) => s.scenes);
  const activeSceneIndex = useTacticalStore((s) => s.activeSceneIndex);
  const isPlaying = useTacticalStore((s) => s.isPlaying);
  const setIsPlaying = useTacticalStore((s) => s.setIsPlaying);
  const loop = useTacticalStore((s) => s.loop);
  const playbackSpeed = useTacticalStore((s) => s.playbackSpeed);
  const selectScene = useTacticalStore((s) => s.selectScene);

  const past = useTacticalStore((s) => s.past);
  const future = useTacticalStore((s) => s.future);
  const pushHistory = useTacticalStore((s) => s.pushHistory);
  const undo = useTacticalStore((s) => s.undo);
  const redo = useTacticalStore((s) => s.redo);

  const movePlayer = useTacticalStore((s) => s.movePlayer);
  const moveBall = useTacticalStore((s) => s.moveBall);
  const addDrawing = useTacticalStore((s) => s.addDrawing);
  const deleteDrawing = useTacticalStore((s) => s.deleteDrawing);
  const clearDrawings = useTacticalStore((s) => s.clearDrawings);
  const resetFormations = useTacticalStore((s) => s.resetFormations);
  const loadFourSceneDemo = useTacticalStore((s) => s.loadFourSceneDemo);

  const studioRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [projectsOpen, setProjectsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [interpolated, setInterpolated] = useState<InterpolatedFrame | null>(null);

  const activeScene = scenes[activeSceneIndex] ?? scenes[0];

  // Close inspector drawer by default on narrow viewports so the pitch is visible first
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      useTacticalStore.setState({ sidebarOpen: false });
    }
  }, []);

  // Track Fullscreen API state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await studioRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen restrictions
    }
  };

  // Smooth linear interpolation playback loop across scenes
  useEffect(() => {
    if (!isPlaying || scenes.length < 2) {
      setInterpolated(null);
      return;
    }

    const totalSegments = scenes.length - 1;
    const baseSegmentMs = 1800; // 1.8s per scene transition at 1x
    let rafId = 0;
    let lastTs: number | null = null;
    const startIdx = useTacticalStore.getState().activeSceneIndex;
    let elapsedUnits = startIdx >= totalSegments ? 0 : startIdx;

    const tick = (ts: number) => {
      if (lastTs === null) {
        lastTs = ts;
      }
      const deltaMs = Math.min(100, ts - lastTs);
      lastTs = ts;

      const segmentMs = baseSegmentMs / playbackSpeed;
      elapsedUnits += deltaMs / segmentMs;

      if (elapsedUnits >= totalSegments) {
        if (loop) {
          elapsedUnits = elapsedUnits % totalSegments;
        } else {
          setPlaybackProgress(1);
          setInterpolated(null);
          selectScene(scenes.length - 1);
          setIsPlaying(false);
          return;
        }
      }

      const segIdx = Math.min(totalSegments - 1, Math.floor(elapsedUnits));
      const localT = elapsedUnits - segIdx;
      const fromScene = scenes[segIdx];
      const toScene = scenes[segIdx + 1];

      if (fromScene && toScene) {
        setInterpolated({
          homePlayers: interpolatePlayers(fromScene.homePlayers, toScene.homePlayers, localT),
          awayPlayers: interpolatePlayers(fromScene.awayPlayers, toScene.awayPlayers, localT),
          ball: {
            x: lerp(fromScene.ball.x, toScene.ball.x, localT),
            y: lerp(fromScene.ball.y, toScene.ball.y, localT),
            visible: fromScene.ball.visible || toScene.ball.visible,
          },
        });
        setPlaybackProgress(elapsedUnits / totalSegments);

        // Keep activeSceneIndex synced to the current source scene
        if (useTacticalStore.getState().activeSceneIndex !== segIdx) {
          useTacticalStore.setState({ activeSceneIndex: segIdx });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isPlaying, scenes, playbackSpeed, loop, selectScene, setIsPlaying]);

  const handleTogglePlay = useCallback(() => {
    if (scenes.length < 2) return;
    if (isPlaying) {
      setIsPlaying(false);
      setInterpolated(null);
    } else {
      if (activeSceneIndex >= scenes.length - 1) {
        selectScene(0);
      }
      setIsPlaying(true);
    }
  }, [scenes.length, isPlaying, activeSceneIndex, selectScene, setIsPlaying]);

  const handleResetPlayback = useCallback(() => {
    setIsPlaying(false);
    setInterpolated(null);
    setPlaybackProgress(0);
    selectScene(0);
  }, [selectScene, setIsPlaying]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && key === "y") || (mod && key === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedDrawingId) {
        e.preventDefault();
        deleteDrawing(selectedDrawingId);
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      if (!mod && !e.altKey) {
        const matched = TACTICAL_TOOLS.find(
          (t) => t.shortcut.toLowerCase() === key
        );
        if (matched) {
          e.preventDefault();
          setActiveTool(matched.id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, selectedDrawingId, deleteDrawing, setActiveTool, handleTogglePlay]);

  // High-resolution SVG-to-Canvas PNG Export
  const handleExportPng = async () => {
    const svg = svgRef.current;
    if (!svg || exporting) return;
    setExporting(true);
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      const vb = (svg.getAttribute("viewBox") || "0 0 1120 750")
        .split(/\s+/)
        .map(Number);
      const width = vb[2] || 1120;
      const height = vb[3] || 750;
      clone.setAttribute("width", String(width));
      clone.setAttribute("height", String(height));

      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(clone);
      const blob = new Blob([svgString], {
        type: "image/svg+xml;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);

      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const scale = 2;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0, width, height);
            const pngUrl = canvas.toDataURL("image/png");
            const a = document.createElement("a");
            const slug = projectName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/(^-|-$)/g, "");
            a.download = `laliga-tactical-${slug || "plan"}.png`;
            a.href = pngUrl;
            a.click();
          }
          URL.revokeObjectURL(url);
          resolve();
        };
        img.onerror = (err) => {
          URL.revokeObjectURL(url);
          reject(err);
        };
        img.src = url;
      });
    } catch {
      // fallback silently if browser blocks canvas export
    } finally {
      setExporting(false);
    }
  };

  const cycleStrokeWidth = () => {
    const idx = STROKE_CYCLE.findIndex((w) => Math.abs(w - strokeWidth) < 0.25);
    const next = STROKE_CYCLE[(idx + 1) % STROKE_CYCLE.length];
    setStrokeWidth(next);
  };

  const renderedHome = interpolated?.homePlayers ?? activeScene?.homePlayers ?? [];
  const renderedAway = interpolated?.awayPlayers ?? activeScene?.awayPlayers ?? [];
  const renderedBall = interpolated?.ball ?? activeScene?.ball ?? { x: 50, y: 50, visible: true };
  const renderedDrawings = activeScene?.drawings ?? [];

  const progressRatio = useMemo(() => {
    if (isPlaying) return playbackProgress;
    if (scenes.length <= 1) return 1;
    return activeSceneIndex / (scenes.length - 1);
  }, [isPlaying, playbackProgress, scenes.length, activeSceneIndex]);

  return (
    <div
      ref={studioRef}
      className="fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--tb-canvas)",
        color: "var(--tb-text)",
      }}
    >
      <h1 className="sr-only">
        {lang === "th" ? "กระดานแท็กติกลาลีกา" : "La Liga Tactical Board Studio"}
      </h1>
      {/* ==================== TOP STUDIO BAR ==================== */}
      <header
        aria-label={lang === "th" ? "แถบเครื่องมือกระดานแท็กติก" : "Tactical studio toolbar"}
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-2.5 overflow-x-auto"
        style={{
          backgroundColor: "var(--tb-bar)",
          borderColor: "var(--tb-border)",
          borderTop: "3px solid var(--brand-fill)",
        }}
      >
        {/* Left: Back + Editable Project Name + Saved Pill + Projects Button */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/"
            prefetch={false}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors hover:border-[var(--tb-accent)] hover:text-[var(--tb-accent)]"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
              color: "var(--tb-text)",
            }}
            title={lang === "th" ? "กลับหน้าหลัก" : "Back to dashboard"}
          >
            <ArrowLeft size={14} />
            <span className="hidden sm:inline">
              {lang === "th" ? "หน้าหลัก" : "Dashboard"}
            </span>
          </Link>

          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            aria-label="Project name"
            className="h-8 w-28 sm:w-44 md:w-52 rounded-lg border px-2.5 text-xs font-bold focus:border-[var(--brand-fill)]"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
              color: "var(--tb-text)",
            }}
          />

          <span
            className="hidden md:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: "var(--success-soft)",
              color: "var(--success)",
            }}
          >
            <CheckCircle2 size={11} />
            <span>{lang === "th" ? "บันทึกแล้ว" : "Saved"}</span>
          </span>

          <button
            type="button"
            onClick={() => setProjectsOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--tb-accent)] cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            <FolderOpen size={13} />
            <span className="hidden md:inline">
              {lang === "th" ? "โปรเจกต์" : "Projects"}
            </span>
          </button>
        </div>

        {/* Center: Pitch Views + Orientation + Zones + 4-Scene Demo */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Pitch View Switcher */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            {(
              [
                { id: "full", en: "Full Pitch", shortEn: "Full", th: "เต็มสนาม" },
                { id: "left", en: "Left Half", shortEn: "Left", th: "ครึ่งซ้าย" },
                { id: "right", en: "Right Half", shortEn: "Right", th: "ครึ่งขวา" },
              ] as Array<{ id: PitchView; en: string; shortEn: string; th: string }>
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={pitchView === v.id}
                onClick={() => setPitchView(v.id)}
                className="rounded-md px-2 py-1 transition-colors cursor-pointer whitespace-nowrap"
                style={
                  pitchView === v.id
                    ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {lang === "th" ? (
                  v.th
                ) : (
                  <>
                    <span className="hidden sm:inline">{v.en}</span>
                    <span className="sm:hidden">{v.shortEn}</span>
                  </>
                )}
              </button>
            ))}
          </div>

          {/* Horizontal / Vertical Orientation */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            {(
              [
                { id: "horizontal", en: "Horizontal", th: "แนวนอน" },
                { id: "vertical", en: "Vertical", th: "แนวตั้ง" },
              ] as const
            ).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOrientation(o.id)}
                className="rounded-md px-2 py-1 transition-colors cursor-pointer whitespace-nowrap"
                style={
                  orientation === o.id
                    ? { backgroundColor: "var(--tb-card)", color: "var(--tb-text)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lang === "th" ? o.th : o.en}
              </button>
            ))}
          </div>

          {/* Zones Selector */}
          <select
            aria-label="Tactical zones"
            value={zoneGrid}
            onChange={(e) => setZoneGrid(e.target.value as ZoneGridId)}
            className="h-8 rounded-lg border px-2 text-xs font-semibold outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
              color: "var(--tb-text)",
            }}
          >
            {ZONE_GRID_OPTIONS.map((z) => (
              <option key={z.id} value={z.id}>
                {lang === "th" ? `โซน: ${z.labelTh}` : `Zones: ${z.labelEn}`}
              </option>
            ))}
          </select>

          {/* 4-Scene Demo */}
          <button
            type="button"
            onClick={loadFourSceneDemo}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: "var(--brand-soft)",
              borderColor: "var(--brand-fill)",
              color: "var(--brand-text)",
            }}
            title={
              lang === "th"
                ? "โหลดเดโม 4 ซีน เอล กลาซิโก (บาร์ซา vs มาดริด)"
                : "Load 4-Scene El Clásico Demo"
            }
          >
            <Sparkles size={13} />
            <span>{lang === "th" ? "เดโม 4 ซีน" : "4-Scene Demo"}</span>
          </button>
        </div>

        {/* Right: Clear Drawings, Reset Formations, Fullscreen, Lang, Theme, Export PNG, Toggle Sidebar */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={clearDrawings}
            title={lang === "th" ? "ล้างเส้นวาดทั้งหมด" : "Clear Drawings"}
            className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium hover:border-[var(--tb-accent)] cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            <Eraser size={13} />
            <span className="hidden 2xl:inline">
              {lang === "th" ? "ล้างเส้น" : "Clear"}
            </span>
          </button>

          <button
            type="button"
            onClick={resetFormations}
            title={lang === "th" ? "รีเซ็ตตำแหน่งแผนการเล่น" : "Reset Formations"}
            className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium hover:border-[var(--tb-accent)] cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            <RotateCcw size={13} />
            <span className="hidden 2xl:inline">
              {lang === "th" ? "รีเซ็ตแผน" : "Reset"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={lang === "th" ? "เต็มหน้าจอ" : "Fullscreen"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>

          <button
            type="button"
            onClick={toggleLang}
            title={lang === "th" ? "Switch to English" : "สลับเป็นภาษาไทย"}
            className="inline-flex h-8 items-center justify-center rounded-lg border px-2 text-[11px] font-bold cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            {lang === "th" ? "ไทย" : "EN"}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={lang === "th" ? "สลับโหมดมืด/สว่าง" : "Toggle Dark/Light Theme"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            disabled={exporting}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-white transition-opacity disabled:opacity-50 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: "var(--brand-fill)" }}
          >
            <Download size={13} />
            <span>{exporting ? "..." : "PNG"}</span>
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            title={
              sidebarOpen
                ? lang === "th"
                  ? "ซ่อนแถบข้าง"
                  : "Hide Sidebar"
                : lang === "th"
                ? "แสดงแถบข้าง"
                : "Show Sidebar"
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer"
            style={{
              backgroundColor: "var(--tb-card)",
              borderColor: "var(--tb-border)",
            }}
          >
            {sidebarOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
          </button>
        </div>
      </header>

      {/* ==================== STUDIO WORKSPACE ==================== */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Vertical Drawing Toolbar */}
        <TacticalToolbar
          lang={lang}
          activeTool={activeTool}
          strokeColor={strokeColor}
          strokeWidth={strokeWidth}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          hasSelection={Boolean(selectedDrawingId)}
          onSelectTool={setActiveTool}
          onSelectColor={setStrokeColor}
          onCycleStrokeWidth={cycleStrokeWidth}
          onUndo={undo}
          onRedo={redo}
          onDeleteSelected={() => {
            if (selectedDrawingId) deleteDrawing(selectedDrawingId);
          }}
        />

        {/* Center Interactive SVG Pitch */}
        <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          <TacticalPitchSvg
            lang={lang}
            svgRef={svgRef}
            surface={surface}
            pitchView={pitchView}
            orientation={orientation}
            zoneGrid={zoneGrid}
            homeTeam={homeTeam}
            awayTeam={awayTeam}
            homePlayers={renderedHome}
            awayPlayers={renderedAway}
            ball={renderedBall}
            drawings={renderedDrawings}
            activeTool={activeTool}
            strokeColor={strokeColor}
            strokeWidth={strokeWidth}
            strokeOpacity={strokeOpacity}
            fillOpacity={fillOpacity}
            textSize={textSize}
            selectedDrawingId={selectedDrawingId}
            tokenSize={tokenSize}
            showNames={showNames}
            showNumbers={showNumbers}
            showPositions={showPositions}
            isPlaying={isPlaying}
            onStartDrag={pushHistory}
            onMovePlayer={movePlayer}
            onMoveBall={moveBall}
            onAddDrawing={addDrawing}
            onSelectDrawing={setSelectedDrawingId}
            onDeleteDrawing={deleteDrawing}
          />
        </div>

        {/* Right Collapsible Inspector Sidebar (slide-over drawer on mobile <1024px) */}
        {sidebarOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={toggleSidebar}
              className="fixed inset-0 z-30 bg-black/45 lg:hidden"
            />
            <div className="fixed bottom-0 right-0 top-12 z-40 flex max-w-[92vw] shadow-2xl lg:relative lg:inset-auto lg:z-auto lg:shadow-none">
              <TacticalInspector lang={lang} />
            </div>
          </>
        )}
      </div>

      {/* ==================== BOTTOM SCENE TIMELINE ==================== */}
      <TacticalTimeline
        lang={lang}
        playbackProgress={progressRatio}
        onTogglePlay={handleTogglePlay}
        onResetPlayback={handleResetPlayback}
      />

      {/* Saved Projects Modal */}
      <ProjectsModal
        open={projectsOpen}
        lang={lang}
        onClose={() => setProjectsOpen(false)}
      />
    </div>
  );
}
