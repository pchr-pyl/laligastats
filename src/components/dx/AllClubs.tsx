'use client';

import { useState } from 'react';
import { useT } from '@/lib/dx/client';
import { clubName } from '@/lib/dx/theme';
import type { ClubInfo, StandingsRow } from '@/lib/types';
import { ClubLink, Crest, Tabs } from './bits';
import { formatInt } from '@/lib/format';
import { SearchBox } from './kit';

/** Every La Liga club in the data: this season's first, then the rest. `standings` adds table position. */
export function AllClubs({ clubs, standings, onPick, seasonLabel, season }: {
  clubs: ClubInfo[];
  standings?: StandingsRow[];
  onPick?: () => void;
  /** adds the this-season / all-eras switch */
  seasonLabel?: string;
  season?: string;
}) {
  const { lang, t } = useT();
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<'current' | 'all'>('current');
  const s = q.trim().toLowerCase();
  const row = new Map((standings ?? []).map((r) => [r.slug, r]));
  const inSeason = (c: ClubInfo) => season ? c.seasons?.includes(season) : c.inCurrentSeason;
  const hit = clubs
    .filter((c) => !seasonLabel || mode === 'all' || inSeason(c))
    .filter((c) => !s || [c.name, c.shortName, c.nameTh, c.city, c.stadium, c.slug].some((x) => (x || '').toLowerCase().includes(s)))
    .sort((a, b) => (row.get(a.slug)?.rank ?? 999) - (row.get(b.slug)?.rank ?? 999) || a.name.localeCompare(b.name));
  const now = hit.filter(inSeason), past = hit.filter((c) => !inSeason(c));
  const list = (cs: ClubInfo[]) => (
    <ul className="dx-clubgrid">
      {cs.map((c) => {
        const r = row.get(c.slug);
        const other = lang === 'th' ? c.name : c.nameTh || c.city;
        return (
          <li key={c.slug}>
            <ClubLink slug={c.slug} onClick={onPick}>
              <Crest slug={c.slug} size={30} />
              <span>
                <b>{clubName(c, lang)}</b>
                <small>{other}</small>
                <small>
                  {formatInt(c.seasons?.length)} {t('La Liga seasons', 'ฤดูกาลลาลีกา')}
                  {r
                    ? ` · #${formatInt(r.rank)} · ${formatInt(r.pts)} ${t('pts', 'แต้ม')} · ${formatInt(r.w)}-${formatInt(r.d)}-${formatInt(r.l)}`
                    : ` · ${t('Historical', 'ประวัติศาสตร์')}`}
                </small>
              </span>
            </ClubLink>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="dx-allclubs">
      {seasonLabel && (
        <Tabs
          label={t('Clubs shown', 'สโมสรที่แสดง')}
          value={mode}
          onChange={setMode}
          options={[
            { v: 'current', label: `${t('La Liga', 'ลาลีกา')} ${seasonLabel} (${clubs.filter(inSeason).length})` },
            { v: 'all', label: `${t('All Era', 'ทุกยุคสมัย')} (${clubs.length})` },
          ]}
        />
      )}
      <SearchBox value={q} onChange={setQ} label={t('Find a club', 'ค้นหาสโมสร')} />
      {now.length > 0 && <><h3>{t('In La Liga this season', 'ในลาลีกาฤดูกาลนี้')}</h3>{list(now)}</>}
      {past.length > 0 && <><h3>{t('Other La Liga clubs', 'สโมสรอื่นที่เคยเล่นลาลีกา')}</h3>{list(past)}</>}
      {!hit.length && <p className="dx-none">{t('No club with that name.', 'ไม่พบสโมสรชื่อนี้')}</p>}
    </div>
  );
}
