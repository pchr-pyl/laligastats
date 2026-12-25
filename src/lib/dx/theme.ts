import type { CSSProperties } from 'react';
import type { ClubInfo } from '@/lib/types';

/**
 * Club colour layer. `clubVars` turns any hex into `--c` (solid field), `--ci`
 * (text on it, at least 4.6:1), `--cl` / `--cd` (lines on light / dark surfaces).
 */

// Surfaces the club line colours must stay readable on (light, dark).
const LIGHT = ['#ffffff', '#ebe5e1'];
const DARK = ['#2a1313', '#391d1c'];
const NEUTRAL = '#6f6a76';

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function luminance(hex: string): number {
  const c = rgb(hex) ?? [119, 119, 119];
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const INK_DARK = '#1a0a0a';
export const inkFor = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, INK_DARK) ? '#ffffff' : INK_DARK);
/** Mixes `color` toward `toward` until it reaches `min` contrast against every surface. */
function clampContrast(color: string, against: string[], toward: string, min: number): string {
  const from = rgb(color) ?? [119, 119, 119];
  const to = rgb(toward)!;
  for (let k = 0; k <= 20; k++) {
    const hex = `#${from.map((v, i) => Math.round(v + ((to[i] - v) * k) / 20).toString(16).padStart(2, '0')).join('')}`;
    if (against.every((s) => contrast(hex, s) >= min)) return hex;
  }
  return toward;
}

/** Club colour as a solid field with its readable companions. */
export function clubVars(color: string | null | undefined): CSSProperties {
  const base = color && rgb(color) ? color : NEUTRAL;
  const ink = inkFor(base);
  const field = contrast(base, ink) >= 4.6 ? base : clampContrast(base, [ink], ink === '#ffffff' ? '#000000' : '#ffffff', 4.6);
  return {
    '--c': field,
    '--ci': ink,
    '--cl': clampContrast(base, LIGHT, '#000000', 3.1),
    '--cd': clampContrast(base, DARK, '#ffffff', 3.1),
  } as CSSProperties;
}

/**
 * Further kit colours, used only when two club colours clash. These are colours
 * each club has long worn (away shirts, or the other half of a striped or
 * two-colour home shirt), not a claim about this season's away kit.
 */
export const KITS: Record<string, string[]> = {
  alaves: ['#F2F2F2', '#1A1A1A'],
  almeria: ['#F2F2F2', '#1A1A1A'],
  'athletic-club': ['#F2F2F2', '#111111'],
  'atletico-madrid': ['#1C2C5B', '#F2F2F2'],
  barcelona: ['#004D98', '#FFD100'],
  cadiz: ['#0B4EA2', '#F2F2F2'],
  'celta-vigo': ['#10243F', '#F2F2F2'],
  cordoba: ['#F2F2F2', '#1A1A1A'],
  'deportivo-la-coruna': ['#F2F2F2', '#1A1A1A'],
  eibar: ['#0B3D91', '#F2F2F2'],
  elche: ['#F2F2F2', '#1A1A1A'],
  espanyol: ['#F2F2F2', '#1A1A1A'],
  getafe: ['#F2F2F2', '#C8102E'],
  girona: ['#F2F2F2', '#1A1A1A'],
  granada: ['#F2F2F2', '#1A1A1A'],
  huesca: ['#C8102E', '#F2F2F2'],
  'las-palmas': ['#0B4EA2', '#F2F2F2'],
  leganes: ['#F2F2F2', '#1A1A1A'],
  levante: ['#8E1C36', '#F2F2F2'],
  malaga: ['#F2F2F2', '#10243F'],
  mallorca: ['#1A1A1A', '#FFD100'],
  osasuna: ['#0A1F44', '#F2F2F2'],
  'racing-santander': ['#F2F2F2', '#1A1A1A'],
  'rayo-vallecano': ['#F2F2F2', '#1A1A1A'],
  'real-betis': ['#F2F2F2', '#111111'],
  'real-madrid': ['#F2F2F2', '#1F1F5C'],
  'real-oviedo': ['#F2F2F2', '#1A1A1A'],
  'real-sociedad': ['#F2F2F2', '#1A1A1A'],
  'real-valladolid': ['#F2F2F2', '#1A1A1A'],
  sevilla: ['#F2F2F2', '#1A1A1A'],
  'sporting-gijon': ['#F2F2F2', '#1B2A5C'],
  valencia: ['#F2F2F2', '#1A1A1A'],
  villarreal: ['#10243F', '#F2F2F2'],
};

const CLASH = 110;
function dist(a: string, b: string) {
  const x = rgb(a), y = rgb(b);
  return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : 999;
}
export interface Side { slug?: string | null; color?: string | null }
/** First of the club's own colours that is clear of every colour already in use. */
export function kitFor(club: Side, taken: string[]): string {
  const own = [club.color || NEUTRAL, ...((club.slug && KITS[club.slug]) || [])];
  const clear = (c: string) => Math.min(999, ...taken.map((t) => dist(c, t)));
  return own.find((c) => clear(c) >= CLASH) ?? own.reduce((a, c) => (clear(c) > clear(a) ? c : a));
}
/** One colour per club, in order; the first club always keeps its own. */
export function kitSet(list: (Side | undefined)[]): string[] {
  const out: string[] = [];
  for (const c of list) out.push(c ? kitFor(c, out) : NEUTRAL);
  return out;
}
/** Home keeps its colour; on a clash the away side changes to another of its own kit colours. */
export function matchHex(home: Side, away: Side) {
  const [h, a] = kitSet([home, away]);
  // a visitor without a second colour on file still has to differ from the home side
  return { home: h, away: dist(h, a) >= CLASH ? a : dist(h, '#d9d5de') >= CLASH ? '#d9d5de' : NEUTRAL };
}
export function matchColors(home: Side, away: Side) {
  const c = matchHex(home, away);
  return { home: clubVars(c.home), away: clubVars(c.away) };
}

export const clubName = (c: ClubInfo | undefined, lang: string, short = false) =>
  !c ? '' : lang === 'th' ? c.nameTh || c.name : short ? c.shortName || c.name : c.name;
