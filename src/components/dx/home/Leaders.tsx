"use client";

import React, { useEffect, useState, type CSSProperties } from "react";
import { fetchPlayersCompare } from "@/lib/data";
import { formatDecimal, formatInt } from "@/lib/format";
import { useSeen, useT } from "@/lib/dx/client";
import { clubName, clubVars } from "@/lib/dx/theme";
import type { ClubInfo, InsightsData } from "@/lib/types";
import { ClubLink, Crest, Roll, Shirt, Tabs } from "../bits";

type Board = "goals" | "assists" | "xg";
// public/data/players-compare starts here; asking for an older file only logs a 404
const FIRST_PLAYER_FILE = "2024-2025";

interface Leader { name: string; club: string; v: number }

/**
 * Player leaders for the chosen season. The season being played comes from the
 * insights file; earlier seasons from their player file, when one was published.
 */
export function Leaders({ season, latest, insights, clubsMap }: {
  season: string;
  latest: string;
  insights: InsightsData | null;
  clubsMap: Record<string, ClubInfo>;
}) {
  const { lang, t } = useT();
  const [tab, setTab] = useState<Board>("goals");
  const [past, setPast] = useState<{ season: string; boards: Partial<Record<Board, Leader[]>> } | null>(null);
  const ref = useSeen<HTMLDivElement>();
  const current = season === latest;

  useEffect(() => {
    if (current || season < FIRST_PLAYER_FILE) return;
    let live = true;
    fetchPlayersCompare(season).then(
      (file) => {
        const top = (f: (p: (typeof file.players)[number]) => number | null | undefined) =>
          file.players
            .map((p) => ({ name: p.name, club: p.clubSlug, v: f(p) ?? 0, min: p.minutes }))
            .filter((p) => p.v > 0)
            .sort((a, b) => b.v - a.v || a.min - b.min)
            .slice(0, 8);
        if (live) setPast({ season, boards: { goals: top((p) => p.goals), assists: top((p) => p.assists), xg: top((p) => p.xg) } });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [season, current]);

  const toLeaders = (list: NonNullable<InsightsData["playerLeaders"]["xg"]> = []) =>
    list.slice(0, 8).map((p) => ({ name: p.name, club: p.clubSlug, v: p.value }));
  const boards: Partial<Record<Board, Leader[]>> = current
    ? insights && insights.season === season
      ? { goals: toLeaders(insights.playerLeaders.scorers), assists: toLeaders(insights.playerLeaders.assists), xg: toLeaders(insights.playerLeaders.xg) }
      : {}
    : past?.season === season ? past.boards : {};
  const keys = (["goals", "assists", "xg"] as const).filter((k) => boards[k]?.length);
  if (!keys.length) return null;
  const at = keys.includes(tab) ? tab : keys[0];
  const list = boards[at]!;
  const top = list[0];
  const label = { goals: t("Goals", "ประตู"), assists: t("Assists", "แอสซิสต์"), xg: "xG" };
  const f = (v: number) => (at === "xg" ? formatDecimal(v) : formatInt(v));

  return (
    <section id="leaders" className="dx-leaders">
      <h2>{t("Leading players", "ดาวเด่นของฤดูกาล")}</h2>
      <Tabs label={t("Leaderboard", "หมวดผู้นำ")} value={at} onChange={setTab} options={keys.map((v) => ({ v, label: label[v] }))} />
      <ClubLink slug={top.club} className="dx-topman" style={clubVars(clubsMap[top.club]?.color)}>
        <Shirt key={`${at}-${top.name}`} color={clubsMap[top.club]?.color ?? "#6f6a76"} name={top.name} num={null} />
        <span className="dx-topman-txt">
          <Roll className="dx-topman-v" value={f(top.v)} />
          <span className="dx-topman-n">{top.name}</span>
          <span>{clubName(clubsMap[top.club], lang)}</span>
        </span>
      </ClubLink>
      <div ref={ref} className="dx-rank">
        <ol key={at} start={2}>
          {list.slice(1).map((p, i) => (
            <li key={`${p.club}-${p.name}`} style={{ ...clubVars(clubsMap[p.club]?.color), "--k": i, "--v": p.v / top.v } as CSSProperties}>
              <ClubLink slug={p.club} className="dx-rank-a">
                <Crest slug={p.club} size={22} />
                <span className="dx-trunc">{p.name}</span>
                <b>{f(p.v)}</b>
                <i className="dx-rank-bar" aria-hidden />
              </ClubLink>
            </li>
          ))}
        </ol>
      </div>
      <p className="dx-note">{t("Players of La Liga clubs. Open a club for its full squad figures.", "นักเตะของสโมสรลาลีกา เปิดหน้าสโมสรเพื่อดูสถิติทั้งทีม")}</p>
    </section>
  );
}
