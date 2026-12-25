'use client';

import type { ReactNode } from 'react';
import { useT } from '@/lib/dx/client';
import { matchColors } from '@/lib/dx/theme';
import { ClubLink, Crest, Roll, Words } from './bits';

export interface BoardTeam {
  /** La Liga club slug; leave out for opponents that have no club page. */
  slug?: string | null;
  name: string;
  logo?: string | null;
  color?: string | null;
  score: number | null;
  note?: string | null;
}
export interface BoardGoal { side: 'home' | 'away'; player: string; min: string }

/** Pitch markings drawn over the two club-colour halves. */
function Markings() {
  return (
    <svg className="dx-marks" viewBox="0 0 1050 680" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="3">
        <path d="M525 -400V1080" />
        <path d="M0 138.5H165V541.5H0M0 248.5H55V431.5H0M165 267A91.5 91.5 0 0 1 165 413" />
        <path d="M1050 138.5H885V541.5H1050M1050 248.5H995V431.5H1050M885 267A91.5 91.5 0 0 0 885 413" />
      </g>
    </svg>
  );
}

function groupGoals(goals: BoardGoal[], side: 'home' | 'away') {
  const out: { player: string; mins: string[] }[] = [];
  for (const g of goals) {
    if (g.side !== side) continue;
    const e = out.find((x) => x.player === g.player);
    if (e) e.mins.push(g.min);
    else out.push({ player: g.player, mins: [g.min] });
  }
  return out;
}

/** `line` is the fact strip under the board; its first entry is set in bold. `centre` replaces the score when unplayed. */
export function Scoreboard({ id, home, away, centre, sub, line, goals = [], level = 2, action, onClubClick }: {
  id: string;
  home: BoardTeam;
  away: BoardTeam;
  centre?: string;
  sub?: string | null;
  line: (string | null | undefined | false)[];
  goals?: BoardGoal[];
  level?: 1 | 2;
  action?: ReactNode;
  onClubClick?: () => void;
}) {
  const { t } = useT();
  const colors = matchColors(home, away);
  const H = level === 1 ? 'h1' : 'h2';
  const played = home.score != null && away.score != null;

  const half = (side: 'home' | 'away', team: BoardTeam) => {
    const won = played && (home.score! - away.score!) * (side === 'home' ? 1 : -1) > 0;
    return (
      <div className={`dx-half dx-half-${side}`} style={colors[side]}>
        <div className="dx-half-in">
          <Crest slug={team.slug} src={team.logo} size={120} className="dx-half-crest" />
          <span className="dx-half-name" data-won={won || undefined}>
            {team.slug ? <ClubLink slug={team.slug} onClick={onClubClick}><Words text={team.name} /></ClubLink> : <Words text={team.name} />}
          </span>
          {team.note && <span className="dx-half-note">{team.note}</span>}
          {goals.length > 0 && (
            <ul className="dx-scorers">
              {groupGoals(goals, side).map((g) => (
                <li key={g.player}><span>{g.player}</span> <b>{g.mins.join(', ')}</b></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="dx-board">
      <H className="dx-sr">{`${home.name} ${played ? `${home.score}–${away.score}` : t('v', 'พบ')} ${away.name}`}</H>
      {/* re-keyed per match so the halves meet on the halfway line again */}
      <div className="dx-field" key={id}>
        {half('home', home)}
        {half('away', away)}
        <Markings />
        <div className="dx-spot">
          {played ? (
            <span className="dx-spot-score" aria-hidden>
              <Roll value={home.score!} /><i>–</i><Roll value={away.score!} />
            </span>
          ) : (
            <span className="dx-spot-score dx-spot-time">{centre ?? '–'}</span>
          )}
          {sub && <span className="dx-spot-pens">{sub}</span>}
        </div>
      </div>
      <div className="dx-board-line">
        <p>{line.filter((x): x is string => !!x).map((x) => <span key={x}>{x}</span>)}</p>
        {action}
      </div>
    </section>
  );
}
