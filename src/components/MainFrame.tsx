"use client";

import React from "react";
import { usePathname } from "next/navigation";

/**
 * Redesigned routes run full width and lay themselves out. Unredesigned routes keep
 * the old centred container until they are redesigned: remove a path here when it is.
 */
const LEGACY_CONTAINED = [
  "/europe",
  "/insights",
  "/clubs-compare",
  "/players-compare",
  "/tactical-board",
  "/admin",
];

export function MainFrame({ children }: { children: React.ReactNode }) {
  const path = (usePathname() || "/").replace(/(.)\/$/, "$1");
  const isLegacy = LEGACY_CONTAINED.some((p) => path === p || path.startsWith(`${p}/`));
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={isLegacy ? "mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6" : "w-full min-w-0 flex-1"}
    >
      {children}
    </main>
  );
}
