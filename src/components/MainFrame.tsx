"use client";

import React from "react";
import { usePathname } from "next/navigation";

/**
 * Redesigned routes run full width and lay themselves out. Every other route keeps
 * the old centred container until it is redesigned: add its path here when it is.
 */
const FULL_BLEED = ["/", "/match"];

export function MainFrame({ children }: { children: React.ReactNode }) {
  const path = (usePathname() || "/").replace(/(.)\/$/, "$1");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={FULL_BLEED.includes(path) ? "w-full min-w-0 flex-1" : "mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6"}
    >
      {children}
    </main>
  );
}
