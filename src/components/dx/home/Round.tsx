"use client";

import React, { useEffect, useMemo, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { fetchMatchDetail } from "@/lib/data";
import { t as tr } from "@/lib/i18n";
import { formatBkkDate, formatBkkTime, formatDecimal, formatInt, resolveKickoffDate } from "@/lib/format";
import { useT } from "@/lib/dx/client";
import { clubName, matchColors } from "@/lib/dx/theme";
import type { ClubInfo, LeagueMatchweekData, MatchDetailData, RoundMatchSummary } from "@/lib/types";
import { Crest } from "../bits";
import { Scoreboard, type BoardGoal } from "../Scoreboard";
import { goalsOf } from "../match/model";

const matchesOf = (data: LeagueMatchweekData, mw: number): RoundMatchSummary[] => {
  const snap = data.matchweeks?.[String(mw)]?.matches;
  return snap?.length ? snap : (data.fixtures || []).filter((m) => m.matchweek === mw);
};
const played = (m: RoundMatchSummary) => m.status === "played" && m.homeGoals !== null && m.awayGoals !== null;
const when = (m: RoundMatchSummary) => resolveKickoffDate(m.date, m.timeUtc, m.timeBkk)?.getTime() ?? 0;
const kickoffLabel = (m: RoundMatchSummary) =>
  m.timeBkk ? formatBkkTime(m.timeBkk) : m.timeUtc ? formatBkkTime(`${m.timeUtc} UTC`) : null;

/**
 * Which results and fixtures belong beside a chosen matchweek: a part-played round
 * also shows the previous one, a finished round shows the next one's fixtures.
 */
export function roundFor(data: LeagueMatchweekData, mw: number) {
  const total = data.totalMatchweeks || 38;
  const results = (w: number) => (w >= 1 ? matchesOf(data, w).filter(played).sort((a, b) => when(b) - when(a)) : []);
  const fixtures = (w: number) => matchesOf(data, w).filter((m) => !played(m)).sort((a, b) => when(a) - when(b));
  const done = results(mw), todo = fixtures(mw);
  if (done.length && todo.length) return { resultsMw: mw, results: done, previous: results(mw - 1), fixturesMw: mw, fixtures: todo };
  if (done.length) {
    const next = mw < total ? mw + 1 : mw;
    return { resultsMw: mw, results: done, previous: [], fixturesMw: next, fixtures: next === mw ? [] : fixtures(next) };
  }
  return { resultsMw: mw > 1 ? mw - 1 : mw, results: results(mw - 1), previous: [], fixturesMw: mw, fixtures: todo };
}

type Open = (id: string, ids: string[]) => void;

export function Results({ round, clubsMap, onOpen, bar }: {
  round: ReturnType<typeof roundFor>;
  clubsMap: Record<string, ClubInfo>;
  onOpen: Open;
  bar: ReactNode;
}) {
  const { lang, t } = useT();
  const list = useMemo(() => [...round.results, ...round.previous], [round]);
  const [sel, setSel] = useState<string | null>(null);
  const m = list.find((x) => x.id === sel) ?? list[0];
  const [detail, setDetail] = useState<MatchDetailData | null>(null);
  const ids = list.filter((x) => x.hasDetail === true).map((x) => x.id);
  const goals = round.results.reduce((a, x) => a + (x.homeGoals ?? 0) + (x.awayGoals ?? 0), 0);
  const detailId = m?.hasDetail ? m.id : null;

  useEffect(() => {
    if (!detailId) return;
    let live = true;
    fetchMatchDetail(detailId).then((d) => live && setDetail(d), () => {});
    return () => {
      live = false;
    };
  }, [detailId]);

  const team = (x: RoundMatchSummary, side: "home" | "away") => {
    const slug = side === "home" ? x.homeSlug : x.awaySlug;
    const c = clubsMap[slug];
    return {
      slug: c ? slug : null,
      name: c ? clubName(c, lang) : side === "home" ? x.homeName : x.awayName,
      logo: side === "home" ? x.homeLogo : x.awayLogo,
      color: c?.color,
      score: side === "home" ? x.homeGoals : x.awayGoals,
    };
  };
  const scorers: BoardGoal[] = detail && detail.id === detailId ? goalsOf(detail) : [];

  return (
    <div id="latest-results" className="dx-results scroll-mt-20">
      {m && (
        <Scoreboard
          id={m.id}
          home={team(m, "home")}
          away={team(m, "away")}
          goals={scorers}
          line={[
            `${formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}${kickoffLabel(m) ? ` · ${kickoffLabel(m)} ${lang === "th" ? "น." : "ICT"}` : ""}`,
            t(`Matchweek ${m.matchweek}`, `สัปดาห์ที่ ${m.matchweek}`),
            m.venue,
            m.attendance != null && t(`${formatInt(m.attendance)} in attendance`, `ผู้ชม ${formatInt(m.attendance)} คน`),
            m.fotmobXg && `${tr(lang, "match.fotmobXg")} ${formatDecimal(m.fotmobXg.home)} – ${formatDecimal(m.fotmobXg.away)}`,
          ]}
          action={
            m.hasDetail ? (
              <button type="button" className="dx-btn dx-btn-solid" onClick={() => onOpen(m.id, ids)}>
                {t("Open match", "ดูรายละเอียดนัดนี้")}
              </button>
            ) : (
              <small>{t("No detailed report for this match", "ไม่มีรายงานรายละเอียดสำหรับแมตช์นี้")}</small>
            )
          }
        />
      )}
      <div className="dx-wrap dx-roundhead">
        <h2>{t(`Latest results, matchweek ${round.resultsMw}`, `ผลล่าสุด สัปดาห์ที่ ${round.resultsMw}`)}</h2>
        <p>{formatInt(goals)} {t("goals", "ประตู")}</p>
      </div>
      {list.length ? (
        <div className="dx-rail dx-rail-wide" role="group" aria-label={t(`Matchweek ${round.resultsMw} results`, `ผลการแข่งขันสัปดาห์ที่ ${round.resultsMw}`)}>
          {list.map((x) => {
            const c = matchColors(team(x, "home"), team(x, "away"));
            return (
              <button
                key={x.id}
                type="button"
                className="dx-tile"
                aria-pressed={x.id === m?.id}
                aria-label={`${team(x, "home").name} ${x.homeGoals}–${x.awayGoals} ${team(x, "away").name}, ${t(`matchweek ${x.matchweek}`, `สัปดาห์ที่ ${x.matchweek}`)}`}
                onClick={(e) => {
                  setSel(x.id);
                  e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                }}
              >
                <span className="dx-tile-row">
                  <Crest slug={x.homeSlug} src={x.homeLogo} size={28} />
                  <b>{formatInt(x.homeGoals)}</b>
                  <b>{formatInt(x.awayGoals)}</b>
                  <Crest slug={x.awaySlug} src={x.awayLogo} size={28} />
                </span>
                <span className="dx-tile-meta">
                  {round.previous.length > 0 && `MW${x.matchweek} · `}
                  {formatBkkDate(x.date, lang, x.timeUtc, x.timeBkk)}
                  {kickoffLabel(x) && ` · ${kickoffLabel(x)}`}
                  {x.hasTactical && <Sparkles size={10} aria-label={t("Tactical data available", "มีข้อมูลแท็กติก")} />}
                </span>
                {x.fotmobXg && <span className="dx-tile-meta">xG {formatDecimal(x.fotmobXg.home)} – {formatDecimal(x.fotmobXg.away)}</span>}
                <span className="dx-tile-kit" aria-hidden><i style={c.home} /><i style={c.away} /></span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="dx-wrap dx-none">{t("No completed results for this matchweek yet.", "ยังไม่มีผลการแข่งขันที่จบแล้วในสัปดาห์นี้")}</p>
      )}
      {bar}
    </div>
  );
}

export function Fixtures({ round, clubsMap, onOpen }: {
  round: ReturnType<typeof roundFor>;
  clubsMap: Record<string, ClubInfo>;
  onOpen: Open;
}) {
  const { lang, t } = useT();
  const ids = round.fixtures.filter((x) => x.hasDetail === true).map((x) => x.id);
  const days = new Map<string, RoundMatchSummary[]>();
  for (const m of round.fixtures) {
    const d = formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk);
    days.set(d, [...(days.get(d) ?? []), m]);
  }
  const side = (slug: string, name: string, logo?: string) => (
    <span className="dx-clublabel">
      <Crest slug={slug} src={logo} />
      <span className="dx-trunc">{clubsMap[slug] ? clubName(clubsMap[slug], lang) : name}</span>
    </span>
  );
  return (
    <section id="fixtures" className="dx-next scroll-mt-20">
      <div className="dx-wrap">
        <div className="dx-sechead">
          <h2>{t(`Upcoming fixtures, matchweek ${round.fixturesMw}`, `โปรแกรมแข่งขัน สัปดาห์ที่ ${round.fixturesMw}`)}</h2>
          <p className="dx-note">{t("Bangkok time (ICT)", "เวลาไทย (ICT)")}</p>
        </div>
        {!round.fixtures.length ? (
          <p className="dx-none">{t("No upcoming fixtures remaining for this matchweek.", "ไม่มีโปรแกรมแข่งขันที่ยังไม่แข่งสำหรับสัปดาห์นี้")}</p>
        ) : (
          <div className="dx-days">
            {[...days].map(([day, ms]) => (
              <div key={day}>
                <h3>{day}</h3>
                <ul>
                  {ms.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className="dx-fix"
                        disabled={!m.hasDetail}
                        title={m.hasDetail ? undefined : t("No detailed report for this match", "ไม่มีรายงานรายละเอียดสำหรับแมตช์นี้")}
                        onClick={() => onOpen(m.id, ids)}
                      >
                        <span>{side(m.homeSlug, m.homeName, m.homeLogo)}</span>
                        <b>{kickoffLabel(m) ?? "TBD"}</b>
                        <span>{side(m.awaySlug, m.awayName, m.awayLogo)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
