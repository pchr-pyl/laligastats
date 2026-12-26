"use client";
/** Line-ups, passing and shots, drawn on the pitch. */

import React, { useState, type CSSProperties } from "react";
import { t as tr } from "@/lib/i18n";
import { formatDecimal, formatInt, formatPercent, isSafeExternalUrl } from "@/lib/format";
import { useMedia, useT } from "@/lib/dx/client";
import type { MatchLineupPlayer, MatchShotEvent, PassDistributionTeam, PassNetworkEdge, PassNetworkNode } from "@/lib/types";
import { Tabs } from "../bits";
import { ManagerPortrait } from "@/components/ManagerPortrait";
import { Key, Versus, type Ctx } from "./parts";
import { placeLineup, surname, type MatchPlayer, type Side } from "./model";

const SIDES: Side[] = ["home", "away"];

function Lines({ portrait }: { portrait: boolean }) {
  return (
    <svg className="dx-pitch-lines" viewBox={portrait ? "0 0 680 1050" : "0 0 1050 680"} aria-hidden>
      <g transform={portrait ? "rotate(-90) translate(-1050 0)" : undefined} fill="none" stroke="currentColor" strokeWidth="2.5">
        <rect x="1.5" y="1.5" width="1047" height="677" />
        <path d="M525 0V680M0 138.5H165V541.5H0M0 248.5H55V431.5H0M165 267A91.5 91.5 0 0 1 165 413M1050 138.5H885V541.5H1050M1050 248.5H995V431.5H1050M885 267A91.5 91.5 0 0 0 885 413" />
        <circle cx="525" cy="340" r="91.5" />
      </g>
    </svg>
  );
}

/** Full-pitch point (home attacks right) to screen; portrait turns it so home attacks up. Kept off the edges. */
const at = (x: number, y: number, portrait: boolean) => {
  const [a, b] = portrait ? [y, 100 - x] : [x, y];
  return { "--x": 6 + a * 0.88, "--y": 5 + b * 0.88 } as CSSProperties;
};

/* ---------- line-ups ---------- */

export function Lineups({ m, colors, names }: Ctx) {
  const { lang, t } = useT();
  const portrait = useMedia("(max-width: 700px)");
  const none = !m.home.lineup?.length && !m.away.lineup?.length;
  const badges = (p: MatchLineupPlayer) => (
    <span className="dx-marks-m">
      {(p.goals ?? 0) > 0 && <><i className="dx-mk-goal" aria-hidden>{p.goals}</i><span className="dx-sr">{t(`${p.goals} goals`, `${p.goals} ประตู`)}</span></>}
      {p.yellowCard && <><i className="dx-mk-yellow" aria-hidden /><span className="dx-sr">{t("Yellow card", "ใบเหลือง")}</span></>}
      {p.redCard && <><i className="dx-mk-red" aria-hidden /><span className="dx-sr">{t("Red card", "ใบแดง")}</span></>}
      {p.subbedOutMin ? <em>↓{p.subbedOutMin}&apos;</em> : null}
      {p.subbedInMin ? <em>↑{p.subbedInMin}&apos;</em> : null}
    </span>
  );
  return (
    <section>
      <h2>{t("Line-ups", "รายชื่อผู้เล่น")}</h2>
      {none ? (
        <p className="dx-none">{t("Detailed match data not available yet", "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้")}</p>
      ) : (
        <div className="dx-pitch" data-portrait={portrait || undefined}>
          <Lines portrait={portrait} />
          {SIDES.flatMap((s) =>
            placeLineup(m[s].lineup ?? [], m[s].formation, s).map((p, i) => (
              <span key={`${s}-${p.name}-${i}`} className="dx-man" style={{ ...colors[s], ...at(p.px, p.py, portrait), "--s": 1 } as CSSProperties}>
                <b>{p.number ?? i + 1}</b>
                <small>{surname(p.name)}</small>
                {badges(p)}
              </span>
            )))}
        </div>
      )}
      <div className="dx-two">
        {SIDES.map((s) => (
          <div key={s} style={colors[s]} className="dx-team">
            <h3><Key style={colors[s]}>{names[s]}</Key></h3>
            {m[s].manager ? (
              <div className="dx-manager">
                <ManagerPortrait name={m[s].manager} lang={lang} />
                <div><p className="dx-note">{t("Manager", "โค้ช")}</p><strong>{m[s].manager}</strong>{m[s].formation && <p className="dx-note">{m[s].formation}</p>}</div>
              </div>
            ) : m[s].formation ? <p className="dx-note">{m[s].formation}</p> : null}
            {!m[s].lineup?.length && !m[s].bench?.length ? (
              <p className="dx-none">{t("Lineup details unavailable.", "ยังไม่มีรายชื่อผู้เล่น")}</p>
            ) : (
              ([[t("Starting XI", "ตัวจริง"), m[s].lineup], [t("Bench", "ตัวสำรอง"), m[s].bench]] as const).map(([heading, list]) =>
                list?.length ? (
                  <React.Fragment key={heading}>
                    <h4>{heading}</h4>
                    <ul className="dx-men">
                      {list.map((p, i) => (
                        <li key={`${p.name}-${i}`}>
                          <span className="dx-num">{p.number ?? "—"}</span>
                          <span className="dx-list-main">
                            <b>{p.name}</b>
                            <small>{p.position}</small>
                          </span>
                          {badges(p)}
                          {typeof p.rating === "number" && <span className="dx-rating">{formatDecimal(p.rating)}</span>}
                        </li>
                      ))}
                    </ul>
                  </React.Fragment>
                ) : null)
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- passing ---------- */

type Overlay = "passNetwork" | "defensive" | "territory";

function Distribution({ name, team }: { name: string; team: PassDistributionTeam }) {
  const { lang } = useT();
  const counts = new Map(team.edges.map((e) => [`${e.from}:${e.to}`, e.count]));
  const max = Math.max(1, ...team.edges.map((e) => e.count));
  return (
    <div>
      <h3>{name}</h3>
      <div className="dx-scroll" role="region" tabIndex={0} aria-label={tr(lang, "match.passingDistribution", { team: name })}>
        <table className="dx-matrix">
          <thead>
            <tr>
              <th scope="col">{tr(lang, "match.passingFromTo")}</th>
              {team.nodes.map((n) => <th key={n.id} scope="col" title={n.name}><span className="dx-sr">{n.name} </span>{formatInt(n.number)}</th>)}
            </tr>
          </thead>
          <tbody>
            {team.nodes.map((from) => (
              <tr key={from.id}>
                <th scope="row">{formatInt(from.number)} {from.name}</th>
                {team.nodes.map((to) => {
                  const n = counts.get(`${from.id}:${to.id}`) ?? 0;
                  return (
                    <td key={to.id} style={n ? { backgroundColor: `color-mix(in srgb, var(--cl-zone) ${(n / max) * 28 + 5}%, transparent)` } : undefined}>
                      {from.id === to.id ? "—" : formatInt(n)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {team.unpairedPasses > 0 && <p className="dx-note">{tr(lang, "match.passingUnpaired", { count: formatInt(team.unpairedPasses) })}</p>}
    </div>
  );
}

function Network({ name, color, nodes, edges, overlay, zones, flip }: {
  name: string;
  color: CSSProperties;
  nodes: PassNetworkNode[];
  edges: PassNetworkEdge[];
  overlay: Overlay;
  zones?: number[] | null;
  flip: boolean;
}) {
  const { t } = useT();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const maxPasses = Math.max(1, ...nodes.map((n) => n.passes || 1));
  const maxEdge = Math.max(1, ...edges.map((e) => e.count || 1));
  // Provider zones are rows = left/centre/right flank by def/mid/att third, seen from the
  // team; without them the grid falls back to where the passers stood.
  const grid = Array.from({ length: 9 }, () => ({ level: 0, pct: null as number | null }));
  if (overlay !== "passNetwork") {
    if (zones?.length === 9) {
      const peak = Math.max(0.01, ...zones);
      for (let flank = 0; flank < 3; flank += 1)
        for (let third = 0; third < 3; third += 1) {
          const v = zones[flank * 3 + third] || 0;
          grid[(flip ? 2 - flank : flank) * 3 + (flip ? 2 - third : third)] = { level: v / peak, pct: v };
        }
    } else {
      const sum = Array.from({ length: 9 }, () => 0);
      const cell = (v: number) => Math.min(2, Math.max(0, Math.floor((v / 100) * 3)));
      for (const n of nodes) sum[cell(n.y) * 3 + cell(n.x)] += n.passes || 1;
      const peak = Math.max(1, ...sum);
      sum.forEach((v, i) => (grid[i] = { level: v / peak, pct: null }));
    }
  }
  const x = (v: number) => 6 + v * 0.88, y = (v: number) => 5 + v * 0.88;
  return (
    <div style={color}>
      <h3><Key style={color}>{name}</Key></h3>
      <div className="dx-pitch">
        <Lines portrait={false} />
        {overlay !== "passNetwork" && (
          <div className="dx-zones">
            {grid.map((c, i) => (
              <span key={i} style={{ backgroundColor: `color-mix(in srgb, var(--cx) ${8 + c.level * 45}%, transparent)` }}>
                {c.pct != null && <b>{formatPercent(c.pct)}</b>}
              </span>
            ))}
          </div>
        )}
        {overlay === "passNetwork" && (
          <svg className="dx-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {edges.map((e, i) => {
              const a = byId.get(e.from), b = byId.get(e.to);
              return a && b ? (
                <line key={i} x1={x(a.x)} y1={y(a.y)} x2={x(b.x)} y2={y(b.y)} strokeWidth={1 + (e.count / maxEdge) * 6} strokeOpacity={0.2 + (e.count / maxEdge) * 0.6} />
              ) : null;
            })}
          </svg>
        )}
        {nodes.map((n) => (
          <span key={n.id} className="dx-man" title={`${n.name}: ${t(`${n.passes} passes`, `จ่ายบอล ${n.passes} ครั้ง`)}`} style={{ ...at(n.x, n.y, false), "--s": 0.6 + (n.passes / maxPasses) * 0.5 } as CSSProperties}>
            <b>{n.number ?? ""}</b>
            <small>{surname(n.name)}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

export function sourceLabel(source: string | null | undefined, lang: "en" | "th"): string | null {
  if (!source) return null;
  const s = source.toLowerCase();
  if (s === "sofascore") return "Sofascore";
  if (s === "whoscored+fotmob") return "WhoScored + FotMob";
  if (s === "whoscored") return "WhoScored";
  if (s === "fotmob") return "FotMob";
  if (s.includes("model")) return lang === "th" ? "โมเดลแท็กติก" : "Tactical Model";
  return source;
}

function Source({ source }: { source: string | null | undefined }) {
  const { lang, t } = useT();
  const label = sourceLabel(source, lang);
  if (!label) return null;
  return (
    <span
      className="dx-note"
      title={source!.toLowerCase() === "model"
        ? t("Structured model derived from real match score, lineups and events", "ข้อมูลจำลองเชิงโครงสร้างจากสกอร์ ไลน์อัพ และเหตุการณ์จริงของแมตช์")
        : t("Live external tracking feed", "ข้อมูลจากผู้ให้บริการภายนอก")}
    >
      {t("Source: ", "แหล่งข้อมูล: ")}{label}
    </span>
  );
}

export function Passing(ctx: Ctx) {
  const { m, colors, names } = ctx;
  const { lang, t } = useT();
  const [overlay, setOverlay] = useState<Overlay>("passNetwork");
  const tac = m.tactical;
  const stats = m.stats ?? [];
  const net = tac?.passNetwork;
  const hasNet = !!net && ((net.home?.nodes?.length || 0) > 0 || (net.away?.nodes?.length || 0) > 0);

  const bars: { k: string; l: string; a: number; b: number; fmt: "int" | "decimal" | "percent" }[] = [];
  const bar = (k: string, l: string, a: unknown, b: unknown, fmt: "int" | "decimal" | "percent") => {
    if (typeof a === "number" && typeof b === "number") bars.push({ k, l, a, b, fmt });
  };
  const find = (f: (k: string, l: string) => boolean) => stats.find((s) => f(s.key.toLowerCase(), s.labelEn.toLowerCase()));
  const poss = find((k) => k.includes("poss")), tilt = find((k, l) => k.includes("tilt") || l.includes("field tilt")), acc = find((k) => k.includes("passpct"));
  bar("possession", t("Possession", "การครองบอล"), poss?.home, poss?.away, "percent");
  bar("fieldTilt", t("Field Tilt", "ความกดดันแดนบน (Field Tilt)"), tac?.fieldTilt?.home ?? tilt?.home, tac?.fieldTilt?.away ?? tilt?.away, "percent");
  bar("passAcc", t("Pass Accuracy", "ความแม่นยำการจ่ายบอล"), tac?.passAcc?.home ?? acc?.home, tac?.passAcc?.away ?? acc?.away, "percent");
  bar("boxTouches", t("Touches in Box", "สัมผัสบอลในกรอบเขตโทษ"), tac?.boxTouches?.home, tac?.boxTouches?.away, "int");
  bar("duelsWon", t("Duels Won", "ชนะการดวล"), tac?.duelsWon?.home, tac?.duelsWon?.away, "int");
  bar("dribbles", t("Successful Dribbles", "เลี้ยงผ่านสำเร็จ"), tac?.dribbles?.home, tac?.dribbles?.away, "int");
  bar("ppda", t("PPDA", "ความเข้มข้นเพรสซิ่ง (PPDA)"), tac?.defensiveActions?.home?.ppda, tac?.defensiveActions?.away?.ppda, "decimal");

  const players = m.players ?? [];
  const top3 = (keep: (p: MatchPlayer) => boolean, value: (p: MatchPlayer) => number) => players.filter(keep).sort((a, b) => value(b) - value(a)).slice(0, 3);
  const cards = [
    { title: t("Top 3 xG", "ท็อป 3 xG"), rows: top3((p) => typeof p.xg === "number", (p) => p.xg || 0).map((p) => ({ p, v: formatDecimal(p.xg) })) },
    { title: t("Top 3 Key Passes / xA", "ท็อป 3 สร้างโอกาส / xA"), rows: top3((p) => typeof p.keyPasses === "number" || typeof p.xa === "number", (p) => p.xa ?? p.keyPasses ?? 0).map((p) => ({ p, v: typeof p.xa === "number" ? formatDecimal(p.xa) : formatInt(p.keyPasses) })) },
    { title: t("Top 3 Defensive Actions", "ท็อป 3 เกมรับ"), rows: top3((p) => typeof p.tackles === "number" || typeof p.interceptions === "number", (p) => (p.tackles || 0) + (p.interceptions || 0)).map((p) => ({ p, v: formatInt((p.tackles || 0) + (p.interceptions || 0)) })) },
  ];
  const momentum = tac?.momentum?.length ?? 0;

  return (
    <section>
      <div className="dx-sechead">
        <h2>{t("Passing and control", "การจ่ายบอลและการคุมเกม")}</h2>
        {hasNet && net!.layout !== "distribution" && (
          <Tabs label={t("Pitch layer", "ชั้นข้อมูลบนสนาม")} value={overlay} onChange={setOverlay} options={[
            { v: "passNetwork", label: t("Pass Network", "โครงข่ายจ่ายบอล") },
            { v: "defensive", label: t("Defensive Actions", "เกมรับ") },
            { v: "territory", label: t("Territory Heatmap", "พื้นที่ครองบอล") },
          ]} />
        )}
      </div>
      {!tac || (!hasNet && !momentum && !bars.length) ? (
        <p className="dx-none">{t("Detailed match data not available yet", "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้")}</p>
      ) : (
        <>
          {tac.passNetwork?.layout === "distribution" ? (
            <div className="dx-gap-s">
              <h3>{tr(lang, "match.passNetwork")}</h3>
              <p className="dx-note">{tr(lang, "match.passingDistributionHelp")}</p>
              {isSafeExternalUrl(tac.passNetwork.sourceUrl) && (
                <a className="dx-link" href={tac.passNetwork.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {tr(lang, tac.passNetwork.source === "opta" ? "match.passingOptaSource" : "match.passingUefaSource")}
                </a>
              )}
              <Distribution name={names.home} team={tac.passNetwork.home} />
              <Distribution name={names.away} team={tac.passNetwork.away} />
            </div>
          ) : hasNet && tac.passNetwork ? (
            <>
              <p className="dx-note">{t("Node size ∝ pass volume · Edge thickness ∝ completed pass combinations. Each side attacks to the right.", "ขนาดโหนดแปรผันตามจำนวนการจ่ายบอล · ความหนาเส้นแปรผันตามคู่ส่งสำเร็จ แต่ละทีมบุกไปทางขวา")} <Source source={tac.source} /></p>
              <div className="dx-two">
                {SIDES.map((s) => (
                  <Network
                    key={s}
                    name={names[s]}
                    color={colors[s]}
                    nodes={(tac.passNetwork as { home: { nodes: PassNetworkNode[] }; away: { nodes: PassNetworkNode[] } })[s].nodes}
                    edges={tac.passNetwork![s].edges}
                    overlay={overlay}
                    zones={overlay === "territory" ? tac.territory?.[s]?.zones : tac.defensiveActions?.[s]?.zones}
                    flip={s === "away"}
                  />
                ))}
              </div>
            </>
          ) : (
            <p className="dx-none">{t("Pass network data not available yet", "ยังไม่มีข้อมูลเครือข่ายการจ่ายบอล")} <Source source={tac.source} /></p>
          )}
          {bars.length > 0 && <Versus ctx={ctx} rows={bars} />}
          {cards.some((c) => c.rows.length) && (
            <div className="dx-top3">
              {cards.map((c) => (
                <div key={c.title}>
                  <h3>{c.title}</h3>
                  {c.rows.length ? (
                    <ol>
                      {c.rows.map(({ p, v }, i) => (
                        <li key={i} style={colors[p.team]}><i aria-hidden /><span>{p.name}<span className="dx-sr">, {names[p.team]}</span></span><b>{v}</b></li>
                      ))}
                    </ol>
                  ) : <p className="dx-none">—</p>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- shots ---------- */

export function Shots({ m, colors, names }: Ctx) {
  const { t } = useT();
  const portrait = useMedia("(max-width: 700px)");
  const [picked, setPicked] = useState<MatchShotEvent | null>(null);
  const shots = m.tactical?.shots ?? [];
  const flow = m.tactical?.xgFlow ?? [];
  const count = (s: Side) => {
    const own = shots.filter((x) => x.team === s && x.ownGoal).length;
    return `${shots.filter((x) => x.team === s && !x.ownGoal).length}${own ? ` + ${own} OG` : ""}`;
  };
  const max = Math.max(1.5, ...flow.map((p) => Math.max(p.homeXg, p.awayXg)));
  const path = (key: "homeXg" | "awayXg") => {
    let y = 140, d = "M 35 140";
    for (const p of flow) {
      const x = 35 + (Math.min(95, p.minute) / 95) * 585;
      d += ` L ${x} ${y}`;
      y = 140 - (p[key] / max) * 120;
      d += ` L ${x} ${y}`;
    }
    return `${d} L 620 ${y}`;
  };
  return (
    <section>
      <h2>{t("Shot map and xG", "แผนที่ลูกยิงและ xG")}</h2>
      {!shots.length && !flow.length && <p className="dx-none">{t("Detailed match data not available yet", "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้")}</p>}
      {shots.length > 0 && (
        <>
          <p className="dx-tac-cap">
            <Key style={colors.home}>{names.home} ({count("home")})</Key>
            <Key style={colors.away}>{names.away} ({count("away")})</Key>
            <span>{t("Filled = goal · Hollow = non-goal · Size ∝ xG · shot counts exclude OG", "ทึบ = ประตู · โปร่ง = ไม่เข้า · ขนาด ∝ xG · จำนวนลูกยิงไม่รวม OG")}</span> <Source source={m.tactical?.source} />
          </p>
          <div className="dx-pitch" data-portrait={portrait || undefined}>
            <Lines portrait={portrait} />
            <div className="dx-shots">
              {shots.map((s, i) => {
                const rawX = Math.min(100, Math.max(0, s.x)), rawY = Math.min(100, Math.max(0, s.y));
                // shot x counts toward the goal attacked: home attacks right, away left
                const x = s.team === "home" ? rawX : 100 - rawX;
                const [a, b] = portrait ? [rawY, 100 - x] : [x, rawY];
                return (
                  <button
                    key={i}
                    type="button"
                    className="dx-shot"
                    data-goal={s.outcome === "goal" || undefined}
                    aria-pressed={picked === s}
                    aria-label={`${s.minute}' ${s.player}, ${names[s.team]}, xG ${formatDecimal(s.xg)}, ${s.outcome}`}
                    style={{ ...colors[s.team], "--x": a, "--y": b, "--r": Math.sqrt(Math.max(0.02, s.xg || 0.05)), "--k": Math.min(i, 30) } as CSSProperties}
                    onClick={() => setPicked(s)}
                    onMouseEnter={() => setPicked(s)}
                  />
                );
              })}
            </div>
          </div>
          <p className="dx-tac-cap" aria-live="polite">
            {picked ? (
              <><b>{picked.minute}&apos; · {picked.player}</b> ({names[picked.team]}) · xG {formatDecimal(picked.xg)} · {picked.outcome}{picked.bodyPart ? ` · ${picked.bodyPart}` : ""}</>
            ) : t("Choose a shot to see it.", "เลือกลูกยิงเพื่อดูรายละเอียด")}
          </p>
        </>
      )}
      {flow.length > 0 && (
        <div className="dx-gap">
          <h3>{t("Cumulative xG flow", "กราฟ xG สะสม (xG Flow)")}</h3>
          <p className="dx-tac-cap">
            <Key style={colors.home}>{names.home} {formatDecimal(flow[flow.length - 1].homeXg)}</Key>
            <Key style={colors.away}>{names.away} {formatDecimal(flow[flow.length - 1].awayXg)}</Key>
          </p>
          <svg viewBox="0 0 640 165" className="dx-xgflow" role="img" aria-label={`xG ${names.home} ${formatDecimal(flow[flow.length - 1].homeXg)}, ${names.away} ${formatDecimal(flow[flow.length - 1].awayXg)}`}>
            {[0, 0.25, 0.5, 0.75, 1].map((r) => (
              <g key={r}>
                <line x1="35" y1={140 - r * 120} x2="620" y2={140 - r * 120} stroke="var(--line)" strokeDasharray="3 3" />
                <text x="30" y={143 - r * 120} textAnchor="end">{formatDecimal(r * max)}</text>
              </g>
            ))}
            {SIDES.map((s) => <path key={s} style={colors[s]} d={path(`${s}Xg`)} />)}
            {[0, 15, 30, 45, 60, 75, 90].map((v) => <text key={v} x={35 + (v / 95) * 585} y="157" textAnchor="middle">{v}&apos;</text>)}
          </svg>
        </div>
      )}
    </section>
  );
}
