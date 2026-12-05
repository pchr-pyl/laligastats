export type CompGroup = "all" | "laliga" | "copa_del_rey" | "supercopa" | "europe";

export interface CompetitionMeta {
  id: CompGroup;
  labelEn: string;
  labelTh: string;
  shortEn: string;
  shortTh: string;
  color: string;
  fbrefIds: string[];
}

export const COMP_ORDER: readonly CompGroup[] = [
  "all",
  "laliga",
  "copa_del_rey",
  "supercopa",
  "europe",
] as const;

export const COMP_META: Record<CompGroup, CompetitionMeta> = {
  all: {
    id: "all",
    labelEn: "All Competitions",
    labelTh: "ทุกรายการ",
    shortEn: "All",
    shortTh: "ทั้งหมด",
    color: "#ff4b44",
    fbrefIds: ["12", "c569", "c646", "c8", "c19", "c882", "c122", "c719"],
  },
  laliga: {
    id: "laliga",
    labelEn: "La Liga",
    labelTh: "ลาลีกา",
    shortEn: "La Liga",
    shortTh: "ลาลีกา",
    color: "#ff4b44",
    fbrefIds: ["12"],
  },
  copa_del_rey: {
    id: "copa_del_rey",
    labelEn: "Copa del Rey",
    labelTh: "โกปา เดล เรย์",
    shortEn: "Copa del Rey",
    shortTh: "โกปาฯ",
    color: "#d97706",
    fbrefIds: ["c569"],
  },
  supercopa: {
    id: "supercopa",
    labelEn: "Supercopa de España",
    labelTh: "ซูเปร์โกปา เด เอสปันญา",
    shortEn: "Supercopa",
    shortTh: "ซูเปร์โกปา",
    color: "#9333ea",
    fbrefIds: ["c646"],
  },
  europe: {
    id: "europe",
    labelEn: "Europe",
    labelTh: "บอลยุโรป",
    shortEn: "Europe",
    shortTh: "ยุโรป",
    color: "#2563eb",
    fbrefIds: ["c8", "c19", "c882", "c122", "c719"],
  },
};

export function getCompLabel(group: CompGroup, lang: "en" | "th", short = false): string {
  const meta = COMP_META[group] ?? COMP_META.all;
  if (short) {
    return lang === "th" ? meta.shortTh : meta.shortEn;
  }
  return lang === "th" ? meta.labelTh : meta.labelEn;
}

export function normalizeCompGroup(raw: string | null | undefined): CompGroup {
  if (!raw) return "laliga";
  const v = raw.trim().toLowerCase();
  if (v === "all") return "all";
  if (v === "laliga" || v === "la liga" || v === "12" || v === "primera división") {
    return "laliga";
  }
  if (v === "copa_del_rey" || v === "copa del rey" || v === "c569" || v === "569") {
    return "copa_del_rey";
  }
  if (v === "supercopa" || v.includes("supercopa") || v === "c646" || v === "646") {
    return "supercopa";
  }
  if (
    v === "europe" ||
    v === "ucl" ||
    v === "uel" ||
    v === "uecl" ||
    v === "c8" ||
    v === "c19" ||
    v === "c882" ||
    v === "c122" ||
    v === "c719" ||
    v.includes("champions") ||
    v.includes("europa") ||
    v.includes("conference")
  ) {
    return "europe";
  }
  return "laliga";
}
