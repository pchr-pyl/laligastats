export type PitchView = "full" | "left" | "right";
export type PitchOrientation = "horizontal" | "vertical";
export type PitchSurfaceId = "emerald" | "dark" | "blue" | "broadcast" | "light";
export type ZoneGridId = "off" | "channels5" | "pep20" | "zone14" | "zones18" | "thirds";
export type PositionGroup = "GK" | "DF" | "MF" | "FW";

export type DrawingToolId =
  | "select"
  | "line"
  | "arrow"
  | "dashed-arrow"
  | "curved-arrow"
  | "freehand"
  | "circle"
  | "rect"
  | "zone"
  | "ellipse"
  | "text"
  | "ball"
  | "eraser";

export interface TacticalToolDef {
  id: DrawingToolId;
  shortcut: string;
  labelEn: string;
  labelTh: string;
}

export const TACTICAL_TOOLS: TacticalToolDef[] = [
  { id: "select", shortcut: "V", labelEn: "Select / Move", labelTh: "เลือก / ย้าย" },
  { id: "line", shortcut: "L", labelEn: "Line", labelTh: "เส้นตรง" },
  { id: "arrow", shortcut: "A", labelEn: "Straight Arrow", labelTh: "ลูกศรตรง" },
  { id: "dashed-arrow", shortcut: "D", labelEn: "Dashed Run Arrow", labelTh: "ลูกศรเส้นประ (วิ่งทำทาง)" },
  { id: "curved-arrow", shortcut: "C", labelEn: "Curved Pass Arrow", labelTh: "ลูกศรโค้ง" },
  { id: "freehand", shortcut: "P", labelEn: "Freehand Pen", labelTh: "วาดอิสระ" },
  { id: "circle", shortcut: "O", labelEn: "Circle", labelTh: "วงกลม" },
  { id: "rect", shortcut: "R", labelEn: "Rectangle", labelTh: "สี่เหลี่ยม" },
  { id: "zone", shortcut: "H", labelEn: "Zone Highlight", labelTh: "ไฮไลต์โซน" },
  { id: "ellipse", shortcut: "E", labelEn: "Ellipse", labelTh: "วงรี" },
  { id: "text", shortcut: "T", labelEn: "Text Label", labelTh: "ข้อความ" },
  { id: "ball", shortcut: "B", labelEn: "Football Marker", labelTh: "วางลูกบอล" },
  { id: "eraser", shortcut: "X", labelEn: "Eraser", labelTh: "ยางลบ" },
];

export const TACTICAL_COLORS: Array<{ hex: string; labelEn: string; labelTh: string }> = [
  { hex: "#facc15", labelEn: "Amber", labelTh: "เหลืองอำพัน" },
  { hex: "#ff4b44", labelEn: "La Liga Red", labelTh: "แดงลาลีกา" },
  { hex: "#38bdf8", labelEn: "Sky Cyan", labelTh: "ฟ้าไซอัน" },
  { hex: "#22c55e", labelEn: "Emerald", labelTh: "เขียวมรกต" },
  { hex: "#ffffff", labelEn: "White", labelTh: "ขาว" },
];

export interface PitchSurfaceConfig {
  id: PitchSurfaceId;
  labelEn: string;
  labelTh: string;
  apron: string;
  turfA: string;
  turfB: string;
  lineColor: string;
  lineOpacity: number;
  zoneLine: string;
  zoneText: string;
  swatch: string;
}

export const PITCH_SURFACES: PitchSurfaceConfig[] = [
  {
    id: "emerald",
    labelEn: "Emerald Turf",
    labelTh: "สนามหญ้ามรกต",
    apron: "#11432c",
    turfA: "#16653d",
    turfB: "#197245",
    lineColor: "#ffffff",
    lineOpacity: 0.85,
    zoneLine: "#ffffff",
    zoneText: "rgba(255,255,255,0.72)",
    swatch: "linear-gradient(135deg, #16653d 50%, #197245 50%)",
  },
  {
    id: "dark",
    labelEn: "Dark Analytics",
    labelTh: "โหมดวิเคราะห์มืด",
    apron: "#0b1117",
    turfA: "#111922",
    turfB: "#151f2b",
    lineColor: "#94a3b8",
    lineOpacity: 0.58,
    zoneLine: "#38bdf8",
    zoneText: "rgba(148,163,184,0.85)",
    swatch: "linear-gradient(135deg, #111922 50%, #1c2836 50%)",
  },
  {
    id: "blue",
    labelEn: "Tactical Blue",
    labelTh: "บลูแท็กติก",
    apron: "#0c2240",
    turfA: "#102e54",
    turfB: "#133661",
    lineColor: "#bae6fd",
    lineOpacity: 0.72,
    zoneLine: "#7dd3fc",
    zoneText: "rgba(186,230,253,0.82)",
    swatch: "linear-gradient(135deg, #102e54 50%, #133661 50%)",
  },
  {
    id: "broadcast",
    labelEn: "Broadcast TV",
    labelTh: "สนามถ่ายทอดสด",
    apron: "#1e5128",
    turfA: "#2b7a3d",
    turfB: "#338c47",
    lineColor: "#f8fafc",
    lineOpacity: 0.92,
    zoneLine: "#fef08a",
    zoneText: "rgba(255,255,255,0.8)",
    swatch: "linear-gradient(135deg, #2b7a3d 50%, #338c47 50%)",
  },
  {
    id: "light",
    labelEn: "Light Tactical",
    labelTh: "กระดานขาวสะอาด",
    apron: "#e2e8f0",
    turfA: "#f1f5f9",
    turfB: "#e8eef5",
    lineColor: "#334155",
    lineOpacity: 0.72,
    zoneLine: "#0f766e",
    zoneText: "rgba(30,41,59,0.75)",
    swatch: "linear-gradient(135deg, #f1f5f9 50%, #cbd5e1 50%)",
  },
];

export const ZONE_GRID_OPTIONS: Array<{ id: ZoneGridId; labelEn: string; labelTh: string }> = [
  { id: "off", labelEn: "Off", labelTh: "ปิดตารางโซน" },
  { id: "channels5", labelEn: "5 Channels / Half-Spaces", labelTh: "5 แชนแนล / ฮาล์ฟสเปซ" },
  { id: "pep20", labelEn: "Pep 20-Zone (JdP)", labelTh: "20 โซน เป๊ป (JdP)" },
  { id: "zone14", labelEn: "Zone 14 & Traps", labelTh: "โซน 14 และกับดักเพรส" },
  { id: "zones18", labelEn: "18-Zone + Zone 14", labelTh: "18 โซน + โซน 14" },
  { id: "thirds", labelEn: "Pitch Thirds", labelTh: "แบ่ง 3 แดนสนาม" },
];

export interface FormationSlot {
  role: string;
  position: PositionGroup;
  x: number; // 0..100 (Home attacks left -> right)
  y: number; // 0..100 (top -> bottom)
}

export const BASE_FORMATIONS: Record<string, FormationSlot[]> = {
  "4-3-3": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LB", position: "DF", x: 24, y: 15 },
    { role: "LCB", position: "DF", x: 20, y: 38 },
    { role: "RCB", position: "DF", x: 20, y: 62 },
    { role: "RB", position: "DF", x: 24, y: 85 },
    { role: "CDM", position: "MF", x: 35, y: 50 },
    { role: "LCM", position: "MF", x: 42, y: 30 },
    { role: "RCM", position: "MF", x: 42, y: 70 },
    { role: "LW", position: "FW", x: 56, y: 16 },
    { role: "ST", position: "FW", x: 60, y: 50 },
    { role: "RW", position: "FW", x: 56, y: 84 },
  ],
  "4-2-3-1": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LB", position: "DF", x: 23, y: 15 },
    { role: "LCB", position: "DF", x: 19, y: 38 },
    { role: "RCB", position: "DF", x: 19, y: 62 },
    { role: "RB", position: "DF", x: 23, y: 85 },
    { role: "LDM", position: "MF", x: 34, y: 38 },
    { role: "RDM", position: "MF", x: 34, y: 62 },
    { role: "LW", position: "FW", x: 48, y: 18 },
    { role: "CAM", position: "MF", x: 47, y: 50 },
    { role: "RW", position: "FW", x: 48, y: 82 },
    { role: "ST", position: "FW", x: 60, y: 50 },
  ],
  "4-4-2": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LB", position: "DF", x: 23, y: 15 },
    { role: "LCB", position: "DF", x: 19, y: 38 },
    { role: "RCB", position: "DF", x: 19, y: 62 },
    { role: "RB", position: "DF", x: 23, y: 85 },
    { role: "LM", position: "MF", x: 40, y: 16 },
    { role: "LCM", position: "MF", x: 38, y: 39 },
    { role: "RCM", position: "MF", x: 38, y: 61 },
    { role: "RM", position: "MF", x: 40, y: 84 },
    { role: "LST", position: "FW", x: 57, y: 38 },
    { role: "RST", position: "FW", x: 57, y: 62 },
  ],
  "3-4-3": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LCB", position: "DF", x: 20, y: 26 },
    { role: "CB", position: "DF", x: 18, y: 50 },
    { role: "RCB", position: "DF", x: 20, y: 74 },
    { role: "LWB", position: "MF", x: 38, y: 12 },
    { role: "LCM", position: "MF", x: 36, y: 38 },
    { role: "RCM", position: "MF", x: 36, y: 62 },
    { role: "RWB", position: "MF", x: 38, y: 88 },
    { role: "LW", position: "FW", x: 55, y: 22 },
    { role: "ST", position: "FW", x: 60, y: 50 },
    { role: "RW", position: "FW", x: 55, y: 78 },
  ],
  "3-5-2": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LCB", position: "DF", x: 20, y: 26 },
    { role: "CB", position: "DF", x: 18, y: 50 },
    { role: "RCB", position: "DF", x: 20, y: 74 },
    { role: "LWB", position: "MF", x: 38, y: 12 },
    { role: "CDM", position: "MF", x: 33, y: 50 },
    { role: "LCM", position: "MF", x: 43, y: 32 },
    { role: "RCM", position: "MF", x: 43, y: 68 },
    { role: "RWB", position: "MF", x: 38, y: 88 },
    { role: "LST", position: "FW", x: 58, y: 38 },
    { role: "RST", position: "FW", x: 58, y: 62 },
  ],
  "4-1-4-1": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LB", position: "DF", x: 22, y: 15 },
    { role: "LCB", position: "DF", x: 19, y: 38 },
    { role: "RCB", position: "DF", x: 19, y: 62 },
    { role: "RB", position: "DF", x: 22, y: 85 },
    { role: "CDM", position: "MF", x: 32, y: 50 },
    { role: "LM", position: "MF", x: 44, y: 15 },
    { role: "LCM", position: "MF", x: 43, y: 38 },
    { role: "RCM", position: "MF", x: 43, y: 62 },
    { role: "RM", position: "MF", x: 44, y: 85 },
    { role: "ST", position: "FW", x: 60, y: 50 },
  ],
  "4-4-2 Diamond": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LB", position: "DF", x: 24, y: 14 },
    { role: "LCB", position: "DF", x: 19, y: 38 },
    { role: "RCB", position: "DF", x: 19, y: 62 },
    { role: "RB", position: "DF", x: 24, y: 86 },
    { role: "CDM", position: "MF", x: 31, y: 50 },
    { role: "LCM", position: "MF", x: 40, y: 30 },
    { role: "RCM", position: "MF", x: 40, y: 70 },
    { role: "CAM", position: "MF", x: 49, y: 50 },
    { role: "LST", position: "FW", x: 59, y: 36 },
    { role: "RST", position: "FW", x: 59, y: 64 },
  ],
  "3-4-2-1": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LCB", position: "DF", x: 20, y: 26 },
    { role: "CB", position: "DF", x: 18, y: 50 },
    { role: "RCB", position: "DF", x: 20, y: 74 },
    { role: "LWB", position: "MF", x: 38, y: 12 },
    { role: "LCM", position: "MF", x: 35, y: 39 },
    { role: "RCM", position: "MF", x: 35, y: 61 },
    { role: "RWB", position: "MF", x: 38, y: 88 },
    { role: "LAM", position: "FW", x: 50, y: 33 },
    { role: "RAM", position: "FW", x: 50, y: 67 },
    { role: "ST", position: "FW", x: 61, y: 50 },
  ],
  "5-3-2": [
    { role: "GK", position: "GK", x: 7, y: 50 },
    { role: "LWB", position: "DF", x: 24, y: 12 },
    { role: "LCB", position: "DF", x: 18, y: 32 },
    { role: "CB", position: "DF", x: 16, y: 50 },
    { role: "RCB", position: "DF", x: 18, y: 68 },
    { role: "RWB", position: "DF", x: 24, y: 88 },
    { role: "LCM", position: "MF", x: 36, y: 30 },
    { role: "CM", position: "MF", x: 34, y: 50 },
    { role: "RCM", position: "MF", x: 36, y: 70 },
    { role: "LST", position: "FW", x: 54, y: 38 },
    { role: "RST", position: "FW", x: 54, y: 62 },
  ],
};

export interface PhasePreset {
  id: string;
  labelEn: string;
  labelTh: string;
  tag: string;
  tagTh: string;
  slots: FormationSlot[];
}

export const PHASE_PRESETS: PhasePreset[] = [
  {
    id: "3-2-5-buildup",
    labelEn: "3-2-5 Build-up",
    labelTh: "3-2-5 เซตเกมจากแดนหลัง",
    tag: "In Possession",
    tagTh: "ครองบอล",
    slots: [
      { role: "GK", position: "GK", x: 9, y: 50 },
      { role: "LCB", position: "DF", x: 26, y: 24 },
      { role: "CB", position: "DF", x: 23, y: 50 },
      { role: "RCB", position: "DF", x: 26, y: 76 },
      { role: "LDM", position: "MF", x: 43, y: 38 },
      { role: "RDM", position: "MF", x: 43, y: 62 },
      { role: "LW", position: "FW", x: 66, y: 10 },
      { role: "LHS", position: "MF", x: 62, y: 31 },
      { role: "ST", position: "FW", x: 70, y: 50 },
      { role: "RHS", position: "MF", x: 62, y: 69 },
      { role: "RW", position: "FW", x: 66, y: 90 },
    ],
  },
  {
    id: "2-3-5-rest-defense",
    labelEn: "2-3-5 Rest-Defense",
    labelTh: "2-3-5 เรสต์ดีเฟนส์คุมพื้นที่",
    tag: "Final Third",
    tagTh: "แดนสุดท้าย",
    slots: [
      { role: "GK", position: "GK", x: 20, y: 50 },
      { role: "LCB", position: "DF", x: 44, y: 36 },
      { role: "RCB", position: "DF", x: 44, y: 64 },
      { role: "ILB", position: "DF", x: 58, y: 26 },
      { role: "CDM", position: "MF", x: 56, y: 50 },
      { role: "IRB", position: "DF", x: 58, y: 74 },
      { role: "LW", position: "FW", x: 78, y: 10 },
      { role: "LHS", position: "MF", x: 75, y: 30 },
      { role: "ST", position: "FW", x: 83, y: 50 },
      { role: "RHS", position: "MF", x: 75, y: 70 },
      { role: "RW", position: "FW", x: 78, y: 90 },
    ],
  },
  {
    id: "4-4-2-high-press",
    labelEn: "4-4-2 High Press",
    labelTh: "4-4-2 เพรสซิ่งแดนบน",
    tag: "Out of Possession",
    tagTh: "เกมรับเพรส",
    slots: [
      { role: "GK", position: "GK", x: 22, y: 50 },
      { role: "LB", position: "DF", x: 48, y: 18 },
      { role: "LCB", position: "DF", x: 46, y: 40 },
      { role: "RCB", position: "DF", x: 46, y: 60 },
      { role: "RB", position: "DF", x: 48, y: 82 },
      { role: "LM", position: "MF", x: 65, y: 22 },
      { role: "LCM", position: "MF", x: 62, y: 42 },
      { role: "RCM", position: "MF", x: 62, y: 58 },
      { role: "RM", position: "MF", x: 65, y: 78 },
      { role: "LST", position: "FW", x: 79, y: 38 },
      { role: "RST", position: "FW", x: 79, y: 62 },
    ],
  },
  {
    id: "5-4-1-low-block",
    labelEn: "5-4-1 Low Block",
    labelTh: "5-4-1 ตั้งรับต่ำปิดช่อง",
    tag: "Low Block",
    tagTh: "ตั้งรับต่ำ",
    slots: [
      { role: "GK", position: "GK", x: 6, y: 50 },
      { role: "LWB", position: "DF", x: 17, y: 16 },
      { role: "LCB", position: "DF", x: 15, y: 34 },
      { role: "CB", position: "DF", x: 14, y: 50 },
      { role: "RCB", position: "DF", x: 15, y: 66 },
      { role: "RWB", position: "DF", x: 17, y: 84 },
      { role: "LM", position: "MF", x: 28, y: 20 },
      { role: "LCM", position: "MF", x: 27, y: 41 },
      { role: "RCM", position: "MF", x: 27, y: 59 },
      { role: "RM", position: "MF", x: 28, y: 80 },
      { role: "ST", position: "FW", x: 42, y: 50 },
    ],
  },
];

export interface FallbackClubPreset {
  slug: string;
  name: string;
  nameTh: string;
  shortName: string;
  kitColor: string;
  numberColor: string;
  gkColor: string;
  logo: string;
  inCurrentSeason?: boolean;
}

export const FALLBACK_LALIGA_CLUBS: FallbackClubPreset[] = [
  // Current 2026-27 La Liga (20)
  { slug: "barcelona", name: "Barcelona", nameTh: "บาร์เซโลนา", shortName: "BAR", kitColor: "#a50044", numberColor: "#facc15", gkColor: "#22c55e", logo: "/logos/barcelona.svg", inCurrentSeason: true },
  { slug: "real-madrid", name: "Real Madrid", nameTh: "เรอัล มาดริด", shortName: "RMA", kitColor: "#f8fafc", numberColor: "#1e293b", gkColor: "#0ea5e9", logo: "/logos/real-madrid.svg", inCurrentSeason: true },
  { slug: "atletico-madrid", name: "Atlético Madrid", nameTh: "อัตเลติโก มาดริด", shortName: "ATM", kitColor: "#cb3524", numberColor: "#ffffff", gkColor: "#eab308", logo: "/logos/atletico-madrid.svg", inCurrentSeason: true },
  { slug: "athletic-club", name: "Athletic Club", nameTh: "อาธเลติก บิลเบา", shortName: "ATH", kitColor: "#ee2523", numberColor: "#ffffff", gkColor: "#14b8a6", logo: "/logos/athletic-club.svg", inCurrentSeason: true },
  { slug: "villarreal", name: "Villarreal", nameTh: "บียาร์เรอัล", shortName: "VIL", kitColor: "#facc15", numberColor: "#1e3a8a", gkColor: "#3b82f6", logo: "/logos/villarreal.svg", inCurrentSeason: true },
  { slug: "real-betis", name: "Real Betis", nameTh: "เรอัล เบติส", shortName: "BET", kitColor: "#00954c", numberColor: "#ffffff", gkColor: "#f97316", logo: "/logos/real-betis.svg", inCurrentSeason: true },
  { slug: "real-sociedad", name: "Real Sociedad", nameTh: "เรอัล โซเซียดาด", shortName: "RSO", kitColor: "#0067b1", numberColor: "#ffffff", gkColor: "#84cc16", logo: "/logos/real-sociedad.svg", inCurrentSeason: true },
  { slug: "celta-vigo", name: "Celta Vigo", nameTh: "เซลตา บีโก", shortName: "CEL", kitColor: "#8ac3ee", numberColor: "#1e3a8a", gkColor: "#f59e0b", logo: "/logos/celta-vigo.svg", inCurrentSeason: true },
  { slug: "sevilla", name: "Sevilla", nameTh: "เซบียา", shortName: "SEV", kitColor: "#f8fafc", numberColor: "#d8121a", gkColor: "#10b981", logo: "/logos/sevilla.svg", inCurrentSeason: true },
  { slug: "valencia", name: "Valencia", nameTh: "บาเลนเซีย", shortName: "VAL", kitColor: "#f97316", numberColor: "#18181b", gkColor: "#6366f1", logo: "/logos/valencia.svg", inCurrentSeason: true },
  { slug: "osasuna", name: "CA Osasuna", nameTh: "โอซาซูนา", shortName: "OSA", kitColor: "#d91e36", numberColor: "#ffffff", gkColor: "#0284c7", logo: "/logos/osasuna.svg", inCurrentSeason: true },
  { slug: "rayo-vallecano", name: "Rayo Vallecano", nameTh: "ราโย บาเยกาโน", shortName: "RAY", kitColor: "#f1f5f9", numberColor: "#e53027", gkColor: "#16a34a", logo: "/logos/rayo-vallecano.svg", inCurrentSeason: true },
  { slug: "getafe", name: "Getafe", nameTh: "เคตาเฟ", shortName: "GET", kitColor: "#005999", numberColor: "#ffffff", gkColor: "#f59e0b", logo: "/logos/getafe.svg", inCurrentSeason: true },
  { slug: "espanyol", name: "Espanyol", nameTh: "เอสปันญอล", shortName: "ESP", kitColor: "#007fc8", numberColor: "#ffffff", gkColor: "#facc15", logo: "/logos/espanyol.svg", inCurrentSeason: true },
  { slug: "alaves", name: "Deportivo Alavés", nameTh: "เดปอร์ติโบ อาลาเบส", shortName: "ALA", kitColor: "#005ca9", numberColor: "#ffffff", gkColor: "#10b981", logo: "/logos/alaves.svg", inCurrentSeason: true },
  { slug: "elche", name: "Elche", nameTh: "เอลเช", shortName: "ELC", kitColor: "#009444", numberColor: "#ffffff", gkColor: "#f59e0b", logo: "/logos/elche.svg", inCurrentSeason: true },
  { slug: "levante", name: "Levante", nameTh: "เลบันเต", shortName: "LEV", kitColor: "#004b8d", numberColor: "#ffffff", gkColor: "#22c55e", logo: "/logos/levante.svg", inCurrentSeason: true },
  { slug: "racing-santander", name: "Racing Santander", nameTh: "ราซิง ซานตันเดร์", shortName: "RAC", kitColor: "#00853f", numberColor: "#ffffff", gkColor: "#facc15", logo: "/logos/racing-santander.svg", inCurrentSeason: true },
  { slug: "deportivo-la-coruna", name: "Deportivo La Coruña", nameTh: "เดปอร์ติโบ ลา กอรุนญา", shortName: "DEP", kitColor: "#0057b8", numberColor: "#ffffff", gkColor: "#14b8a6", logo: "/logos/deportivo-la-coruna.svg", inCurrentSeason: true },
  { slug: "malaga", name: "Málaga", nameTh: "มาลากา", shortName: "MAL", kitColor: "#009ade", numberColor: "#ffffff", gkColor: "#f97316", logo: "/logos/malaga.svg", inCurrentSeason: true },
  // Historical Top-Flight Clubs (13)
  { slug: "girona", name: "Girona", nameTh: "คิโรนา", shortName: "GIR", kitColor: "#cd2534", numberColor: "#ffffff", gkColor: "#06b6d4", logo: "/logos/girona.svg", inCurrentSeason: false },
  { slug: "mallorca", name: "Mallorca", nameTh: "มายอร์กา", shortName: "MLL", kitColor: "#e20613", numberColor: "#111827", gkColor: "#22c55e", logo: "/logos/mallorca.svg", inCurrentSeason: false },
  { slug: "real-oviedo", name: "Real Oviedo", nameTh: "เรอัล โอเบียโด", shortName: "OVI", kitColor: "#004f9f", numberColor: "#ffffff", gkColor: "#facc15", logo: "/logos/real-oviedo.svg", inCurrentSeason: false },
  { slug: "las-palmas", name: "Las Palmas", nameTh: "ลาส ปัลมาส", shortName: "LPA", kitColor: "#e5b400", numberColor: "#1e3a8a", gkColor: "#2563eb", logo: "/logos/las-palmas.svg", inCurrentSeason: false },
  { slug: "leganes", name: "Leganés", nameTh: "เลกาเนส", shortName: "LEG", kitColor: "#005bac", numberColor: "#ffffff", gkColor: "#10b981", logo: "/logos/leganes.svg", inCurrentSeason: false },
  { slug: "real-valladolid", name: "Real Valladolid", nameTh: "เรอัล บายาโดลิด", shortName: "VLL", kitColor: "#6d2077", numberColor: "#ffffff", gkColor: "#f59e0b", logo: "/logos/real-valladolid.svg", inCurrentSeason: false },
  { slug: "granada", name: "Granada", nameTh: "กรานาดา", shortName: "GRA", kitColor: "#c8102e", numberColor: "#ffffff", gkColor: "#0ea5e9", logo: "/logos/granada.svg", inCurrentSeason: false },
  { slug: "cadiz", name: "Cádiz", nameTh: "กาดิซ", shortName: "CAD", kitColor: "#d4a800", numberColor: "#1e3a8a", gkColor: "#16a34a", logo: "/logos/cadiz.svg", inCurrentSeason: false },
  { slug: "almeria", name: "Almería", nameTh: "อัลเมเรีย", shortName: "ALM", kitColor: "#d71920", numberColor: "#ffffff", gkColor: "#22c55e", logo: "/logos/almeria.svg", inCurrentSeason: false },
  { slug: "eibar", name: "Eibar", nameTh: "เออิบาร์", shortName: "EIB", kitColor: "#8e1c36", numberColor: "#ffffff", gkColor: "#0284c7", logo: "/logos/eibar.svg", inCurrentSeason: false },
  { slug: "huesca", name: "Huesca", nameTh: "อูเอสกา", shortName: "HUE", kitColor: "#1e3a6d", numberColor: "#ffffff", gkColor: "#f59e0b", logo: "/logos/huesca.svg", inCurrentSeason: false },
  { slug: "sporting-gijon", name: "Sporting Gijón", nameTh: "สปอร์ติง กิฆอน", shortName: "SPG", kitColor: "#cf142b", numberColor: "#ffffff", gkColor: "#14b8a6", logo: "/logos/sporting-gijon.svg", inCurrentSeason: false },
  { slug: "cordoba", name: "Córdoba", nameTh: "กอร์โดบา", shortName: "COR", kitColor: "#008542", numberColor: "#ffffff", gkColor: "#facc15", logo: "/logos/cordoba.svg", inCurrentSeason: false },
];

export interface TacticalSquadPlayer {
  id: string;
  name: string;
  number: number;
  position: PositionGroup;
  role?: string;
}

export const BARCELONA_FALLBACK_SQUAD: TacticalSquadPlayer[] = [
  { id: "bar-1", name: "Joan García", number: 1, position: "GK", role: "GK" },
  { id: "bar-3", name: "Balde", number: 3, position: "DF", role: "LB" },
  { id: "bar-2", name: "Cubarsí", number: 2, position: "DF", role: "LCB" },
  { id: "bar-4", name: "Araújo", number: 4, position: "DF", role: "RCB" },
  { id: "bar-23", name: "Koundé", number: 23, position: "DF", role: "RB" },
  { id: "bar-21", name: "De Jong", number: 21, position: "MF", role: "CDM" },
  { id: "bar-8", name: "Pedri", number: 8, position: "MF", role: "LCM" },
  { id: "bar-20", name: "Dani Olmo", number: 20, position: "MF", role: "RCM" },
  { id: "bar-11", name: "Raphinha", number: 11, position: "FW", role: "LW" },
  { id: "bar-9", name: "Lewandowski", number: 9, position: "FW", role: "ST" },
  { id: "bar-19", name: "Lamine Yamal", number: 19, position: "FW", role: "RW" },
  // Bench
  { id: "bar-13", name: "Ter Stegen", number: 13, position: "GK", role: "GK" },
  { id: "bar-5", name: "Iñigo Martínez", number: 5, position: "DF", role: "CB" },
  { id: "bar-24", name: "Eric García", number: 24, position: "DF", role: "CB" },
  { id: "bar-6", name: "Gavi", number: 6, position: "MF", role: "CM" },
  { id: "bar-16", name: "Fermín López", number: 16, position: "MF", role: "CAM" },
  { id: "bar-17", name: "Casadó", number: 17, position: "MF", role: "CDM" },
  { id: "bar-7", name: "Ferran Torres", number: 7, position: "FW", role: "FW" },
];

export const REAL_MADRID_FALLBACK_SQUAD: TacticalSquadPlayer[] = [
  { id: "rma-1", name: "Courtois", number: 1, position: "GK", role: "GK" },
  { id: "rma-23", name: "F. Mendy", number: 23, position: "DF", role: "LB" },
  { id: "rma-22", name: "Rüdiger", number: 22, position: "DF", role: "LCB" },
  { id: "rma-3", name: "Éder Militão", number: 3, position: "DF", role: "RCB" },
  { id: "rma-2", name: "Carvajal", number: 2, position: "DF", role: "RB" },
  { id: "rma-14", name: "Tchouaméni", number: 14, position: "MF", role: "CDM" },
  { id: "rma-8", name: "Valverde", number: 8, position: "MF", role: "RCM" },
  { id: "rma-5", name: "Bellingham", number: 5, position: "MF", role: "CAM" },
  { id: "rma-7", name: "Vinícius Jr", number: 7, position: "FW", role: "LW" },
  { id: "rma-9", name: "Mbappé", number: 9, position: "FW", role: "ST" },
  { id: "rma-11", name: "Rodrygo", number: 11, position: "FW", role: "RW" },
  // Bench
  { id: "rma-13", name: "Lunin", number: 13, position: "GK", role: "GK" },
  { id: "rma-4", name: "Alaba", number: 4, position: "DF", role: "CB" },
  { id: "rma-20", name: "Fran García", number: 20, position: "DF", role: "LB" },
  { id: "rma-6", name: "Camavinga", number: 6, position: "MF", role: "CM" },
  { id: "rma-15", name: "Arda Güler", number: 15, position: "MF", role: "CAM" },
  { id: "rma-19", name: "Ceballos", number: 19, position: "MF", role: "CM" },
  { id: "rma-21", name: "Brahim Díaz", number: 21, position: "FW", role: "RW" },
];

export function buildFallbackSquad(slug: string, shortName: string): TacticalSquadPlayer[] {
  if (slug === "barcelona") return BARCELONA_FALLBACK_SQUAD.map((p) => ({ ...p }));
  if (slug === "real-madrid") return REAL_MADRID_FALLBACK_SQUAD.map((p) => ({ ...p }));

  const template: Array<{ role: string; position: PositionGroup; num: number }> = [
    { role: "GK", position: "GK", num: 1 },
    { role: "LB", position: "DF", num: 3 },
    { role: "LCB", position: "DF", num: 4 },
    { role: "RCB", position: "DF", num: 5 },
    { role: "RB", position: "DF", num: 2 },
    { role: "CDM", position: "MF", num: 6 },
    { role: "LCM", position: "MF", num: 8 },
    { role: "RCM", position: "MF", num: 10 },
    { role: "LW", position: "FW", num: 11 },
    { role: "ST", position: "FW", num: 9 },
    { role: "RW", position: "FW", num: 7 },
    { role: "GK", position: "GK", num: 13 },
    { role: "CB", position: "DF", num: 15 },
    { role: "FB", position: "DF", num: 12 },
    { role: "CM", position: "MF", num: 14 },
    { role: "CAM", position: "MF", num: 16 },
    { role: "W", position: "FW", num: 17 },
    { role: "ST", position: "FW", num: 19 },
  ];

  return template.map((slot, idx) => ({
    id: `${slug}-fb-${idx + 1}`,
    name: `${shortName} ${slot.role} #${slot.num}`,
    number: slot.num,
    position: slot.position,
    role: slot.role,
  }));
}

export function normalizePositionGroup(raw?: string | null): PositionGroup {
  if (!raw) return "MF";
  const upper = raw.toUpperCase();
  if (upper.includes("GK") || upper.includes("GOAL")) return "GK";
  if (
    upper.includes("DF") ||
    upper.includes("DEF") ||
    upper.includes("CB") ||
    upper.includes("LB") ||
    upper.includes("RB") ||
    upper.includes("WB")
  ) {
    return "DF";
  }
  if (
    upper.includes("FW") ||
    upper.includes("FOR") ||
    upper.includes("ST") ||
    upper.includes("CF") ||
    upper.includes("LW") ||
    upper.includes("RW")
  ) {
    return "FW";
  }
  return "MF";
}

export function mirrorSlotsForAway(slots: FormationSlot[]): FormationSlot[] {
  return slots.map((s) => ({
    ...s,
    x: Number((100 - s.x).toFixed(2)),
    y: Number((100 - s.y).toFixed(2)),
  }));
}
