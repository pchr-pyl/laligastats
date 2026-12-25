"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Synchronizes MatchDetailModal state with the `?match=<id>` URL query parameter.
 * - Opening from a list pushes a history entry so browser Back closes the modal cleanly.
 * - Navigating prev/next inside an open modal replaces the current entry.
 * - Direct deep-link visits (`?match=<id>`) open immediately and strip `?match` via replaceState on close.
 */
export function useMatchUrlSync() {
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const pushedByModalRef = useRef(false);
  const activeIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeIdRef.current = activeMatchId;
  }, [activeMatchId]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const readFromUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      const id = sp.get("match");
      const next = id && id.trim() ? id.trim() : null;
      if (!next) {
        pushedByModalRef.current = false;
      }
      setActiveMatchId(next);
    };

    readFromUrl();

    const onPopState = () => {
      readFromUrl();
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const openMatch = useCallback((id: string) => {
    if (!id) return;
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      const alreadyOpen = activeIdRef.current !== null;
      url.searchParams.set("match", id);
      if (alreadyOpen) {
        window.history.replaceState({ matchModal: true }, "", url.toString());
      } else {
        window.history.pushState({ matchModal: true }, "", url.toString());
        pushedByModalRef.current = true;
      }
    }
    setActiveMatchId(id);
  }, []);

  const closeMatch = useCallback(() => {
    if (typeof window !== "undefined") {
      if (pushedByModalRef.current) {
        pushedByModalRef.current = false;
        window.history.back();
        return;
      }
      const url = new URL(window.location.href);
      if (url.searchParams.has("match")) {
        url.searchParams.delete("match");
        window.history.replaceState(null, "", url.toString());
      }
    }
    setActiveMatchId(null);
  }, []);

  return {
    activeMatchId,
    openMatch,
    closeMatch,
  };
}
