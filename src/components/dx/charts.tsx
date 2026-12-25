'use client';

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useSeen, useT } from '@/lib/dx/client';
import { DASH, auto, tint } from './kit';

/** Rendered width of the chart box, so text and strokes keep their real size. */
function useWidth<T extends HTMLElement>(start = 720) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(start);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(240, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function ticks(lo: number, hi: number, n = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(6));
  return out;
}
const tickText = (v: number) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(+v.toFixed(2)));

export interface Series { k: string; name: string; color: string; v: (number | null)[]; dash?: boolean; faint?: boolean }

const M = { t: 16, r: 14, b: 28, l: 40 };

function Legend({ series, off, toggle }: { series: { k: string; name: string; color: string; dash?: boolean }[]; off: Set<string>; toggle: (k: string) => void }) {
  const { t } = useT();
  if (series.length < 2) return null;
  return (
    <ul className="dx-chart-l" aria-label={t('Lines shown', 'เส้นที่แสดง')}>
      {series.map((s) => (
        <li key={s.k} style={tint(s.color)}>
          <button type="button" aria-pressed={!off.has(s.k)} onClick={() => toggle(s.k)}><i data-dash={s.dash || undefined} aria-hidden />{s.name}</button>
        </li>
      ))}
    </ul>
  );
}
function useOff() {
  const [off, setOff] = useState<Set<string>>(new Set());
  const toggle = (k: string) => setOff((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n; });
  return [off, toggle] as const;
}

interface Common {
  x: string[];
  /** full label for the tooltip */
  xFull?: (i: number) => ReactNode;
  series: Series[];
  h?: number;
  dec?: number;
  labels?: boolean;
  show?: (v: number, s: Series) => string;
  zero?: boolean;
  onPick?: (i: number) => void;
  name: string;
}

/** Pointer and arrow-key position shared by the line and bar charts. */
function useProbe(n: number, W: number, onPick?: (i: number) => void, band = false) {
  const [i, setI] = useState<number | null>(null);
  const iw = W - M.l - M.r;
  const at = (e: { clientX: number; currentTarget: Element }) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - M.l;
    const p = band ? Math.floor((x / iw) * n) : Math.round((x / iw) * (n - 1));
    return Math.max(0, Math.min(n - 1, p));
  };
  const props = {
    tabIndex: 0,
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => setI(at(e)),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => setI(at(e)),
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => e.pointerType === 'mouse' && setI(null),
    onClick: (e: React.MouseEvent<HTMLElement>) => onPick?.(at(e)),
    onBlur: () => setI(null),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); setI((v) => Math.min(n - 1, (v ?? -1) + 1)); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); setI((v) => Math.max(0, (v ?? n) - 1)); }
      else if (e.key === 'Enter' && i != null) onPick?.(i);
      else if (e.key === 'Escape') setI(null);
    },
  };
  return [i != null && i < n ? i : null, props] as const;
}

function Tip({ at, children }: { at: number; children: ReactNode }) {
  return <div className="dx-chart-tip" data-edge={at > 0.6 ? 'r' : 'l'} style={{ left: `${at * 100}%` }} role="status">{children}</div>;
}

function xLabels(x: string[], w: number) {
  const longest = Math.max(1, ...x.map((s) => s.length));
  const every = Math.max(1, Math.ceil((x.length * (longest * 7 + 24)) / w));
  return (i: number) => (x.length - 1 - i) % every === 0;
}

export function LineChart({ x, xFull, series, h = 300, dec, labels, show, zero, invert, guides, onPick, name, min, max, quiet }: Common & {
  /** low values at the top, e.g. league position */
  invert?: boolean; guides?: { v: number; label: string }[]; min?: number; max?: number;
  /** leave faint lines out of the legend and tooltip */
  quiet?: boolean;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const seen = useSeen<SVGSVGElement>();
  const [off, toggle] = useOff();
  const [i, probe] = useProbe(x.length, W, onPick);
  const list = series.filter((s) => !off.has(s.k));
  const vs = list.flatMap((s) => s.v).filter((v): v is number => v != null && Number.isFinite(v));
  let lo = min ?? Math.min(...vs, ...(zero ? [0] : []), ...(guides ?? []).map((g) => g.v));
  let hi = max ?? Math.max(...vs, ...(zero ? [0] : []), ...(guides ?? []).map((g) => g.v));
  if (!vs.length) { lo = 0; hi = 1; }
  if (hi === lo) hi = lo + 1;
  const padY = (hi - lo) * 0.06;
  const a = min != null || (zero && lo === 0) ? lo : lo - padY, b = max ?? hi + padY;
  const iw = W - M.l - M.r, ih = h - M.t - M.b;
  const X = (k: number) => M.l + (x.length < 2 ? iw / 2 : (k / (x.length - 1)) * iw);
  const Y = (v: number) => M.t + ((invert ? v - a : b - v) / (b - a)) * ih;
  const on = xLabels(x, iw);
  const f = (v: number, s: Series) => (show ? show(v, s) : dec != null ? v.toFixed(dec) : auto(v));
  const path = (v: (number | null)[]) => {
    let d = '', pen = false;
    v.forEach((y, k) => { if (y == null || !Number.isFinite(y)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(y).toFixed(1)}`; pen = true; });
    return d;
  };
  const sig = `${x.join()}|${list.map((s) => s.k).join()}`;
  return (
    <div className="dx-chart">
      <Legend series={quiet ? series.filter((s) => !s.faint) : series} off={off} toggle={toggle} />
      <div ref={ref} className="dx-chart-box" {...probe} role="group" aria-label={name} data-pick={onPick ? '' : undefined}>
        <svg ref={seen} viewBox={`0 0 ${W} ${h}`} width="100%" height={h} aria-hidden>
          {ticks(Math.min(a, b), Math.max(a, b)).map((v) => (
            <g key={v}><line x1={M.l} x2={W - M.r} y1={Y(v)} y2={Y(v)} className="dx-grid" data-zero={v === 0 || undefined} /><text x={M.l - 8} y={Y(v) + 4} textAnchor="end" className="dx-ax">{tickText(v)}</text></g>
          ))}
          {guides?.map((g) => <g key={g.label}><line x1={M.l} x2={W - M.r} y1={Y(g.v)} y2={Y(g.v)} className="dx-guide" /><text x={W - M.r} y={Y(g.v) - 5} textAnchor="end" className="dx-ax">{g.label}</text></g>)}
          {x.map((s, k) => on(k) && <text key={k} x={X(k)} y={h - 8} textAnchor={k === 0 && x.length > 1 ? 'start' : k === x.length - 1 && x.length > 1 ? 'end' : 'middle'} className="dx-ax">{s}</text>)}
          {i != null && <line x1={X(i)} x2={X(i)} y1={M.t} y2={h - M.b} className="dx-probe" />}
          <g key={sig} className="dx-lines">
            {list.map((s) => (
              <g key={s.k} style={tint(s.color)} opacity={s.faint ? 0.45 : 1}>
                <path d={path(s.v)} className="dx-line" strokeDasharray={s.dash ? '3 6' : undefined} strokeWidth={s.faint ? 2 : 3.5} />
                {s.v.map((v, k) => v != null && (x.length <= 40 && ((x.length < 24 && !s.faint) || k === i) || (s.v[k - 1] == null && s.v[k + 1] == null)) && <circle key={k} cx={X(k)} cy={Y(v)} r={k === i ? 6 : 3.5} className="dx-pt" />)}
                {labels && s.v.map((v, k) => v != null && on(k) && <text key={k} x={X(k)} y={Y(v) - 9} textAnchor="middle" className="dx-lab">{f(v, s)}</text>)}
              </g>
            ))}
          </g>
        </svg>
        {i != null && (
          <Tip at={X(i) / W}>
            <strong>{xFull ? xFull(i) : x[i]}</strong>
            <ul>{list.filter((s) => !quiet || !s.faint).map((s) => <li key={s.k} style={tint(s.color)}><i aria-hidden />{s.name}<b>{s.v[i] == null ? DASH : f(s.v[i]!, s)}</b></li>)}</ul>
          </Tip>
        )}
      </div>
    </div>
  );
}

export function BarChart({ x, xFull, series, h = 280, dec, labels, show, stack, line, onPick, name }: Common & { stack?: boolean; line?: Series }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const seen = useSeen<SVGSVGElement>();
  const [off, toggle] = useOff();
  const [i, probe] = useProbe(x.length, W, onPick, true);
  const list = series.filter((s) => !off.has(s.k));
  const withLine = line && !off.has(line.k) ? line : null;
  const sums = x.map((_, k) => list.reduce((a, s) => a + Math.max(0, s.v[k] ?? 0), 0));
  const flat = list.flatMap((s) => s.v.map((v) => v ?? 0));
  const extra = (withLine?.v ?? []).filter((v): v is number => v != null);
  const hi = Math.max(0.0001, ...(stack ? sums : flat), ...extra) * (labels ? 1.12 : 1.04);
  const lo = Math.min(0, ...flat, ...extra) * 1.04;
  const iw = W - M.l - M.r, ih = h - M.t - M.b;
  const band = iw / Math.max(1, x.length);
  const Y = (v: number) => M.t + ((hi - v) / (hi - lo)) * ih;
  const gap = Math.min(band * 0.24, 18);
  const each = stack ? band - gap : (band - gap) / Math.max(1, list.length);
  const on = xLabels(x, iw);
  const f = (v: number, s: Series) => (show ? show(v, s) : dec != null ? v.toFixed(dec) : auto(v));
  const base = x.map(() => 0);
  return (
    <div className="dx-chart">
      <Legend series={line ? [...series, line] : series} off={off} toggle={toggle} />
      <div ref={ref} className="dx-chart-box" {...probe} role="group" aria-label={name} data-pick={onPick ? '' : undefined}>
        <svg ref={seen} viewBox={`0 0 ${W} ${h}`} width="100%" height={h} aria-hidden>
          {ticks(lo, hi).map((v) => (
            <g key={v}><line x1={M.l} x2={W - M.r} y1={Y(v)} y2={Y(v)} className="dx-grid" data-zero={v === 0 || undefined} /><text x={M.l - 8} y={Y(v) + 4} textAnchor="end" className="dx-ax">{tickText(v)}</text></g>
          ))}
          {i != null && <rect x={M.l + band * i} y={M.t} width={band} height={ih} className="dx-band" />}
          {list.map((s, si) => (
            <g key={s.k} style={tint(s.color)}>
              {s.v.map((v, k) => {
                if (v == null) return null;
                const from = stack ? base[k] : 0;
                if (stack) base[k] += v;
                const y0 = Y(from), y1 = Y(from + v);
                const bx = M.l + band * k + gap / 2 + (stack ? 0 : si * each);
                return (
                  <g key={k}>
                    <rect className="dx-vbar" x={bx} y={Math.min(y0, y1)} width={Math.max(1, each - (stack ? 0 : 1.5))} height={Math.max(v === 0 ? 0 : 1, Math.abs(y1 - y0))} data-neg={v < 0 || undefined} fillOpacity={s.faint ? 0.4 : 1} style={{ '--k': Math.min(k, 30), transformOrigin: `0 ${Y(0)}px` } as CSSProperties} />
                    {labels && on(k) && v !== 0 && <text x={bx + each / 2} y={stack ? (y0 + y1) / 2 + 4 : Math.min(y0, y1) - 5} textAnchor="middle" className={stack ? 'dx-lab dx-lab-in' : 'dx-lab'}>{f(v, s)}</text>}
                  </g>
                );
              })}
            </g>
          ))}
          {withLine && (
            <g style={tint(withLine.color)}>
              <path className="dx-line" strokeWidth={3} d={withLine.v.reduce<string>((d, v, k) => (v == null ? d : `${d}${d && withLine.v[k - 1] != null ? 'L' : 'M'}${M.l + band * (k + 0.5)} ${Y(v)}`), '')} />
              {withLine.v.map((v, k) => v != null && <circle key={k} cx={M.l + band * (k + 0.5)} cy={Y(v)} r="3.5" className="dx-pt" />)}
            </g>
          )}
          {x.map((s, k) => on(k) && <text key={k} x={M.l + band * (k + 0.5)} y={h - 8} textAnchor="middle" className="dx-ax">{s}</text>)}
        </svg>
        {i != null && (
          <Tip at={(M.l + band * (i + 0.5)) / W}>
            <strong>{xFull ? xFull(i) : x[i]}</strong>
            <ul>{[...list, ...(withLine ? [withLine] : [])].map((s) => <li key={s.k} style={tint(s.color)}><i aria-hidden />{s.name}<b>{s.v[i] == null ? DASH : f(s.v[i]!, s)}</b></li>)}</ul>
          </Tip>
        )}
      </div>
    </div>
  );
}

export interface Dot { k: string; x: number; y: number; name: string; color: string; crest?: string; big?: boolean; dim?: boolean; note?: string }
/** Two measures at once. Axes can be flipped so that up and right always mean better. */
export function Scatter({ dots, xName, yName, h = 460, xFlip, yFlip, mid, corners, picked, onPick, name, fx = auto, fy = auto, labels, diagonal }: {
  dots: Dot[]; xName: string; yName: string; h?: number; xFlip?: boolean; yFlip?: boolean;
  mid?: { x: number; y: number }; corners?: [tl: string, tr: string, bl: string, br: string];
  picked?: string[]; onPick?: (k: string) => void; name: string; fx?: (v: number) => string; fy?: (v: number) => string; labels?: boolean; diagonal?: boolean;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const seen = useSeen<SVGSVGElement>();
  const [hot, setHot] = useState<string | null>(null);
  const clip = useId();
  const L = 48, B = 44, T = 14, R = 14;
  const dom = useMemo(() => {
    const e = (vs: number[]) => {
      const lo = Math.min(...vs), hi = Math.max(...vs), p = (hi - lo || 1) * 0.08;
      return [lo - p, hi + p] as const;
    };
    return { x: e([...dots.map((d) => d.x), ...(mid ? [mid.x] : [])]), y: e([...dots.map((d) => d.y), ...(mid ? [mid.y] : [])]) };
  }, [dots, mid]);
  if (!dots.length) return null;
  const px = (v: number) => (v - dom.x[0]) / (dom.x[1] - dom.x[0]);
  const py = (v: number) => (v - dom.y[0]) / (dom.y[1] - dom.y[0]);
  const X = (v: number) => L + (xFlip ? 1 - px(v) : px(v)) * (W - L - R);
  const Y = (v: number) => T + (yFlip ? py(v) : 1 - py(v)) * (h - T - B);
  const cur = dots.find((d) => d.k === hot);
  const order = [...dots].sort((a, b) => Number(!!b.dim) - Number(!!a.dim) || Number(picked?.includes(a.k)) - Number(picked?.includes(b.k)));
  const S = W < 520 ? 22 : 30;
  return (
    <div className="dx-chart">
      <div ref={ref} className="dx-chart-box dx-scatter" role="group" aria-label={name} onPointerLeave={() => setHot(null)}>
        <svg ref={seen} viewBox={`0 0 ${W} ${h}`} width="100%" height={h}>
          <clipPath id={clip}><rect x={L} y={T} width={W - L - R} height={h - T - B} /></clipPath>
          {ticks(dom.x[0], dom.x[1], W < 520 ? 4 : 7).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={h - B} className="dx-grid" /><text x={X(v)} y={h - B + 16} textAnchor="middle" className="dx-ax">{tickText(v)}</text></g>)}
          {ticks(dom.y[0], dom.y[1]).map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="dx-grid" /><text x={L - 7} y={Y(v) + 4} textAnchor="end" className="dx-ax">{tickText(v)}</text></g>)}
          {mid && <g className="dx-guide"><line x1={X(mid.x)} x2={X(mid.x)} y1={T} y2={h - B} /><line x1={L} x2={W - R} y1={Y(mid.y)} y2={Y(mid.y)} /></g>}
          {diagonal && (() => { const lo = Math.max(dom.x[0], dom.y[0]), hi = Math.min(dom.x[1], dom.y[1]); return hi > lo ? <line x1={X(lo)} y1={Y(lo)} x2={X(hi)} y2={Y(hi)} className="dx-guide" /> : null; })()}
          {corners && [[L + 8, T + 16, 'start'], [W - R - 8, T + 16, 'end'], [L + 8, h - B - 9, 'start'], [W - R - 8, h - B - 9, 'end']].map(([x, y, a], k) => <text key={k} x={x} y={y} textAnchor={a as 'start'} className="dx-corner">{corners[k]}</text>)}
          <text x={(L + W - R) / 2} y={h - 6} textAnchor="middle" className="dx-axn">{xName}</text>
          <text transform={`translate(12 ${(T + h - B) / 2}) rotate(-90)`} textAnchor="middle" className="dx-axn">{yName}</text>
          <g clipPath={`url(#${clip})`}>
            {order.map((d) => {
              const on = picked?.includes(d.k) || hot === d.k;
              return (
                <g key={d.k} className="dx-sdot" style={{ ...tint(d.color), transform: `translate(${X(d.x)}px, ${Y(d.y)}px)` } as CSSProperties} opacity={d.dim && !on ? 0.42 : 1}
                  tabIndex={d.dim && !on ? -1 : 0} role={onPick ? 'button' : 'img'} aria-label={`${d.name}: ${xName} ${fx(d.x)}, ${yName} ${fy(d.y)}`} aria-pressed={onPick ? !!picked?.includes(d.k) : undefined}
                  onPointerEnter={() => setHot(d.k)} onFocus={() => setHot(d.k)} onBlur={() => setHot(null)} onClick={() => { setHot(d.k); onPick?.(d.k); }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick?.(d.k); } }}>
                  {d.crest
                    ? <><circle r={S / 2 + 5} className={on ? 'dx-ring' : 'dx-noring'} /><image href={`/logos/${d.crest}.svg`} x={-S / 2} y={-S / 2} width={S} height={S} /></>
                    : <circle r={on || d.big ? 8 : 5} className="dx-pt" />}
                  {(labels || (picked?.includes(d.k) && !d.crest)) && <text y={d.crest ? S / 2 + 13 : -12} textAnchor="middle" className="dx-lab">{d.name}</text>}
                </g>
              );
            })}
          </g>
        </svg>
        {cur && (
          <Tip at={X(cur.x) / W}>
            <strong>{cur.name}</strong>
            <ul><li>{xName}<b>{fx(cur.x)}</b></li><li>{yName}<b>{fy(cur.y)}</b></li></ul>
            {cur.note && <span>{cur.note}</span>}
          </Tip>
        )}
      </div>
    </div>
  );
}

/** Profile shape: 0-100 on every axis. */
export function Radar({ axes, shapes, name, size = 420 }: { axes: string[]; shapes: { k: string; name: string; color: string; v: (number | null)[] }[]; name: string; size?: number }) {
  const seen = useSeen<SVGSVGElement>();
  const n = axes.length, R = 128, C = 210;
  const p = (i: number, v: number) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [C + Math.cos(a) * R * (v / 100), C + Math.sin(a) * R * (v / 100)] as const; };
  return (
    <svg ref={seen} className="dx-radar" viewBox="0 0 420 420" style={{ maxWidth: size }} role="img" aria-label={`${name}. ${shapes.map((s) => `${s.name}: ${axes.map((a, i) => `${a} ${s.v[i] == null ? DASH : Math.round(s.v[i]!)}`).join(', ')}`).join('. ')}`}>
      {[25, 50, 75, 100].map((r) => <polygon key={r} points={axes.map((_, i) => p(i, r).join()).join(' ')} className="dx-grid" fill="none" />)}
      {axes.map((a, i) => {
        const [x, y] = p(i, 100), [lx, ly] = p(i, 114);
        const words = a.split(' ');
        const lines = words.length > 1 && a.length > 11 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [a];
        const anchor = Math.abs(lx - C) < 14 ? 'middle' : lx > C ? 'start' : 'end';
        return <g key={a}><line x1={C} y1={C} x2={x} y2={y} className="dx-grid" /><text x={lx} y={ly + 4 - (lines.length - 1) * 6} textAnchor={anchor} className="dx-axn">{lines.map((l, k) => <tspan key={k} x={lx} dy={k ? 13 : 0}>{l}</tspan>)}</text></g>;
      })}
      {shapes.map((s) => <polygon key={s.k} points={s.v.map((v, i) => p(i, v ?? 0).join()).join(' ')} className="dx-radar-s" style={tint(s.color)} />)}
      {shapes.map((s) => <g key={s.k} style={tint(s.color)}>{s.v.map((v, i) => v != null && <circle key={i} cx={p(i, v)[0]} cy={p(i, v)[1]} r="4" className="dx-pt" />)}</g>)}
    </svg>
  );
}
