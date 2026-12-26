'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { Fragment, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { useT } from '@/lib/dx/client';
import { clubName, clubVars } from '@/lib/dx/theme';
import type { ClubInfo } from '@/lib/types';

/** `slug` picks the club's own crest file; `src` wins for clubs outside La Liga. A crest that fails to load falls back to the neutral placeholder. */
export function Crest({ slug, src, size = 24, className = '' }: { slug?: string | null; src?: string | null; size?: number; className?: string }) {
  const url = src || (slug ? `/logos/${slug}.svg` : null);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return <span className={`dx-nocrest ${className}`} style={{ width: size, height: size }} aria-hidden />;
  return <img src={url} width={size} height={size} alt="" aria-hidden onError={() => setFailed(url)} className={`dx-crest ${className}`} style={{ width: size, height: size }} />;
}

/** Breaks only between words; Thai would otherwise wrap inside a club name. */
export const Words = ({ text }: { text: string }) =>
  text.split(' ').map((w, i) => <Fragment key={i}>{i > 0 && ' '}<span className="dx-nw">{w}</span></Fragment>);

export function ClubLabel({ club, size = 24, short = false }: { club: ClubInfo | undefined; size?: number; short?: boolean }) {
  const { lang } = useT();
  return (
    <span className="dx-clublabel">
      <Crest slug={club?.slug} size={size} />
      <span className="dx-trunc">{clubName(club, lang, short)}</span>
    </span>
  );
}

export const matchHref = (id: string) => `/match/?id=${encodeURIComponent(id)}`;

type LinkRest = { children: ReactNode; className?: string; style?: CSSProperties; title?: string; 'aria-label'?: string; 'aria-current'?: 'page'; onClick?: () => void };
export const MatchLink = ({ id, ...rest }: { id: string } & LinkRest) => <Link href={matchHref(id)} {...rest} />;
export const ClubLink = ({ slug, ...rest }: { slug: string } & LinkRest) => <Link prefetch={false} href={`/${slug}/`} {...rest} />;

/** Segmented control: the pill slides under the active option. */
export function Tabs<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { v: T; label: ReactNode; off?: boolean }[]; onChange: (v: T) => void;
}) {
  const i = Math.max(0, options.findIndex((o) => o.v === value));
  return (
    <div className="dx-tabs" role="group" aria-label={label} style={{ '--n': options.length, '--i': i } as CSSProperties}>
      <span className="dx-tabs-pill" aria-hidden />
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={o.v === value} disabled={o.off} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Scoreboard number: digits roll in; the plain value is what assistive tech reads. */
export function Roll({ value, className = '' }: { value: string | number; className?: string }) {
  const s = String(value);
  return (
    <span className={`dx-roll ${className}`}>
      <span className="dx-sr">{s}</span>
      <span aria-hidden key={s} className="dx-roll-in">
        {[...s].map((ch, i) => (
          <span key={i} style={{ '--k': i } as CSSProperties}>{ch}</span>
        ))}
      </span>
    </span>
  );
}

export const shirtName = (name: string) => {
  const p = name.trim().split(/\s+/);
  return p.length > 1 ? p.slice(1).join(' ') : p[0];
};

/** The back of a shirt: name and number printed on the club colour. */
export function Shirt({ color, name, num, className = '' }: { color: string; name: string; num: number | null; className?: string }) {
  const id = useId();
  const last = shirtName(name);
  return (
    <svg viewBox="0 0 200 210" className={`dx-shirt ${className}`} style={clubVars(color)} aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d="M72 8 C82 22 118 22 128 8 L160 20 L196 66 L166 88 L154 74 L154 204 L46 204 L46 74 L34 88 L4 66 L40 20 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="200" height="210" fill="var(--c)" />
        <path d="M46 74 L40 20 M154 74 L160 20" stroke="var(--ci)" strokeOpacity=".22" strokeWidth="2" fill="none" />
        <path d="M72 8 C82 22 118 22 128 8" stroke="var(--ci)" strokeOpacity=".55" strokeWidth="7" fill="none" />
        <path d="M4 66 L34 88 M196 66 L166 88" stroke="var(--ci)" strokeOpacity=".55" strokeWidth="7" />
      </g>
      <text x="100" y="62" textAnchor="middle" className="dx-shirt-name" fill="var(--ci)" {...(last.length > 9 ? { textLength: 98, lengthAdjust: 'spacingAndGlyphs' as const } : {})}>
        {last}
      </text>
      <text x="100" y="164" textAnchor="middle" className="dx-shirt-num" fill="var(--ci)">{num ?? ''}</text>
    </svg>
  );
}

export function ResultMark({ r }: { r: string }) {
  const { t } = useT();
  const label = r === 'W' ? t('Won', 'ชนะ') : r === 'D' ? t('Drew', 'เสมอ') : t('Lost', 'แพ้');
  return <span className={`dx-res dx-res-${r}`} title={label}><span className="dx-sr">{label}</span><span aria-hidden>{r === 'W' ? t('W', 'ช') : r === 'D' ? t('D', 'ส') : t('L', 'พ')}</span></span>;
}

export function Notice({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="dx-notice" role="status">
      <strong>{title}</strong>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}
