'use client';

import {
  useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode,
} from 'react';
import { ArrowDownToLine, ChevronDown, Hash, Link2, Maximize2, Minimize2, Search, X } from 'lucide-react';
import { exportVisualToPng } from '@/lib/dx/exportPng';
import { formatCurrencyEur } from '@/lib/format';
import { COMP_ORDER, getCompLabel, type CompGroup } from '@/lib/competitions';
import { useFlip, useQuery, useSeen, useT, writeQuery } from '@/lib/dx/client';
import { clubName, clubVars } from '@/lib/dx/theme';
import type { ClubInfo } from '@/lib/types';
import { Crest, Tabs } from './bits';

export const DASH = '—';
/** Whole numbers stay whole; everything else shows exactly two decimals. */
export const n2 = (v: number | null | undefined, dec = 2) =>
  v == null || !Number.isFinite(v) ? DASH : v.toFixed(dec);
export const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? DASH : Math.round(v).toLocaleString('en-US'));
export const plus = (v: number | null | undefined, dec = 2) => (v == null || !Number.isFinite(v) ? DASH : `${v > 0 ? '+' : ''}${v.toFixed(dec)}`);
export const pc = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? DASH : `${v.toFixed(2)}%`);
export const per = (a: number | null | undefined, b: number | null | undefined) => (a == null || !b ? null : a / b);
export const auto = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? DASH : Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2));

/** Club hex or a CSS colour, exposed as --cx for the current theme. */
export const tint = (c: string): CSSProperties => (c.startsWith('#') ? clubVars(c) : ({ '--cx': c } as CSSProperties));

/* ---------- controls ---------- */

export function Select({ label, value, onChange, options, hideLabel }: {
  label: string; value: string; onChange: (v: string) => void; options: { v: string; label: string }[]; hideLabel?: boolean;
}) {
  return (
    <label className="dx-field-l">
      <span className={hideLabel ? 'dx-sr' : undefined}>{label}</span>
      <select className="dx-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { t } = useT();
  return (
    <span className="dx-search">
      <Search size={16} aria-hidden />
      <input type="search" value={value} aria-label={label} placeholder={label} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" aria-label={t('Clear', 'ล้าง')} onClick={() => onChange('')}><X size={16} aria-hidden /></button>}
    </span>
  );
}

/** A row of options that scrolls sideways when it does not fit. */
export function Pills<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { v: T; label: ReactNode; off?: boolean }[]; onChange: (v: T) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && el) box.scrollLeft = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
  }, [value]);
  return (
    <div className="dx-pills" role="group" aria-label={label} ref={ref}>
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={o.v === value} disabled={o.off} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="dx-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

const GROUPS: CompGroup[] = [...COMP_ORDER];
/** Competition choice shared by the club sections, kept in the address. */
export function useComp(): [CompGroup, (v: CompGroup) => void] {
  const [v, set] = useQuery('comp', 'all');
  return [GROUPS.includes(v as CompGroup) ? (v as CompGroup) : 'all', set];
}
export function CompTabs({ value, onChange, has }: { value: CompGroup; onChange: (v: CompGroup) => void; has?: (g: CompGroup) => boolean }) {
  const { lang, t } = useT();
  return <Tabs label={t('Competition', 'รายการ')} value={value} onChange={onChange} options={GROUPS.map((v) => ({ v, label: getCompLabel(v, lang, true), off: v !== value && has ? !has(v) : false }))} />;
}
/** Totals or per-match, kept in the address. */
export function useRate(): [boolean, (v: boolean) => void] {
  const [v, set] = useQuery('per', '');
  return [v === '1', (x) => set(x ? '1' : '')];
}
export function RateTabs({ per: on, onChange, unit }: { per: boolean; onChange: (v: boolean) => void; unit?: string }) {
  const { t } = useT();
  return (
    <Tabs label={t('Values', 'ค่าที่แสดง')} value={on ? 'per' : 'sum'} onChange={(v) => onChange(v === 'per')}
      options={[{ v: 'sum', label: t('Totals', 'ยอดรวม') }, { v: 'per', label: unit ?? t('Per match', 'ต่อนัด') }]} />
  );
}

export function ShareButton() {
  const { t } = useT();
  const [done, setDone] = useState<'ok' | 'bad' | null>(null);
  return (
    <button
      type="button" className="dx-btn dx-share"
      onClick={() => {
        const url = window.location.href;
        const ok = () => { setDone('ok'); setTimeout(() => setDone(null), 2200); };
        const touch = window.matchMedia('(pointer: coarse)').matches;
        if (touch && navigator.share) navigator.share({ url, title: document.title }).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, () => setDone('bad'));
        else setDone('bad');
      }}
    >
      <Link2 size={17} aria-hidden />
      <span aria-live="polite">
        {done === 'ok' ? t('Link copied', 'คัดลอกลิงก์แล้ว') : done === 'bad' ? t('Copy the address above', 'คัดลอกจากแถบที่อยู่') : t('Share this view', 'แชร์หน้านี้')}
      </span>
    </button>
  );
}

/** Crest buttons for choosing one or several clubs. */
export function ClubPicker({ clubs, picked, onToggle, label, max }: {
  clubs: ClubInfo[]; picked: string[]; onToggle: (slug: string) => void; label: string; max?: number;
}) {
  const { lang } = useT();
  const full = max != null && picked.length >= max;
  return (
    <div className="dx-picker" role="group" aria-label={label}>
      {clubs.map((c) => {
        const on = picked.includes(c.slug);
        return (
          <button key={c.slug} type="button" aria-pressed={on} disabled={!on && full && max !== 1} title={clubName(c, lang)} aria-label={clubName(c, lang)} onClick={() => onToggle(c.slug)} style={clubVars(c.color)}>
            <Crest slug={c.slug} size={28} />
          </button>
        );
      })}
    </div>
  );
}

/** One club from a native list; clubs outside the chosen season come second. */
export function ClubSelect({ clubs, value, onChange, label, season }: { clubs: ClubInfo[]; value: string; onChange: (v: string) => void; label: string; season?: string }) {
  const { lang, t } = useT();
  const now = season ? clubs.filter((c) => c.seasons.includes(season)) : clubs;
  const rest = season ? clubs.filter((c) => !c.seasons.includes(season)) : [];
  const opt = (c: ClubInfo) => <option key={c.slug} value={c.slug}>{clubName(c, lang)}</option>;
  return (
    <label className="dx-field-l">
      <span>{label}</span>
      <select className="dx-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {rest.length ? <><optgroup label={t('In the league', 'อยู่ในลีก')}>{now.map(opt)}</optgroup><optgroup label={t('Other seasons', 'ฤดูกาลอื่น')}>{rest.map(opt)}</optgroup></> : now.map(opt)}
      </select>
    </label>
  );
}

/* ---------- numbers ---------- */

export interface Fact { l: ReactNode; v: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' }
/** A ruled line of headline figures. */
export function Figures({ items }: { items: (Fact | null | false | undefined)[] }) {
  return (
    <dl className="dx-figs">
      {items.filter((x): x is Fact => !!x).map((x, i) => (
        <div key={i}><dt>{x.l}</dt><dd>{x.v}</dd>{x.sub != null && <dd className="dx-figs-sub" data-tone={x.tone}>{x.sub}</dd>}</div>
      ))}
    </dl>
  );
}

/* ---------- frame around a chart or a table ---------- */

export function Figure({ title, lede, file, legend, children, labels: canLabel, level = 3, tools = true, side }: {
  title: ReactNode; lede?: ReactNode; file: string; legend?: { label: string; color: string }[];
  children: ReactNode | ((labels: boolean) => ReactNode); labels?: boolean; level?: 2 | 3; tools?: boolean; side?: ReactNode;
}) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const [labels, setLabels] = useState(false);
  const [full, setFull] = useState(false);
  const [note, setNote] = useState('');
  const H = level === 2 ? 'h2' : 'h3';
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    document.addEventListener('keydown', key);
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = old;
    };
  }, [full]);
  const save = async () => {
    setNote(t('Saving image', 'กำลังบันทึกรูป'));
    const ok = await exportVisualToPng(box.current, { filename: `laligastats-${file}`, title: root.current?.querySelector('h2,h3')?.textContent ?? file, legend }).catch(() => false);
    setNote(ok ? t('Image saved', 'บันทึกรูปแล้ว') : t('Could not save the image', 'บันทึกรูปไม่ได้'));
    setTimeout(() => setNote(''), 2500);
  };
  return (
    <section className="dx-figure" ref={root} data-full={full || undefined} {...(full ? { role: 'dialog', 'aria-modal': true } : {})}>
      <div className="dx-figure-h">
        <H>{title}</H>
        {side}
        {tools && (
          <span className="dx-figure-t">
            <span className="dx-figure-n" role="status">{note}</span>
            {canLabel && <button type="button" aria-pressed={labels} title={t('Show values', 'แสดงตัวเลข')} aria-label={t('Show values', 'แสดงตัวเลข')} onClick={() => setLabels(!labels)}><Hash size={16} aria-hidden /></button>}
            <button type="button" title={t('Save as image', 'บันทึกเป็นรูป')} aria-label={t('Save as image', 'บันทึกเป็นรูป')} onClick={save}><ArrowDownToLine size={16} aria-hidden /></button>
            <button type="button" aria-pressed={full} title={full ? t('Close full screen', 'ออกจากเต็มจอ') : t('Full screen', 'เต็มจอ')} aria-label={full ? t('Close full screen', 'ออกจากเต็มจอ') : t('Full screen', 'เต็มจอ')} onClick={() => setFull(!full)}>
              {full ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}
            </button>
          </span>
        )}
      </div>
      {lede && <p className="dx-lede">{lede}</p>}
      <div className="dx-figure-b" ref={box}>{typeof children === 'function' ? children(labels) : children}</div>
    </section>
  );
}

/* ---------- table ---------- */

export interface Col<R> {
  k: string;
  h: string;
  full?: string;
  v: (r: R) => number | string | null | undefined;
  f?: (r: R) => ReactNode;
  /** a low value is good: first click sorts ascending */
  low?: boolean;
  dec?: number;
  suf?: string;
  sign?: boolean;
  left?: boolean;
  /** mark the best value of the column */
  best?: boolean;
  /** shade the column from worst to best */
  heat?: boolean;
  /** hidden below 760px */
  wide?: boolean;
}
type Sort = { k: string; dir: 1 | -1 } | null;

export function DataTable<R>({ rows, cols, id, head, name, initial = null, expand, total, limit, rowStyle, rowAttr, sortKey, onSort, empty, newest }: {
  rows: R[]; cols: Col<R>[]; id: (r: R) => string; head: string; name: (r: R) => ReactNode;
  initial?: Sort; expand?: (r: R) => ReactNode; total?: { name: ReactNode; cells: Record<string, ReactNode> }[];
  limit?: number; rowStyle?: (r: R) => CSSProperties | undefined; rowAttr?: (r: R) => Record<string, string | undefined>;
  sortKey?: Sort; onSort?: (s: Sort) => void; empty?: ReactNode;
  /** without a sort, show the last row first */
  newest?: boolean;
}) {
  const { t } = useT();
  const [own, setOwn] = useState<Sort>(initial);
  const sort = sortKey !== undefined ? sortKey : own;
  const setSort = onSort ?? setOwn;
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  const [over, setOver] = useState(false);

  const list = useMemo(() => {
    const c = sort && cols.find((x) => x.k === sort.k);
    if (!c) return newest ? [...rows].reverse() : rows;
    return [...rows].sort((a, b) => {
      const x = c.v(a), y = c.v(b);
      if (x == null || x === '') return y == null || y === '' ? 0 : 1;
      if (y == null || y === '') return -1;
      return (typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y) * -sort.dir;
    });
  }, [rows, cols, sort, newest]);
  const shown = limit && !all ? list.slice(0, limit) : list;
  const body = useFlip<HTMLTableSectionElement>(shown);
  const range = useMemo(() => {
    const m: Record<string, [number, number]> = {};
    for (const c of cols) {
      if (!c.best && !c.heat) continue;
      const vs = rows.map(c.v).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
      if (vs.length > 1) m[c.k] = [Math.min(...vs), Math.max(...vs)];
    }
    return m;
  }, [rows, cols]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setOver(el.scrollWidth > el.clientWidth + 2));
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  if (!rows.length) return <p className="dx-none">{empty ?? t('Nothing matches these filters.', 'ไม่มีข้อมูลตามตัวกรองนี้')}</p>;
  const cell = (c: Col<R>, r: R) => {
    if (c.f) return c.f(r);
    const v = c.v(r);
    if (v == null || v === '') return DASH;
    if (typeof v === 'string') return v;
    const s = c.dec != null ? (c.sign ? plus(v, c.dec) : n2(v, c.dec)) : c.sign && v > 0 ? `+${auto(v)}` : auto(v);
    return s + (c.suf ?? '');
  };
  return (
    <>
      <div className="dx-scroll" ref={wrap} tabIndex={over ? 0 : undefined} role={over ? 'region' : undefined} aria-label={over ? t('Table, scrolls sideways', 'ตาราง เลื่อนซ้ายขวาได้') : undefined} style={fit ? ({ '--zoom': fit } as CSSProperties) : undefined}>
        <table className="dx-dt">
          <thead>
            <tr>
              <th scope="col" className="dx-dt-n">{head}</th>
              {cols.map((c) => {
                const on = sort?.k === c.k;
                const first: 1 | -1 = c.low || c.left ? -1 : 1;
                return (
                  <th key={c.k} scope="col" className={`${c.left ? 'dx-left' : ''} ${c.wide ? 'dx-wide' : ''}`} aria-sort={on ? (sort.dir === 1 ? 'descending' : 'ascending') : undefined}>
                    <button type="button" title={c.full ?? c.h} aria-label={c.full ?? c.h} data-on={on || undefined} onClick={() => setSort(!on ? { k: c.k, dir: first } : sort.dir === first ? { k: c.k, dir: -first as 1 | -1 } : initial?.k === c.k ? { k: c.k, dir: first } : initial)}>{c.h}</button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody ref={body}>
            {shown.map((r) => {
              const key = id(r);
              const isOpen = open === key;
              return [
                <tr key={key} data-flip={key} style={rowStyle?.(r)} data-open={isOpen || undefined} {...rowAttr?.(r)}>
                  <th scope="row" className="dx-dt-n">
                    {expand
                      ? <button type="button" className="dx-dt-x" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}><ChevronDown size={15} aria-hidden />{name(r)}</button>
                      : name(r)}
                  </th>
                  {cols.map((c) => {
                    const v = c.v(r);
                    const g = range[c.k];
                    let p: number | null = null;
                    if (g && typeof v === 'number' && g[1] > g[0]) p = c.low ? (g[1] - v) / (g[1] - g[0]) : (v - g[0]) / (g[1] - g[0]);
                    return (
                      <td key={c.k} className={`${c.left ? 'dx-left' : ''} ${c.wide ? 'dx-wide' : ''}`} data-best={(c.best && p === 1) || undefined}
                        data-heat={c.heat && p != null ? (p >= 0.5 ? 'hi' : 'lo') : undefined}
                        style={c.heat && p != null ? ({ '--h': `${Math.round(Math.abs(p - 0.5) * 120)}%` } as CSSProperties) : undefined}>
                        {cell(c, r)}
                      </td>
                    );
                  })}
                </tr>,
                isOpen && expand && <tr key={`${key}-x`} className="dx-dt-more"><td colSpan={cols.length + 1}><div>{expand(r)}</div></td></tr>,
              ];
            })}
          </tbody>
          {total && total.length > 0 && (
            <tfoot>
              {total.map((x, i) => (
                <tr key={i}><th scope="row" className="dx-dt-n">{x.name}</th>{cols.map((c) => <td key={c.k} className={`${c.left ? 'dx-left' : ''} ${c.wide ? 'dx-wide' : ''}`}>{x.cells[c.k] ?? ''}</td>)}</tr>
              ))}
            </tfoot>
          )}
        </table>
      </div>
      <div className="dx-dt-foot">
        {limit != null && list.length > limit && (
          <button type="button" className="dx-btn" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? t(`Show the first ${limit}`, `แสดง ${limit} แถวแรก`) : t(`Show all ${list.length}`, `แสดงทั้งหมด ${list.length} แถว`)}
          </button>
        )}
        {(over || fit) && (
          <button type="button" className="dx-btn" aria-pressed={!!fit} onClick={() => {
            const el = wrap.current!;
            setFit(fit ? null : Math.max(0.35, el.clientWidth / el.scrollWidth));
          }}>
            {fit ? t('Full size', 'ขนาดปกติ') : t('Fit to width', 'ย่อให้พอดีจอ')}
          </button>
        )}
      </div>
    </>
  );
}

/* ---------- bars ---------- */

export interface Bar { k: string; name: ReactNode; v: number | null; color: string; show?: ReactNode; sub?: ReactNode; mark?: number }
/** Horizontal bars; negative values grow to the left of a shared zero line. */
export function HBars({ items, max, wide }: { items: Bar[]; max?: number; wide?: boolean }) {
  const seen = useSeen<HTMLDivElement>();
  const flip = useFlip<HTMLUListElement>(items);
  const vs = items.map((x) => x.v ?? 0);
  const hi = max ?? Math.max(0.0001, ...vs), lo = Math.min(0, ...vs);
  const span = hi - lo || 1;
  return (
    <div className="dx-hbars-w" ref={seen}><ul className="dx-hbars" ref={flip} data-wide={wide || undefined}>
      {items.map((x, i) => {
        const v = x.v ?? 0;
        return (
          <li key={x.k} data-flip={x.k} style={{ ...tint(x.color), '--k': Math.min(i, 24) } as CSSProperties}>
            <span className="dx-hbars-n">{x.name}{x.sub && <small>{x.sub}</small>}</span>
            <span className="dx-hbars-t" aria-hidden>
              <i data-neg={v < 0 || undefined} style={{ left: `${((v < 0 ? v - lo : -lo) / span) * 100}%`, width: `${(Math.abs(v) / span) * 100}%` }} />
              {x.mark != null && <em style={{ left: `${((x.mark - lo) / span) * 100}%` }} />}
            </span>
            <b>{x.show ?? auto(x.v)}</b>
          </li>
        );
      })}
    </ul></div>
  );
}

/** Parts of a whole on one bar. */
export function Split({ parts }: { parts: { k: string; name: string; v: number; color: string; show?: string }[] }) {
  const ref = useSeen<HTMLDivElement>();
  const sum = parts.reduce((a, p) => a + p.v, 0) || 1;
  return (
    <div className="dx-split" ref={ref}>
      <div className="dx-split-b" aria-hidden>{parts.map((p) => p.v > 0 && <i key={p.k} style={{ ...tint(p.color), flexGrow: p.v / sum }} />)}</div>
      <ul>{parts.map((p) => <li key={p.k} style={tint(p.color)}><i aria-hidden />{p.name} <b>{p.show ?? p.v}</b> <small>{((p.v / sum) * 100).toFixed(2)}%</small></li>)}</ul>
    </div>
  );
}

export function Skeleton({ label, h = 320 }: { label?: string; h?: number }) {
  const { t } = useT();
  return <div className="dx-load" aria-busy="true" style={{ minHeight: h }}><span>{label ?? t('Loading data', 'กำลังโหลดข้อมูล')}</span></div>;
}
export function Missing({ children }: { children: ReactNode }) {
  return <p className="dx-none">{children}</p>;
}
export function Reset({ keys, show }: { keys: string[]; show: boolean }) {
  const { t } = useT();
  if (!show) return null;
  return <button type="button" className="dx-btn" onClick={() => writeQuery(Object.fromEntries(keys.map((k) => [k, null])))}>{t('Clear filters', 'ล้างตัวกรอง')}</button>;
}

/* ---------- two sides ---------- */

export interface DuelRow { k: string; l: ReactNode; a: number | null; b: number | null; show?: (v: number) => string; low?: boolean; sub?: ReactNode }
/** Two values per row with bars growing from the middle. The better side is set in heavier type. */
export function Duel({ rows, a, b, colors }: { rows: DuelRow[]; a: ReactNode; b: ReactNode; colors: [string, string] }) {
  const seen = useSeen<HTMLTableSectionElement>();
  return (
    <table className="dx-duel">
      <thead><tr><th scope="col">{a}</th><td /><th scope="col">{b}</th></tr></thead>
      <tbody ref={seen}>
        {rows.map((r, i) => {
          const top = Math.max(Math.abs(r.a ?? 0), Math.abs(r.b ?? 0)) || 1;
          const s = (v: number | null) => (v == null ? DASH : r.show ? r.show(v) : auto(v));
          const lead = r.a == null || r.b == null || r.a === r.b ? 0 : (r.low ? r.a < r.b : r.a > r.b) ? 1 : 2;
          return (
            <tr key={r.k}>
              <td data-lead={lead === 1 || undefined}>{s(r.a)}</td>
              <th scope="row">
                {r.l}{r.sub && <small>{r.sub}</small>}
                <span className="dx-duel-bar" aria-hidden style={{ '--k': i } as CSSProperties}>
                  <i style={{ ...tint(colors[0]), '--v': Math.abs(r.a ?? 0) / top } as CSSProperties} /><i style={{ ...tint(colors[1]), '--v': Math.abs(r.b ?? 0) / top } as CSSProperties} />
                </span>
              </th>
              <td data-lead={lead === 2 || undefined}>{s(r.b)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
export const duelScore = (rows: DuelRow[]) => rows.reduce((s, r) => {
  if (r.a == null || r.b == null || r.a === r.b) return s;
  const left = r.low ? r.a < r.b : r.a > r.b;
  return { a: s.a + +left, b: s.b + +!left, n: s.n + 1 };
}, { a: 0, b: 0, n: 0 });
/** Euros, short: €240K or €12.50M. */
export const eur = formatCurrencyEur;
