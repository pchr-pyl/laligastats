'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fetchClubs } from '@/lib/data';
import type { ClubInfo } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';

/** Inline two-language copy, `t('English', 'ไทย')`. */
export function useT() {
  const lang = useAppStore((s) => s.lang);
  const t = useCallback((en: string, th: string) => (lang === 'th' ? th : en), [lang]);
  return { lang, t };
}

/** Every club in the data, and the same list by slug. Empty until the file arrives. */
export function useClubs(): { clubs: ClubInfo[]; map: Record<string, ClubInfo> } {
  const [state, set] = useState<{ clubs: ClubInfo[]; map: Record<string, ClubInfo> }>({ clubs: [], map: {} });
  useEffect(() => {
    let live = true;
    fetchClubs().then(
      (clubs) => live && set({ clubs, map: Object.fromEntries(clubs.map((c) => [c.slug, c])) }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Moves keyed children from their previous position to the new one after a re-order. */
export function useFlip<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null);
  const pos = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const next = new Map<string, number>();
    const still = reducedMotion();
    const base = root.getBoundingClientRect().top;
    for (const el of root.querySelectorAll<HTMLElement>('[data-flip]')) {
      const key = el.dataset.flip!;
      // offset from the container, minus any transform still running
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      const seen = el.getBoundingClientRect().top - base;
      const top = seen - m.m42;
      next.set(key, top);
      const old = pos.current.get(key);
      if (old == null || still) continue;
      const from = old - top + m.m42;
      if (Math.abs(old - top) < 1) continue;
      el.getAnimations().forEach((a) => a.id === 'flip' && a.cancel());
      el.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], {
        duration: 420, easing: EASE, id: 'flip',
      });
    }
    pos.current = next;
  }, [dep]);
  return ref;
}

/** Adds data-seen once the element scrolls into view (drives bar and line entrances). */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          el.setAttribute('data-seen', '');
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/* ---------- data files ---------- */

/** Several files at once; the result keeps the order of the keys. */
export function useFiles<T>(keys: string[], get: (key: string) => Promise<T>): (T | null | undefined)[] {
  const [res, setRes] = useState<Record<string, T | null>>({});
  const id = keys.join(',');
  useEffect(() => {
    let live = true;
    for (const k of id ? id.split(',') : [])
      get(k).then((d) => live && setRes((r) => (r[k] === d ? r : { ...r, [k]: d })), () => live && setRes((r) => ({ ...r, [k]: null })));
    return () => {
      live = false;
    };
  }, [id, get]);
  return keys.map((k) => res[k]);
}

export type Loaded<T> = { state: 'loading' } | { state: 'error' } | { state: 'ok'; data: T };

/** Resolves a file; `retry` starts a new request after a failure. */
export function useFile<T>(key: string | null, get: (key: string) => Promise<T>): [Loaded<T>, () => void] {
  const [res, setRes] = useState<{ key: string | null; v: Loaded<T> }>({ key: null, v: { state: 'loading' } });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!key) return;
    let live = true;
    get(key).then(
      (data) => live && setRes({ key, v: { state: 'ok', data } }),
      () => live && setRes({ key, v: { state: 'error' } }),
    );
    return () => {
      live = false;
    };
  }, [key, get, n]);
  const retry = useCallback(() => {
    setRes({ key: null, v: { state: 'loading' } });
    setN((x) => x + 1);
  }, []);
  if (!key) return [{ state: 'error' }, retry];
  return [res.key === key ? res.v : { state: 'loading' }, retry];
}

/* ---------- address bar state ---------- */

const EV = 'dx-url';
const sub = (cb: () => void) => {
  window.addEventListener('popstate', cb);
  window.addEventListener(EV, cb);
  return () => {
    window.removeEventListener('popstate', cb);
    window.removeEventListener(EV, cb);
  };
};
/** Re-reads the address after a link changed it. */
export const syncQuery = () => void window.dispatchEvent(new Event(EV));
export function writeQuery(patch: Record<string, string | null>, push = false) {
  const u = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === '') u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  if (u.href === window.location.href) return;
  window.history[push ? 'pushState' : 'replaceState'](null, '', u);
  window.dispatchEvent(new Event(EV));
}
/** One query parameter as state. The first render uses the default, so the static page matches. */
export function useQuery(key: string, fallback = ''): [string, (v: string, push?: boolean) => void] {
  const v = useSyncExternalStore(sub, () => new URLSearchParams(window.location.search).get(key) ?? fallback, () => fallback);
  const set = useCallback((x: string, push = false) => writeQuery({ [key]: x === fallback ? null : x }, push), [key, fallback]);
  return [v, set];
}
