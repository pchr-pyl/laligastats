"use client";
/** Match story: momentum, events, team statistics, head to head. */

import React, { useState, type CSSProperties } from "react";
import { t as tr } from "@/lib/i18n";
import { formatDateShort, formatDecimal, formatInt, formatPercent } from "@/lib/format";
import { useSeen, useT } from "@/lib/dx/client";
import type { MatchDetailData, MatchStatComparison } from "@/lib/types";
import { Duel, Pills, Split, type DuelRow } from "../kit";
import { GOAL_TYPES, minuteOf, type MatchEvent, type Side } from "./model";

export interface Ctx {
  m: MatchDetailData;
  colors: Record<Side, CSSProperties>;
  hex: Record<Side, string>;
  names: Record<Side, string>;
}

export function Key({ style, children }: { style: CSSProperties; children: React.ReactNode }) {
  return <span className="dx-key" style={style}><i aria-hidden />{children}</span>;
}

/** Momentum by minute with goals and red cards on the same time axis. */
export function Flow({ m, colors, names }: Ctx) {
  const { t } = useT();
  const ref = useSeen<HTMLDivElement>();
  const mom = m.tactical?.momentum ?? [];
  const evs = (m.events ?? []).filter((e) => GOAL_TYPES.includes(e.type) || e.type === "red");
  const minute = (e: MatchEvent) => e.minute + (e.extraMinute ?? 0) / 10;
  if (!mom.length && !evs.length) return null;
  const end = Math.max(90, ...mom.map((x) => x.minute), ...evs.map(minute));
  const peak = Math.max(1, ...mom.map((x) => Math.abs(x.value)));
  let h = 0, a = 0;
  const scored = evs.map((e) => {
    if (GOAL_TYPES.includes(e.type)) {
      // an own goal is listed under the side that benefits from it
      if (e.team === "home") h += 1;
      else a += 1;
    }
    return { e, score: `${h}–${a}` };
  });
  return (
    <section>
      <h2>{t("How it went", "รูปเกม")}</h2>
      <div className="dx-flow" ref={ref} data-flat={!mom.length || undefined}>
        {mom.length > 0 && (
          <div className="dx-flow-bars" aria-hidden>
            {mom.map((x, i) => (
              <i key={`${x.minute}-${i}`} data-side={x.value >= 0 ? "home" : "away"}
                style={{ ...colors[x.value >= 0 ? "home" : "away"], left: `${(x.minute / (end + 1)) * 100}%`, width: `${100 / (end + 1)}%`, "--v": Math.abs(x.value) / peak, "--k": x.minute } as CSSProperties} />
            ))}
          </div>
        )}
        <div className="dx-flow-axis" aria-hidden>
          {[0, 15, 30, 45, 60, 75, 90].map((x) => <span key={x} style={{ left: `${(x / (end + 1)) * 100}%` }}>{x}&apos;</span>)}
        </div>
        <ol className="dx-flow-ev">
          {scored.map(({ e, score }, i) => {
            const x = (minute(e) / (end + 1)) * 100;
            const next = scored.slice(i + 1).find((o) => o.e.team === e.team);
            const room = next ? ((minute(next.e) - minute(e)) / (end + 1)) * 100 : 100;
            const goal = GOAL_TYPES.includes(e.type);
            return (
              <li key={i} data-tight={room < 8 ? "all" : room < 20 ? "name" : undefined} data-side={e.team} data-edge={x > 75 ? "r" : x < 12 ? "l" : undefined} style={{ ...colors[e.team], left: `${x}%` }}>
                <span className={goal ? "dx-ev-goal" : "dx-ev-red"} aria-hidden />
                <span className="dx-ev-t"><b>{goal ? score : t("Red card", "ใบแดง")}</b> <span>{e.player} {minuteOf(e)}</span></span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="dx-tac-cap">
        <Key style={colors.home}>{names.home}</Key><Key style={colors.away}>{names.away}</Key>
        <span>{mom.length ? t("Taller bars mean more pressure in that minute.", "แท่งยิ่งสูงยิ่งกดดันในนาทีนั้น") : t("Minute-by-minute pressure is not available for this match.", "นัดนี้ยังไม่มีข้อมูลความกดดันรายนาที")}</span>
      </p>
    </section>
  );
}

export function Events({ m, colors, names }: Ctx) {
  const { lang, t } = useT();
  const [f, setF] = useState<"all" | "goals" | "cards">("all");
  const list = (m.events ?? []).filter((e) =>
    f === "all" ? true : f === "goals" ? GOAL_TYPES.includes(e.type) : e.type === "yellow" || e.type === "red");
  const word: Record<string, string> = {
    goal: t("Goal", "ประตู"), penalty: t("Penalty scored", "จุดโทษเข้า"), own_goal: t("Own goal", "ทำเข้าประตูตัวเอง"),
    penalty_saved: tr(lang, "match.penaltySaved"), yellow: t("Yellow card", "ใบเหลือง"), red: t("Red card", "ใบแดง"), sub: t("Substitution", "เปลี่ยนตัว"),
  };
  const mark = (type: string) => (GOAL_TYPES.includes(type) ? "goal" : type === "yellow" ? "yellow" : type === "red" ? "red" : "sub");
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t("Match events", "ไทม์ไลน์เหตุการณ์")}</h2>
        <Pills label={t("Show", "แสดง")} value={f} onChange={setF} options={[
          { v: "all", label: t("All", "ทั้งหมด") }, { v: "goals", label: t("Goals", "ประตู") }, { v: "cards", label: t("Cards", "ใบเหลือง/แดง") },
        ]} />
      </div>
      {!list.length ? (
        <p className="dx-none">
          {!(m.events ?? []).length && (m.home.goals ?? 0) + (m.away.goals ?? 0) > 0
            ? t("Detailed match data not available yet", "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้")
            : t("No recorded match events for this filter.", "ไม่มีเหตุการณ์ในหมวดหมู่นี้")}
        </p>
      ) : (
        <ol className="dx-evs">
          {list.map((e, i) => (
            <li key={`${f}${i}`} data-side={e.team} style={{ ...colors[e.team], "--k": Math.min(i, 16) } as CSSProperties}>
              <span className="dx-evs-m">{minuteOf(e)}</span>
              <span className="dx-evs-b">
                <small><i className={`dx-mk-${mark(e.type)}`} aria-hidden />{word[e.type] ?? e.type}<span className="dx-sr">, {names[e.team]}</span></small>
                <span>
                  <b>{e.player}</b>
                  {e.assistOrSub ? (e.type === "sub" ? <> · {t("off", "ออก")} {e.assistOrSub}</> : <> · {t("assist", "แอสซิสต์")} {e.assistOrSub}</>) : null}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function statText(v: number | null | undefined, fmt?: MatchStatComparison["format"]) {
  if (fmt === "percent") return formatPercent(v);
  if (fmt === "decimal") return formatDecimal(v);
  if (fmt === "int") return formatInt(v);
  return v == null ? "—" : Number.isInteger(v) ? formatInt(v) : formatDecimal(v);
}

function group(s: MatchStatComparison): "top" | "shots" | "defence" | "discipline" {
  const k = `${s.key} ${s.labelEn}`.toLowerCase();
  if (/shot|sot|big chance|woodwork|box/.test(k)) return "shots";
  if (/tackle|intercept|clear|save|aerial|duel|block|ppda/.test(k)) return "defence";
  if (/foul|card|yellow|red|offside/.test(k)) return "discipline";
  return "top";
}

/** One comparison per row; each row keeps its own number format. */
export function Versus({ ctx, rows }: { ctx: Ctx; rows: (DuelRow & { fmt?: MatchStatComparison["format"] })[] }) {
  return (
    <Duel
      a={ctx.names.home}
      b={ctx.names.away}
      colors={[ctx.hex.home, ctx.hex.away]}
      rows={rows.map((r) => ({ ...r, show: (v: number) => statText(v, r.fmt) }))}
    />
  );
}

export function TeamStats(ctx: Ctx) {
  const { lang, t } = useT();
  const stats = ctx.m.stats ?? [];
  const groups = [
    ["top", t("Top stats", "สถิติหลัก")], ["shots", t("Shots", "การยิงประตู")],
    ["defence", t("Defence", "เกมรับ")], ["discipline", t("Discipline", "วินัยและฟาวล์")],
  ] as const;
  return (
    <section>
      <h2>{t("Team statistics", "สถิติทีม")}</h2>
      {!stats.length ? (
        <p className="dx-none">{t("Detailed match data not available yet", "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้")}</p>
      ) : (
        <div className="dx-statgroups">
          {groups.map(([key, heading]) => {
            const rows = stats.filter((s) => group(s) === key);
            return (
              <div key={key}>
                <h3>{heading}</h3>
                {rows.length ? (
                  <Versus ctx={ctx} rows={rows.map((s) => ({ k: s.key, l: lang === "th" ? s.labelTh || s.labelEn : s.labelEn, a: s.home, b: s.away, fmt: s.format }))} />
                ) : (
                  <p className="dx-none">{t("No stats in this category.", "ไม่มีข้อมูลในหมวดนี้")}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function Meetings({ m, hex, colors, names }: Ctx) {
  const { lang, t } = useT();
  const h = m.h2h;
  return (
    <section>
      <h2>{t("Head to head", "สถิติพบกัน")}</h2>
      {!h ? (
        <p className="dx-none">{t("Head-to-head history unavailable.", "ยังไม่มีประวัติการพบกันของคู่นี้")}</p>
      ) : (
        <>
          <Split parts={[
            { k: "h", name: names.home, v: h.homeWins, color: hex.home, show: formatInt(h.homeWins) },
            { k: "d", name: t("Draws", "เสมอ"), v: h.draws, color: "var(--drew)", show: formatInt(h.draws) },
            { k: "a", name: names.away, v: h.awayWins, color: hex.away, show: formatInt(h.awayWins) },
          ]} />
          <h3 className="dx-gap">{t("Last 5 meetings", "5 นัดล่าสุดที่พบกัน")}</h3>
          <ul className="dx-met">
            {(h.recent ?? []).slice(0, 5).map((x, i) => {
              const same = x.homeSlug === m.home.slug;
              return (
                <li key={`${x.date}-${i}`} title={x.season}>
                  <time dateTime={x.date}>{formatDateShort(x.date, lang)}</time>
                  <span style={colors[same ? "home" : "away"]}>{same ? names.home : names.away}</span>
                  <b>{formatInt(x.homeGoals)}–{formatInt(x.awayGoals)}</b>
                  <span>{same ? names.away : names.home}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
