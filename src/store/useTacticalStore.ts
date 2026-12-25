"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  BARCELONA_FALLBACK_SQUAD,
  BASE_FORMATIONS,
  FALLBACK_LALIGA_CLUBS,
  PHASE_PRESETS,
  REAL_MADRID_FALLBACK_SQUAD,
  buildFallbackSquad,
  mirrorSlotsForAway,
  type DrawingToolId,
  type FormationSlot,
  type PitchOrientation,
  type PitchSurfaceId,
  type PitchView,
  type PositionGroup,
  type TacticalSquadPlayer,
  type ZoneGridId,
} from "@/components/tactical/presets";

export type TeamSide = "home" | "away";

export interface PitchPlayerToken {
  id: string;
  playerId: string;
  name: string;
  number: number;
  position: PositionGroup;
  role: string;
  x: number; // 0..100
  y: number; // 0..100
  isGk: boolean;
}

export interface BallState {
  x: number;
  y: number;
  visible: boolean;
}

export interface TacticalDrawing {
  id: string;
  type: Exclude<DrawingToolId, "select" | "ball" | "eraser">;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  points?: Array<{ x: number; y: number }>;
  text?: string;
  color: string;
  strokeWidth: number;
  opacity: number;
  fillOpacity: number;
  textSize: number;
}

export interface TacticalScene {
  id: string;
  name: string;
  note: string;
  homePlayers: PitchPlayerToken[];
  awayPlayers: PitchPlayerToken[];
  ball: BallState;
  drawings: TacticalDrawing[];
}

export interface TeamConfig {
  clubSlug: string;
  clubName: string;
  shortName: string;
  logo: string;
  kitColor: string;
  numberColor: string;
  gkColor: string;
  formation: string;
  squad: TacticalSquadPlayer[];
}

export interface CustomFormation {
  id: string;
  name: string;
  slots: FormationSlot[];
}

export interface TacticalProjectSnapshot {
  id: string;
  name: string;
  updatedAt: string;
  pitchView: PitchView;
  orientation: PitchOrientation;
  surface: PitchSurfaceId;
  zoneGrid: ZoneGridId;
  homeTeam: TeamConfig;
  awayTeam: TeamConfig;
  scenes: TacticalScene[];
}

interface SceneHistoryEntry {
  sceneIndex: number;
  scene: TacticalScene;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36).slice(-4)}`;
}

function cloneScene(scene: TacticalScene): TacticalScene {
  return {
    ...scene,
    homePlayers: scene.homePlayers.map((p) => ({ ...p })),
    awayPlayers: scene.awayPlayers.map((p) => ({ ...p })),
    ball: { ...scene.ball },
    drawings: scene.drawings.map((d) => ({
      ...d,
      points: d.points ? d.points.map((pt) => ({ ...pt })) : undefined,
    })),
  };
}

function assignSquadToSlots(
  squad: TacticalSquadPlayer[],
  slots: FormationSlot[],
  side: TeamSide
): PitchPlayerToken[] {
  const effectiveSlots = side === "home" ? slots : mirrorSlotsForAway(slots);
  const used = new Set<string>();

  const pickPlayer = (pos: PositionGroup): TacticalSquadPlayer => {
    const exact = squad.find((p) => !used.has(p.id) && p.position === pos);
    if (exact) {
      used.add(exact.id);
      return exact;
    }
    const fallback = squad.find((p) => !used.has(p.id));
    if (fallback) {
      used.add(fallback.id);
      return fallback;
    }
    return {
      id: `${side}-extra-${used.size + 1}`,
      name: `Player ${used.size + 1}`,
      number: used.size + 1,
      position: pos,
    };
  };

  return effectiveSlots.map((slot, idx) => {
    const player = pickPlayer(slot.position);
    return {
      id: `${side}-token-${idx}`,
      playerId: player.id,
      name: player.name,
      number: player.number,
      position: slot.position,
      role: slot.role,
      x: slot.x,
      y: slot.y,
      isGk: slot.position === "GK" || idx === 0,
    };
  });
}

function createDefaultTeams(): { homeTeam: TeamConfig; awayTeam: TeamConfig } {
  const barca = FALLBACK_LALIGA_CLUBS[0];
  const madrid = FALLBACK_LALIGA_CLUBS[1];

  return {
    homeTeam: {
      clubSlug: barca.slug,
      clubName: barca.name,
      shortName: barca.shortName,
      logo: barca.logo,
      kitColor: barca.kitColor,
      numberColor: barca.numberColor,
      gkColor: barca.gkColor,
      formation: "4-3-3",
      squad: BARCELONA_FALLBACK_SQUAD.map((p) => ({ ...p })),
    },
    awayTeam: {
      clubSlug: madrid.slug,
      clubName: madrid.name,
      shortName: madrid.shortName,
      logo: madrid.logo,
      kitColor: madrid.kitColor,
      numberColor: madrid.numberColor,
      gkColor: madrid.gkColor,
      formation: "4-2-3-1",
      squad: REAL_MADRID_FALLBACK_SQUAD.map((p) => ({ ...p })),
    },
  };
}

function createInitialScene(homeTeam: TeamConfig, awayTeam: TeamConfig): TacticalScene {
  const homeSlots = BASE_FORMATIONS[homeTeam.formation] ?? BASE_FORMATIONS["4-3-3"];
  const awaySlots = BASE_FORMATIONS[awayTeam.formation] ?? BASE_FORMATIONS["4-2-3-1"];

  return {
    id: makeId("scene"),
    name: "Scene 1",
    note: "",
    homePlayers: assignSquadToSlots(homeTeam.squad, homeSlots, "home"),
    awayPlayers: assignSquadToSlots(awayTeam.squad, awaySlots, "away"),
    ball: { x: 50, y: 50, visible: true },
    drawings: [],
  };
}

function buildElClasicoFourSceneDemo(): {
  homeTeam: TeamConfig;
  awayTeam: TeamConfig;
  scenes: TacticalScene[];
} {
  const { homeTeam, awayTeam } = createDefaultTeams();

  const makeHome = (coords: Array<[number, number, string]>): PitchPlayerToken[] =>
    coords.map(([x, y, role], i) => {
      const p = BARCELONA_FALLBACK_SQUAD[i];
      return {
        id: `home-token-${i}`,
        playerId: p.id,
        name: p.name,
        number: p.number,
        position: p.position,
        role,
        x,
        y,
        isGk: i === 0,
      };
    });

  const makeAway = (coords: Array<[number, number, string]>): PitchPlayerToken[] =>
    coords.map(([x, y, role], i) => {
      const p = REAL_MADRID_FALLBACK_SQUAD[i];
      return {
        id: `away-token-${i}`,
        playerId: p.id,
        name: p.name,
        number: p.number,
        position: p.position,
        role,
        x,
        y,
        isGk: i === 0,
      };
    });

  // Scene 1: 3-2-5 Build-up vs 4-4-2 Mid-Block
  const s1: TacticalScene = {
    id: "demo-scene-1",
    name: "1. Build-up (3-2-5)",
    note: "Barça morphs into a 3-2-5: Koundé tucks into back 3 while Balde pushes high left; Cubarsí prepares vertical line-breaker.",
    homePlayers: makeHome([
      [8, 50, "GK"],
      [54, 12, "LWB"],
      [25, 36, "LCB"],
      [24, 56, "CB"],
      [28, 76, "RCB"],
      [39, 44, "LDM"],
      [41, 61, "RDM"],
      [58, 66, "RHS"],
      [59, 30, "LHS"],
      [66, 48, "ST"],
      [61, 88, "RW"],
    ]),
    awayPlayers: makeAway([
      [93, 50, "GK"],
      [75, 80, "LB"],
      [76, 58, "LCB"],
      [76, 42, "RCB"],
      [75, 20, "RB"],
      [61, 44, "LDM"],
      [61, 60, "RDM"],
      [48, 56, "CAM"],
      [62, 20, "LM"],
      [46, 42, "ST"],
      [62, 80, "RM"],
    ]),
    ball: { x: 26, y: 39, visible: true },
    drawings: [
      {
        id: "demo-d1",
        type: "zone",
        x1: 52,
        y1: 58,
        x2: 68,
        y2: 75,
        color: "#facc15",
        strokeWidth: 2,
        opacity: 0.9,
        fillOpacity: 0.22,
        textSize: 14,
      },
      {
        id: "demo-d2",
        type: "arrow",
        x1: 27,
        y1: 39,
        x2: 40,
        y2: 60,
        color: "#facc15",
        strokeWidth: 3,
        opacity: 0.95,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d3",
        type: "dashed-arrow",
        x1: 54,
        y1: 12,
        x2: 66,
        y2: 11,
        color: "#38bdf8",
        strokeWidth: 2.5,
        opacity: 0.9,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d4",
        type: "text",
        x1: 60,
        y1: 54,
        x2: 60,
        y2: 54,
        text: "Target Half-Space Pocket",
        color: "#facc15",
        strokeWidth: 2,
        opacity: 1,
        fillOpacity: 0.2,
        textSize: 13,
      },
    ],
  };

  // Scene 2: Line-Breaking Progression into Zone 14
  const s2: TacticalScene = {
    id: "demo-scene-2",
    name: "2. Line-Breaker",
    note: "Pedri receives on the half-turn and threads a vertical pass between Madrid's midfield line into Dani Olmo in Zone 14.",
    homePlayers: makeHome([
      [14, 50, "GK"],
      [66, 11, "LWB"],
      [38, 38, "LCB"],
      [37, 57, "CB"],
      [42, 77, "RCB"],
      [50, 44, "LDM"],
      [51, 61, "RDM"],
      [69, 63, "RHS"],
      [70, 29, "LHS"],
      [77, 46, "ST"],
      [73, 88, "RW"],
    ]),
    awayPlayers: makeAway([
      [93, 50, "GK"],
      [81, 78, "LB"],
      [82, 57, "LCB"],
      [82, 43, "RCB"],
      [81, 22, "RB"],
      [68, 46, "LDM"],
      [69, 64, "RDM"],
      [57, 53, "CAM"],
      [69, 23, "LM"],
      [55, 39, "ST"],
      [69, 80, "RM"],
    ]),
    ball: { x: 68, y: 62, visible: true },
    drawings: [
      {
        id: "demo-d5",
        type: "arrow",
        x1: 52,
        y1: 61,
        x2: 68,
        y2: 63,
        color: "#facc15",
        strokeWidth: 3,
        opacity: 0.95,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d6",
        type: "curved-arrow",
        x1: 70,
        y1: 64,
        x2: 79,
        y2: 86,
        color: "#22c55e",
        strokeWidth: 3,
        opacity: 0.95,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d7",
        type: "dashed-arrow",
        x1: 73,
        y1: 88,
        x2: 83,
        y2: 84,
        color: "#38bdf8",
        strokeWidth: 2.5,
        opacity: 0.9,
        fillOpacity: 0.2,
        textSize: 14,
      },
    ],
  };

  // Scene 3: Half-Space Overload & Cutback
  const s3: TacticalScene = {
    id: "demo-scene-3",
    name: "3. Half-Space Cutback",
    note: "Lamine Yamal isolates Mendy wide right, slips Koundé on the underlap while Raphinha attacks the far post & Lewandowski pins both CBs.",
    homePlayers: makeHome([
      [20, 50, "GK"],
      [75, 16, "LWB"],
      [48, 38, "LCB"],
      [48, 58, "CB"],
      [62, 74, "RCB"],
      [61, 46, "LDM"],
      [66, 61, "RDM"],
      [81, 66, "RHS"],
      [82, 30, "LHS"],
      [87, 47, "ST"],
      [86, 86, "RW"],
    ]),
    awayPlayers: makeAway([
      [94, 52, "GK"],
      [88, 81, "LB"],
      [88, 56, "LCB"],
      [88, 43, "RCB"],
      [85, 26, "RB"],
      [78, 51, "LDM"],
      [78, 68, "RDM"],
      [68, 54, "CAM"],
      [76, 28, "LM"],
      [56, 38, "ST"],
      [79, 80, "RM"],
    ]),
    ball: { x: 87, y: 83, visible: true },
    drawings: [
      {
        id: "demo-d8",
        type: "curved-arrow",
        x1: 87,
        y1: 83,
        x2: 84,
        y2: 59,
        color: "#facc15",
        strokeWidth: 3.5,
        opacity: 1,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d9",
        type: "dashed-arrow",
        x1: 82,
        y1: 30,
        x2: 89,
        y2: 39,
        color: "#ff4b44",
        strokeWidth: 3,
        opacity: 0.95,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d10",
        type: "circle",
        x1: 81,
        y1: 58,
        x2: 86,
        y2: 63,
        color: "#22c55e",
        strokeWidth: 2.5,
        opacity: 0.95,
        fillOpacity: 0.2,
        textSize: 14,
      },
    ],
  };

  // Scene 4: Penalty Spot Finish & 2-3 Rest-Defense
  const s4: TacticalScene = {
    id: "demo-scene-4",
    name: "4. Cutback Finish",
    note: "First-time finish from the cutback zone (0.38 xG) while Cubarsí, Araújo & De Jong hold 2-3 rest-defense against Mbappé's transition.",
    homePlayers: makeHome([
      [22, 50, "GK"],
      [77, 19, "LWB"],
      [50, 39, "LCB"],
      [50, 59, "CB"],
      [64, 72, "RCB"],
      [63, 47, "LDM"],
      [70, 62, "RDM"],
      [85, 58, "RHS"],
      [89, 38, "LHS"],
      [90, 48, "ST"],
      [88, 84, "RW"],
    ]),
    awayPlayers: makeAway([
      [95, 50, "GK"],
      [90, 77, "LB"],
      [90, 54, "LCB"],
      [90, 42, "RCB"],
      [88, 30, "RB"],
      [81, 49, "LDM"],
      [82, 66, "RDM"],
      [71, 52, "CAM"],
      [76, 31, "LM"],
      [53, 37, "ST"],
      [82, 79, "RM"],
    ]),
    ball: { x: 86, y: 57, visible: true },
    drawings: [
      {
        id: "demo-d11",
        type: "arrow",
        x1: 86,
        y1: 57,
        x2: 96,
        y2: 46,
        color: "#ff4b44",
        strokeWidth: 4,
        opacity: 1,
        fillOpacity: 0.2,
        textSize: 14,
      },
      {
        id: "demo-d12",
        type: "zone",
        x1: 45,
        y1: 30,
        x2: 67,
        y2: 76,
        color: "#38bdf8",
        strokeWidth: 2,
        opacity: 0.85,
        fillOpacity: 0.14,
        textSize: 13,
      },
      {
        id: "demo-d13",
        type: "text",
        x1: 56,
        y1: 27,
        x2: 56,
        y2: 27,
        text: "2-3 Rest-Defense Shield",
        color: "#38bdf8",
        strokeWidth: 2,
        opacity: 1,
        fillOpacity: 0.2,
        textSize: 13,
      },
    ],
  };

  return { homeTeam, awayTeam, scenes: [s1, s2, s3, s4] };
}

export interface TacticalState {
  projectId: string;
  projectName: string;
  savedAt: string;
  savedProjects: TacticalProjectSnapshot[];

  pitchView: PitchView;
  orientation: PitchOrientation;
  surface: PitchSurfaceId;
  zoneGrid: ZoneGridId;
  sidebarOpen: boolean;

  homeTeam: TeamConfig;
  awayTeam: TeamConfig;
  customFormations: CustomFormation[];

  tokenSize: number;
  showNames: boolean;
  showNumbers: boolean;
  showPositions: boolean;

  activeTool: DrawingToolId;
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  fillOpacity: number;
  textSize: number;
  selectedDrawingId: string | null;

  scenes: TacticalScene[];
  activeSceneIndex: number;
  isPlaying: boolean;
  loop: boolean;
  playbackSpeed: 0.5 | 1 | 1.5 | 2;

  past: SceneHistoryEntry[];
  future: SceneHistoryEntry[];

  // Actions
  setProjectName: (name: string) => void;
  setPitchView: (view: PitchView) => void;
  setOrientation: (orientation: PitchOrientation) => void;
  setSurface: (surface: PitchSurfaceId) => void;
  setZoneGrid: (grid: ZoneGridId) => void;
  toggleSidebar: () => void;

  setTokenSize: (size: number) => void;
  setShowNames: (v: boolean) => void;
  setShowNumbers: (v: boolean) => void;
  setShowPositions: (v: boolean) => void;

  setActiveTool: (tool: DrawingToolId) => void;
  setStrokeColor: (hex: string) => void;
  setStrokeWidth: (w: number) => void;
  setStrokeOpacity: (o: number) => void;
  setFillOpacity: (o: number) => void;
  setTextSize: (s: number) => void;
  setSelectedDrawingId: (id: string | null) => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  movePlayer: (side: TeamSide, tokenId: string, x: number, y: number) => void;
  moveBall: (x: number, y: number, visible?: boolean) => void;
  addDrawing: (drawing: TacticalDrawing) => void;
  deleteDrawing: (drawingId: string) => void;
  clearDrawings: () => void;

  applyFormation: (side: TeamSide, formationKey: string) => void;
  applyPhasePreset: (side: TeamSide, presetId: string) => void;
  saveCustomFormation: (side: TeamSide, name: string) => void;
  deleteCustomFormation: (id: string) => void;
  resetFormations: () => void;

  setTeamClub: (
    side: TeamSide,
    club: {
      slug: string;
      name: string;
      shortName: string;
      logo: string;
      kitColor?: string;
      numberColor?: string;
      gkColor?: string;
    },
    squad?: TacticalSquadPlayer[]
  ) => void;
  updateTeamColors: (
    side: TeamSide,
    colors: Partial<Pick<TeamConfig, "kitColor" | "numberColor" | "gkColor">>
  ) => void;
  addCustomPlayer: (
    side: TeamSide,
    player: { name: string; number: number; position: PositionGroup }
  ) => void;
  swapPitchAndBenchPlayer: (side: TeamSide, tokenId: string, benchPlayerId: string) => void;

  selectScene: (index: number) => void;
  addScene: () => void;
  duplicateScene: (index?: number) => void;
  deleteScene: (index: number) => void;
  renameScene: (index: number, name: string) => void;
  setSceneNote: (note: string) => void;
  setIsPlaying: (playing: boolean) => void;
  setLoop: (loop: boolean) => void;
  setPlaybackSpeed: (speed: 0.5 | 1 | 1.5 | 2) => void;
  loadFourSceneDemo: () => void;

  saveCurrentProject: () => void;
  loadProject: (projectId: string) => void;
  createNewProject: () => void;
  deleteProject: (projectId: string) => void;
}

const initialTeams = createDefaultTeams();
const initialScene = createInitialScene(initialTeams.homeTeam, initialTeams.awayTeam);
const nowIso = () => new Date().toISOString();

export const useTacticalStore = create<TacticalState>()(
  persist(
    (set, get) => ({
      projectId: "proj-default",
      projectName: "Match Tactical Plan",
      savedAt: nowIso(),
      savedProjects: [],

      pitchView: "full",
      orientation: "horizontal",
      surface: "emerald",
      zoneGrid: "off",
      sidebarOpen: false,

      homeTeam: initialTeams.homeTeam,
      awayTeam: initialTeams.awayTeam,
      customFormations: [],

      tokenSize: 1.0,
      showNames: true,
      showNumbers: true,
      showPositions: true,

      activeTool: "select",
      strokeColor: "#facc15",
      strokeWidth: 3,
      strokeOpacity: 0.95,
      fillOpacity: 0.22,
      textSize: 14,
      selectedDrawingId: null,

      scenes: [initialScene],
      activeSceneIndex: 0,
      isPlaying: false,
      loop: true,
      playbackSpeed: 1,

      past: [],
      future: [],

      setProjectName: (projectName) => set({ projectName, savedAt: nowIso() }),
      setPitchView: (pitchView) => set({ pitchView }),
      setOrientation: (orientation) => set({ orientation }),
      setSurface: (surface) => set({ surface }),
      setZoneGrid: (zoneGrid) => set({ zoneGrid }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

      setTokenSize: (tokenSize) => set({ tokenSize }),
      setShowNames: (showNames) => set({ showNames }),
      setShowNumbers: (showNumbers) => set({ showNumbers }),
      setShowPositions: (showPositions) => set({ showPositions }),

      setActiveTool: (activeTool) => set({ activeTool, selectedDrawingId: null }),
      setStrokeColor: (strokeColor) => set({ strokeColor }),
      setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
      setStrokeOpacity: (strokeOpacity) => set({ strokeOpacity }),
      setFillOpacity: (fillOpacity) => set({ fillOpacity }),
      setTextSize: (textSize) => set({ textSize }),
      setSelectedDrawingId: (selectedDrawingId) => set({ selectedDrawingId }),

      pushHistory: () => {
        const s = get();
        const active = s.scenes[s.activeSceneIndex];
        if (!active) return;
        const entry: SceneHistoryEntry = {
          sceneIndex: s.activeSceneIndex,
          scene: cloneScene(active),
        };
        set({
          past: [...s.past.slice(-39), entry],
          future: [],
        });
      },

      undo: () => {
        const s = get();
        if (s.past.length === 0) return;
        const previous = s.past[s.past.length - 1];
        const current = s.scenes[previous.sceneIndex];
        if (!current) return;

        const nextScenes = s.scenes.map((sc, idx) =>
          idx === previous.sceneIndex ? cloneScene(previous.scene) : sc
        );

        set({
          scenes: nextScenes,
          activeSceneIndex: previous.sceneIndex,
          past: s.past.slice(0, -1),
          future: [
            { sceneIndex: previous.sceneIndex, scene: cloneScene(current) },
            ...s.future.slice(0, 39),
          ],
          selectedDrawingId: null,
          savedAt: nowIso(),
        });
      },

      redo: () => {
        const s = get();
        if (s.future.length === 0) return;
        const nextEntry = s.future[0];
        const current = s.scenes[nextEntry.sceneIndex];
        if (!current) return;

        const nextScenes = s.scenes.map((sc, idx) =>
          idx === nextEntry.sceneIndex ? cloneScene(nextEntry.scene) : sc
        );

        set({
          scenes: nextScenes,
          activeSceneIndex: nextEntry.sceneIndex,
          past: [
            ...s.past.slice(-39),
            { sceneIndex: nextEntry.sceneIndex, scene: cloneScene(current) },
          ],
          future: s.future.slice(1),
          selectedDrawingId: null,
          savedAt: nowIso(),
        });
      },

      movePlayer: (side, tokenId, x, y) => {
        const clampedX = Number(Math.max(1.5, Math.min(98.5, x)).toFixed(2));
        const clampedY = Number(Math.max(1.5, Math.min(98.5, y)).toFixed(2));

        set((s) => {
          const idx = s.activeSceneIndex;
          const scenes = s.scenes.map((sc, i) => {
            if (i !== idx) return sc;
            if (side === "home") {
              return {
                ...sc,
                homePlayers: sc.homePlayers.map((p) =>
                  p.id === tokenId ? { ...p, x: clampedX, y: clampedY } : p
                ),
              };
            }
            return {
              ...sc,
              awayPlayers: sc.awayPlayers.map((p) =>
                p.id === tokenId ? { ...p, x: clampedX, y: clampedY } : p
              ),
            };
          });
          return { scenes, savedAt: nowIso() };
        });
      },

      moveBall: (x, y, visible = true) => {
        const clampedX = Number(Math.max(1, Math.min(99, x)).toFixed(2));
        const clampedY = Number(Math.max(1, Math.min(99, y)).toFixed(2));

        set((s) => {
          const idx = s.activeSceneIndex;
          const scenes = s.scenes.map((sc, i) =>
            i === idx ? { ...sc, ball: { x: clampedX, y: clampedY, visible } } : sc
          );
          return { scenes, savedAt: nowIso() };
        });
      },

      addDrawing: (drawing) => {
        get().pushHistory();
        set((s) => {
          const idx = s.activeSceneIndex;
          const scenes = s.scenes.map((sc, i) =>
            i === idx ? { ...sc, drawings: [...sc.drawings, drawing] } : sc
          );
          return { scenes, savedAt: nowIso() };
        });
      },

      deleteDrawing: (drawingId) => {
        get().pushHistory();
        set((s) => {
          const idx = s.activeSceneIndex;
          const scenes = s.scenes.map((sc, i) =>
            i === idx
              ? { ...sc, drawings: sc.drawings.filter((d) => d.id !== drawingId) }
              : sc
          );
          return {
            scenes,
            selectedDrawingId:
              s.selectedDrawingId === drawingId ? null : s.selectedDrawingId,
            savedAt: nowIso(),
          };
        });
      },

      clearDrawings: () => {
        const s = get();
        const active = s.scenes[s.activeSceneIndex];
        if (!active || active.drawings.length === 0) return;
        get().pushHistory();
        set((state) => ({
          scenes: state.scenes.map((sc, i) =>
            i === state.activeSceneIndex ? { ...sc, drawings: [] } : sc
          ),
          selectedDrawingId: null,
          savedAt: nowIso(),
        }));
      },

      applyFormation: (side, formationKey) => {
        const s = get();
        const custom = s.customFormations.find((c) => c.id === formationKey || c.name === formationKey);
        const base = custom?.slots ?? BASE_FORMATIONS[formationKey];
        if (!base) return;

        get().pushHistory();
        const effectiveSlots = side === "home" ? base : mirrorSlotsForAway(base);

        set((state) => {
          const idx = state.activeSceneIndex;
          const scenes = state.scenes.map((sc, i) => {
            if (i !== idx) return sc;
            const list = side === "home" ? sc.homePlayers : sc.awayPlayers;
            const updated = list.map((tok, slotIdx) => {
              const slot = effectiveSlots[slotIdx];
              if (!slot) return tok;
              return {
                ...tok,
                x: slot.x,
                y: slot.y,
                role: slot.role,
                isGk: slot.position === "GK" || slotIdx === 0,
              };
            });
            return side === "home"
              ? { ...sc, homePlayers: updated }
              : { ...sc, awayPlayers: updated };
          });

          return {
            scenes,
            homeTeam:
              side === "home"
                ? { ...state.homeTeam, formation: custom ? custom.name : formationKey }
                : state.homeTeam,
            awayTeam:
              side === "away"
                ? { ...state.awayTeam, formation: custom ? custom.name : formationKey }
                : state.awayTeam,
            savedAt: nowIso(),
          };
        });
      },

      applyPhasePreset: (side, presetId) => {
        const preset = PHASE_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        get().pushHistory();
        const effectiveSlots = side === "home" ? preset.slots : mirrorSlotsForAway(preset.slots);

        set((state) => {
          const idx = state.activeSceneIndex;
          const scenes = state.scenes.map((sc, i) => {
            if (i !== idx) return sc;
            const list = side === "home" ? sc.homePlayers : sc.awayPlayers;
            const updated = list.map((tok, slotIdx) => {
              const slot = effectiveSlots[slotIdx];
              if (!slot) return tok;
              return {
                ...tok,
                x: slot.x,
                y: slot.y,
                role: slot.role,
              };
            });
            return side === "home"
              ? { ...sc, homePlayers: updated }
              : { ...sc, awayPlayers: updated };
          });
          return { scenes, savedAt: nowIso() };
        });
      },

      saveCustomFormation: (side, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const s = get();
        const active = s.scenes[s.activeSceneIndex];
        if (!active) return;

        const players = side === "home" ? active.homePlayers : active.awayPlayers;
        const slots: FormationSlot[] = players.map((p) => ({
          role: p.role,
          position: p.position,
          x: side === "home" ? p.x : Number((100 - p.x).toFixed(2)),
          y: side === "home" ? p.y : Number((100 - p.y).toFixed(2)),
        }));

        const item: CustomFormation = {
          id: makeId("cf"),
          name: trimmed,
          slots,
        };

        set((state) => ({
          customFormations: [item, ...state.customFormations.slice(0, 11)],
          savedAt: nowIso(),
        }));
      },

      deleteCustomFormation: (id) =>
        set((state) => ({
          customFormations: state.customFormations.filter((c) => c.id !== id),
          savedAt: nowIso(),
        })),

      resetFormations: () => {
        get().pushHistory();
        const s = get();
        const homeSlots = BASE_FORMATIONS[s.homeTeam.formation] ?? BASE_FORMATIONS["4-3-3"];
        const awaySlots = BASE_FORMATIONS[s.awayTeam.formation] ?? BASE_FORMATIONS["4-2-3-1"];
        const effAway = mirrorSlotsForAway(awaySlots);

        set((state) => {
          const idx = state.activeSceneIndex;
          const scenes = state.scenes.map((sc, i) => {
            if (i !== idx) return sc;
            return {
              ...sc,
              homePlayers: sc.homePlayers.map((tok, k) => ({
                ...tok,
                x: homeSlots[k]?.x ?? tok.x,
                y: homeSlots[k]?.y ?? tok.y,
                role: homeSlots[k]?.role ?? tok.role,
              })),
              awayPlayers: sc.awayPlayers.map((tok, k) => ({
                ...tok,
                x: effAway[k]?.x ?? tok.x,
                y: effAway[k]?.y ?? tok.y,
                role: effAway[k]?.role ?? tok.role,
              })),
              ball: { x: 50, y: 50, visible: true },
            };
          });
          return { scenes, savedAt: nowIso() };
        });
      },

      setTeamClub: (side, club, incomingSquad) => {
        const preset = FALLBACK_LALIGA_CLUBS.find((c) => c.slug === club.slug);
        const kitColor = club.kitColor || preset?.kitColor || (side === "home" ? "#a50044" : "#f8fafc");
        const numberColor = club.numberColor || preset?.numberColor || (side === "home" ? "#ffffff" : "#1e293b");
        const gkColor = club.gkColor || preset?.gkColor || "#22c55e";
        const fallbackPool = buildFallbackSquad(club.slug, club.shortName);
        let squad: TacticalSquadPlayer[];
        if (incomingSquad && incomingSquad.length > 0) {
          if (incomingSquad.length >= 11) {
            squad = incomingSquad;
          } else {
            const usedNums = new Set(incomingSquad.map((p) => p.number));
            const extras = fallbackPool
              .filter((fp) => !usedNums.has(fp.number))
              .slice(0, 11 - incomingSquad.length);
            squad = [...incomingSquad, ...extras];
          }
        } else {
          squad = fallbackPool;
        }

        set((state) => {
          const currentTeam = side === "home" ? state.homeTeam : state.awayTeam;
          const slots =
            BASE_FORMATIONS[currentTeam.formation] ??
            BASE_FORMATIONS[side === "home" ? "4-3-3" : "4-2-3-1"];
          const nextTeam: TeamConfig = {
            ...currentTeam,
            clubSlug: club.slug,
            clubName: club.name,
            shortName: club.shortName,
            logo: club.logo,
            kitColor,
            numberColor,
            gkColor,
            squad,
          };

          const assigned = assignSquadToSlots(squad, slots, side);

          const scenes = state.scenes.map((sc) => {
            const existing = side === "home" ? sc.homePlayers : sc.awayPlayers;
            const mapped = assigned.map((newTok, idx) => ({
              ...newTok,
              x: existing[idx]?.x ?? newTok.x,
              y: existing[idx]?.y ?? newTok.y,
              role: existing[idx]?.role ?? newTok.role,
            }));
            return side === "home"
              ? { ...sc, homePlayers: mapped }
              : { ...sc, awayPlayers: mapped };
          });

          return {
            homeTeam: side === "home" ? nextTeam : state.homeTeam,
            awayTeam: side === "away" ? nextTeam : state.awayTeam,
            scenes,
            savedAt: nowIso(),
          };
        });
      },

      updateTeamColors: (side, colors) =>
        set((state) => ({
          homeTeam: side === "home" ? { ...state.homeTeam, ...colors } : state.homeTeam,
          awayTeam: side === "away" ? { ...state.awayTeam, ...colors } : state.awayTeam,
          savedAt: nowIso(),
        })),

      addCustomPlayer: (side, player) =>
        set((state) => {
          const newPlayer: TacticalSquadPlayer = {
            id: makeId(`${side}-custom`),
            name: player.name.trim(),
            number: player.number,
            position: player.position,
            role: player.position,
          };
          const team = side === "home" ? state.homeTeam : state.awayTeam;
          const updatedTeam: TeamConfig = {
            ...team,
            squad: [...team.squad, newPlayer],
          };
          return {
            homeTeam: side === "home" ? updatedTeam : state.homeTeam,
            awayTeam: side === "away" ? updatedTeam : state.awayTeam,
            savedAt: nowIso(),
          };
        }),

      swapPitchAndBenchPlayer: (side, tokenId, benchPlayerId) => {
        get().pushHistory();
        set((state) => {
          const team = side === "home" ? state.homeTeam : state.awayTeam;
          const benchPlayer = team.squad.find((p) => p.id === benchPlayerId);
          if (!benchPlayer) return state;

          const scenes = state.scenes.map((sc) => {
            const list = side === "home" ? sc.homePlayers : sc.awayPlayers;
            const updated = list.map((tok) =>
              tok.id === tokenId
                ? {
                    ...tok,
                    playerId: benchPlayer.id,
                    name: benchPlayer.name,
                    number: benchPlayer.number,
                    position: benchPlayer.position,
                  }
                : tok
            );
            return side === "home"
              ? { ...sc, homePlayers: updated }
              : { ...sc, awayPlayers: updated };
          });

          return { scenes, savedAt: nowIso() };
        });
      },

      selectScene: (index) =>
        set((s) => ({
          activeSceneIndex: Math.max(0, Math.min(s.scenes.length - 1, index)),
          selectedDrawingId: null,
          isPlaying: false,
        })),

      addScene: () =>
        set((s) => {
          const base = s.scenes[s.activeSceneIndex] ?? s.scenes[s.scenes.length - 1];
          const cloned = cloneScene(base);
          cloned.id = makeId("scene");
          cloned.name = `Scene ${s.scenes.length + 1}`;
          cloned.note = "";
          cloned.drawings = [];
          const nextScenes = [...s.scenes, cloned];
          return {
            scenes: nextScenes,
            activeSceneIndex: nextScenes.length - 1,
            selectedDrawingId: null,
            isPlaying: false,
            savedAt: nowIso(),
          };
        }),

      duplicateScene: (index) =>
        set((s) => {
          const targetIdx = index ?? s.activeSceneIndex;
          const base = s.scenes[targetIdx];
          if (!base) return s;
          const cloned = cloneScene(base);
          cloned.id = makeId("scene");
          cloned.name = `${base.name} (Copy)`;
          const nextScenes = [
            ...s.scenes.slice(0, targetIdx + 1),
            cloned,
            ...s.scenes.slice(targetIdx + 1),
          ];
          return {
            scenes: nextScenes,
            activeSceneIndex: targetIdx + 1,
            selectedDrawingId: null,
            isPlaying: false,
            savedAt: nowIso(),
          };
        }),

      deleteScene: (index) =>
        set((s) => {
          if (s.scenes.length <= 1) return s;
          const nextScenes = s.scenes.filter((_, i) => i !== index);
          const nextIndex = Math.min(s.activeSceneIndex, nextScenes.length - 1);
          return {
            scenes: nextScenes,
            activeSceneIndex: nextIndex,
            selectedDrawingId: null,
            isPlaying: false,
            savedAt: nowIso(),
          };
        }),

      renameScene: (index, name) =>
        set((s) => ({
          scenes: s.scenes.map((sc, i) =>
            i === index ? { ...sc, name: name.trim() || `Scene ${i + 1}` } : sc
          ),
          savedAt: nowIso(),
        })),

      setSceneNote: (note) =>
        set((s) => ({
          scenes: s.scenes.map((sc, i) =>
            i === s.activeSceneIndex ? { ...sc, note } : sc
          ),
          savedAt: nowIso(),
        })),

      setIsPlaying: (isPlaying) => set({ isPlaying }),
      setLoop: (loop) => set({ loop }),
      setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),

      loadFourSceneDemo: () => {
        const demo = buildElClasicoFourSceneDemo();
        set({
          projectName: "El Clásico: 3-2-5 Half-Space Cutback",
          homeTeam: demo.homeTeam,
          awayTeam: demo.awayTeam,
          scenes: demo.scenes,
          activeSceneIndex: 0,
          pitchView: "full",
          orientation: "horizontal",
          zoneGrid: "channels5",
          selectedDrawingId: null,
          isPlaying: false,
          past: [],
          future: [],
          savedAt: nowIso(),
        });
      },

      saveCurrentProject: () => {
        const s = get();
        const snapshot: TacticalProjectSnapshot = {
          id: s.projectId,
          name: s.projectName.trim() || "Untitled Tactical Plan",
          updatedAt: nowIso(),
          pitchView: s.pitchView,
          orientation: s.orientation,
          surface: s.surface,
          zoneGrid: s.zoneGrid,
          homeTeam: s.homeTeam,
          awayTeam: s.awayTeam,
          scenes: s.scenes.map(cloneScene),
        };
        const others = s.savedProjects.filter((p) => p.id !== snapshot.id);
        set({
          savedProjects: [snapshot, ...others].slice(0, 25),
          savedAt: snapshot.updatedAt,
        });
      },

      loadProject: (projectId) => {
        const s = get();
        const found = s.savedProjects.find((p) => p.id === projectId);
        if (!found) return;
        set({
          projectId: found.id,
          projectName: found.name,
          savedAt: found.updatedAt,
          pitchView: found.pitchView,
          orientation: found.orientation,
          surface: found.surface,
          zoneGrid: found.zoneGrid,
          homeTeam: found.homeTeam,
          awayTeam: found.awayTeam,
          scenes: found.scenes.map(cloneScene),
          activeSceneIndex: 0,
          selectedDrawingId: null,
          isPlaying: false,
          past: [],
          future: [],
        });
      },

      createNewProject: () => {
        const teams = createDefaultTeams();
        const scene = createInitialScene(teams.homeTeam, teams.awayTeam);
        set({
          projectId: makeId("proj"),
          projectName: "New La Liga Tactical Plan",
          savedAt: nowIso(),
          pitchView: "full",
          orientation: "horizontal",
          zoneGrid: "off",
          homeTeam: teams.homeTeam,
          awayTeam: teams.awayTeam,
          scenes: [scene],
          activeSceneIndex: 0,
          selectedDrawingId: null,
          isPlaying: false,
          past: [],
          future: [],
        });
      },

      deleteProject: (projectId) =>
        set((s) => ({
          savedProjects: s.savedProjects.filter((p) => p.id !== projectId),
        })),
    }),
    {
      name: "laligastats-tactical-studio-v1",
      partialize: (state) => ({
        projectId: state.projectId,
        projectName: state.projectName,
        savedAt: state.savedAt,
        savedProjects: state.savedProjects,
        pitchView: state.pitchView,
        orientation: state.orientation,
        surface: state.surface,
        zoneGrid: state.zoneGrid,
        homeTeam: state.homeTeam,
        awayTeam: state.awayTeam,
        customFormations: state.customFormations,
        tokenSize: state.tokenSize,
        showNames: state.showNames,
        showNumbers: state.showNumbers,
        showPositions: state.showPositions,
        strokeColor: state.strokeColor,
        strokeWidth: state.strokeWidth,
        strokeOpacity: state.strokeOpacity,
        fillOpacity: state.fillOpacity,
        textSize: state.textSize,
        scenes: state.scenes,
        activeSceneIndex: state.activeSceneIndex,
        loop: state.loop,
        playbackSpeed: state.playbackSpeed,
      }),
    }
  )
);
