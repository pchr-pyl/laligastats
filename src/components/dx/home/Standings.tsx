"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { t as tr } from "@/lib/i18n";
import { formatDecimal, formatInt, formatSignedDecimal, formatSignedInt } from "@/lib/format";
import { reducedMotion, useFlip, useT } from "@/lib/dx/client";
import { clubName, clubVars } from "@/lib/dx/theme";
import type { ClubInfo, LeagueMatchweekData, StandingsRow } from "@/lib/types";
import { ClubLink, Crest, ResultMark, Tabs } from "../bits";
import { SearchBox } from "../kit";

type View = "all" | "home" | "away" | "last5" | "xg";

function zoneOf(rank: number, zone?: StandingsRow["zone"]) {
  if (zone === "ucl" || (!zone && rank <= 4)) return "cl";
  if (zone === "uel" || (!zone && (rank === 5 || rank === 6))) return "el";
  if (zone === "uecl" || (!zone && rank === 7)) return "conf";
  if (zone === "relegation" || (!zone && rank >= 18)) return "rel";
  return undefined;
}

export function Standings({ data, selectedMw, onSelectMw, clubsMap }: {
  data: LeagueMatchweekData;
  selectedMw: number;
  onSelectMw: (mw: number) => void;
  clubsMap: Record<string, ClubInfo>;
}) {
  const router = useRouter();
  const { lang, t } = useT();
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [full, setFull] = useState(false);
  const [play, setPlay] = useState(false);

  const maxMw = Math.max(1, data.latestMatchweek || 1);
  const mw = Math.min(maxMw, Math.max(1, selectedMw));

  useEffect(() => {
    if (!play) return;
    if (mw >= maxMw) {
      setPlay(false);
      return;
    }
    const id = setTimeout(() => onSelectMw(mw + 1), reducedMotion() ? 1200 : 700);
    return () => clearTimeout(id);
  }, [play, mw, maxMw, onSelectMw]);

  const next = useMemo(() => {
    const map: Record<string, { slug: string; short: string; logo?: string; venue: "H" | "A" }> = {};
    const of = (w: number) => data.matchweeks?.[String(w)]?.matches || (data.fixtures || []).filter((f) => f.matchweek === w);
    for (const m of [...of(mw).filter((x) => x.status !== "played"), ...of(mw + 1)]) {
      map[m.homeSlug] ??= { slug: m.awaySlug, short: m.awayShort || clubsMap[m.awaySlug]?.shortName || m.awayName.slice(0, 3).toUpperCase(), logo: m.awayLogo, venue: "H" };
      map[m.awaySlug] ??= { slug: m.homeSlug, short: m.homeShort || clubsMap[m.homeSlug]?.shortName || m.homeName.slice(0, 3).toUpperCase(), logo: m.homeLogo, venue: "A" };
    }
    return map;
  }, [data, mw, clubsMap]);

  const rows = useMemo(() => {
    const base = data.matchweeks?.[String(mw)]?.standings || data.standings || [];
    const mapped = base.map((row) => {
      const split = view === "home" ? row.home : view === "away" ? row.away : view === "last5" ? row.last5 : undefined;
      const name = lang === "th" ? row.nameTh || clubsMap[row.slug]?.nameTh || row.club : row.club || clubsMap[row.slug]?.name || row.slug;
      return { ...row, ...(split ?? {}), name };
    });
    const sorted =
      view === "all"
        ? mapped
        : view === "xg"
          ? [...mapped].sort((a, b) => (b.xpts ?? b.xgd ?? -999) - (a.xpts ?? a.xgd ?? -999) || b.pts - a.pts)
          : [...mapped].sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf);
    const ranked = sorted.map((r, i) => ({ ...r, viewRank: view === "all" ? r.rank : i + 1 }));
    const s = q.trim().toLowerCase();
    return !s
      ? ranked
      : ranked.filter((r) => [r.name, r.club, clubsMap[r.slug]?.nameTh, clubsMap[r.slug]?.shortName].some((x) => (x || "").toLowerCase().includes(s)));
  }, [data, mw, view, q, lang, clubsMap]);

  const body = useFlip<HTMLTableSectionElement>(rows);
  const xg = view === "xg";

  return (
    <section id="standings" className="dx-standings">
      <div className="dx-sechead">
        <h2>{tr(lang, "home.standingsTitle")}</h2>
        <Tabs
          label={t("Standings view filter", "ตัวกรองตารางคะแนน")}
          value={view}
          onChange={setView}
          options={[
            { v: "all", label: t("All", "ทั้งหมด") },
            { v: "home", label: t("Home", "เหย้า") },
            { v: "away", label: t("Away", "เยือน") },
            { v: "last5", label: t("Last 5", "5 นัดล่าสุด") },
            { v: "xg", label: "xG" },
          ]}
        />
      </div>

      <div className="dx-replay">
        <button
          type="button"
          className="dx-playbtn"
          aria-label={play ? t("Pause", "หยุด") : t("Replay the season", "เล่นย้อนดูทั้งฤดูกาล")}
          onClick={() => {
            if (!play && mw >= maxMw) onSelectMw(1);
            setPlay(!play);
          }}
        >
          {play ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          <span>{play ? t("Pause", "หยุด") : t("Replay season", "ย้อนดูฤดูกาล")}</span>
        </button>
        <input
          type="range"
          min={1}
          max={maxMw}
          value={mw}
          aria-label={tr(lang, "home.timeTravel")}
          aria-valuetext={t(`Matchweek ${mw} of ${maxMw}`, `สัปดาห์ที่ ${mw} จาก ${maxMw}`)}
          onChange={(e) => {
            setPlay(false);
            onSelectMw(Number(e.target.value));
          }}
        />
        <output>{t(`After matchweek ${mw}`, `หลังสัปดาห์ที่ ${mw}`)}</output>
      </div>
      <div className="dx-ctrls">
        <SearchBox value={q} onChange={setQ} label={t("Filter club", "ค้นหาสโมสร")} />
        <button type="button" className="dx-btn dx-fulltoggle" aria-pressed={full} onClick={() => setFull(!full)}>
          {full ? tr(lang, "table.compactView") : tr(lang, "table.fullTable")}
        </button>
      </div>
      {xg && <p className="dx-note">{tr(lang, "table.xgDeltaHelp")}</p>}

      {!rows.length ? (
        <p className="dx-none">{t("No club with that name.", "ไม่พบสโมสรชื่อนี้")}</p>
      ) : (
        <div className="dx-tablewrap" data-full={full || undefined} tabIndex={full ? 0 : undefined} role={full ? "region" : undefined} aria-label={full ? tr(lang, "home.standingsTitle") : undefined}>
          <table className="dx-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col" className="dx-l">{tr(lang, "table.club")}</th>
                <th scope="col" className={xg ? "dx-wide" : undefined}>{tr(lang, "table.mp")}</th>
                {xg ? (
                  <>
                    <th scope="col" className="dx-wide">xG</th>
                    <th scope="col" className="dx-wide">xGA</th>
                    <th scope="col" className="dx-wide">xGD</th>
                    <th scope="col">xPTS</th>
                    <th scope="col" className="dx-wide">{tr(lang, "table.pts")}</th>
                    <th scope="col">Pts−xPTS</th>
                  </>
                ) : (
                  <>
                    <th scope="col" className="dx-wide">{tr(lang, "table.w")}</th>
                    <th scope="col" className="dx-wide">{tr(lang, "table.d")}</th>
                    <th scope="col" className="dx-wide">{tr(lang, "table.l")}</th>
                    <th scope="col" className="dx-wide">{tr(lang, "table.gf")}</th>
                    <th scope="col" className="dx-wide">{tr(lang, "table.ga")}</th>
                    <th scope="col" className="dx-wide">{tr(lang, "table.gd")}</th>
                    <th scope="col">{tr(lang, "table.pts")}</th>
                    <th scope="col" className="dx-wide dx-formcol">{tr(lang, "table.form")}</th>
                    <th scope="col" className="dx-wide">{t("Next", "นัดถัดไป")}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody ref={body}>
              {rows.map((row) => {
                const up = next[row.slug];
                const xgd = row.xgd ?? (row.xg != null && row.xga != null ? row.xg - row.xga : null);
                const luck = row.xpts != null ? row.pts - row.xpts : (row.xgDiff ?? null);
                const change = view === "all" ? (row.rankChange ?? 0) : 0;
                return (
                  <tr key={row.slug} data-flip={row.slug} data-zone={zoneOf(row.viewRank, view === "all" ? row.zone : undefined)} style={clubVars(clubsMap[row.slug]?.color ?? row.color)} onClick={() => router.push(`/${row.slug}/`)}>
                    <td className="dx-pos">
                      {formatInt(row.viewRank)}
                      {change !== 0 && (
                        <span className={change > 0 ? "dx-up" : "dx-down"}>
                          <span className="dx-sr">{change > 0 ? t(`Up ${change}`, `ขึ้น ${change} อันดับ`) : t(`Down ${-change}`, `ลง ${-change} อันดับ`)}</span>
                        </span>
                      )}
                    </td>
                    <th scope="row">
                      <ClubLink slug={row.slug} className="dx-clublabel">
                        <Crest slug={row.slug} size={28} />
                        <span className="dx-trunc">{row.name}</span>
                      </ClubLink>
                    </th>
                    <td className={xg ? "dx-wide" : undefined}>{formatInt(row.mp)}</td>
                    {xg ? (
                      <>
                        <td className="dx-wide">{formatDecimal(row.xg)}</td>
                        <td className="dx-wide">{formatDecimal(row.xga)}</td>
                        <td className="dx-wide">{formatSignedDecimal(xgd)}</td>
                        <td className="dx-pts">{formatDecimal(row.xpts)}</td>
                        <td className="dx-wide">{formatInt(row.pts)}</td>
                        <td>{formatSignedDecimal(luck)}</td>
                      </>
                    ) : (
                      <>
                        <td className="dx-wide">{formatInt(row.w)}</td>
                        <td className="dx-wide">{formatInt(row.d)}</td>
                        <td className="dx-wide">{formatInt(row.l)}</td>
                        <td className="dx-wide">{formatInt(row.gf)}</td>
                        <td className="dx-wide">{formatInt(row.ga)}</td>
                        <td className="dx-wide">{formatSignedInt(row.gd)}</td>
                        <td className="dx-pts">{formatInt(row.pts)}</td>
                        <td className="dx-wide dx-formcol">
                          <span className="dx-form">
                            {(row.form || []).slice(-5).map((r, i) => <ResultMark key={i} r={r} />)}
                          </span>
                        </td>
                        <td className="dx-wide">
                          {up ? (
                            <span className="dx-nextopp" title={clubName(clubsMap[up.slug], lang)}>
                              <Crest slug={up.slug} src={up.logo} size={22} />
                              <small>{up.short} {up.venue}</small>
                            </span>
                          ) : "—"}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ul className="dx-legend">
        <li data-zone="cl">{tr(lang, "home.zoneUcl")} (1–4)</li>
        <li data-zone="el">{tr(lang, "home.zoneUel")} (5–6)</li>
        <li data-zone="conf">{tr(lang, "home.zoneUecl")} (7)</li>
        <li data-zone="rel">{tr(lang, "home.zoneRel")} (18–20)</li>
      </ul>
    </section>
  );
}
