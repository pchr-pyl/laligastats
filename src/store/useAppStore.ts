"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Lang = "en" | "th";
export type ThemeMode = "light" | "dark";

export interface AppState {
  lang: Lang;
  theme: ThemeMode;
  season: string;
  feedbackOpen: boolean;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setSeason: (season: string) => void;
  setFeedbackOpen: (open: boolean) => void;
  openFeedback: () => void;
  closeFeedback: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      lang: "en",
      theme: "light",
      season: "2026-2027",
      feedbackOpen: false,
      setLang: (lang) => set({ lang }),
      toggleLang: () => set((s) => ({ lang: s.lang === "en" ? "th" : "en" })),
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === "light" ? "dark" : "light" })),
      setSeason: (season) => set({ season }),
      setFeedbackOpen: (feedbackOpen) => set({ feedbackOpen }),
      openFeedback: () => set({ feedbackOpen: true }),
      closeFeedback: () => set({ feedbackOpen: false }),
    }),
    {
      name: "laligastats-prefs-v1",
      partialize: (state) => ({
        lang: state.lang,
        theme: state.theme,
        season: state.season,
      }),
    }
  )
);
