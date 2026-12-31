"use client";

import React, { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Sparkles,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import {
  formatDateShort,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
  isSafeExternalUrl,
} from "@/lib/format";
import { clubVars } from "@/lib/dx/theme";
import { ClubLink, Crest, MatchLink, Tabs } from "@/components/dx/bits";
import { SearchBox } from "@/components/dx/kit";
import { Recap2026DeepDive } from "@/components/recap2026/Recap2026DeepDive";
import {
  RECAP_2026,
  type RecapClubRow,
  type RecapMatchHighlight,
  type RecapPlayerRow,
} from "@/data/recap2026";

type SpanFilter = "all" | "full" | "part";
type TableSort = "pts" | "ppg";

const SECTIONS = [
  { id: "attacking-kings", en: "Attacking Kings", th: "ราชาเกมรุก" },
  { id: "calendar-table", en: "2026 Table", th: "ตารางปี 2026" },
  { id: "team-carriers", en: "Team Carriers", th: "เดอะแบกทีม" },
  { id: "highlights", en: "Highlights", th: "ไฮไลต์" },
  { id: "xg-performance", en: "xG Efficiency", th: "ความคม xG" },
  { id: "comebacks-drama", en: "Comebacks & Late", th: "คัมแบ็ก & ท้ายเกม" },
  { id: "streaks-halves", en: "Streaks & H1/H2", th: "ต่อเนื่อง & ครึ่งปี" },
  { id: "fortress-killers", en: "Home/Away & Killers", th: "เหย้า/เยือน & ยักษ์" },
  { id: "upsets-discipline", en: "Upsets & Hat-Tricks", th: "พลิกล็อก & แฮตทริก" },
  { id: "methodology", en: "Methodology", th: "ระเบียบวิธี" },
] as const;

function seasonCode(s: string): string {
  const parts = s.split("-");
  if (parts.length === 2 && parts[0].length === 4 && parts[1].length === 4) {
    return `${parts[0].slice(2)}/${parts[1].slice(2)}`;
  }
  return s;
}

function LeaderBoardCard({
  title,
  unit,
  rows,
  lang,
  showBreakdown = false,
}: {
  title: string;
  unit: string;
  rows: readonly RecapPlayerRow[];
  lang: "en" | "th";
  showBreakdown?: boolean;
}) {
  const top = rows[0];
  const maxVal = top?.value || 1;

  return (
    <article className="dx-recap-card">
      <div className="dx-recap-card-head" style={clubVars(top.color)}>
        <div className="dx-recap-card-kicker">
          <span>{title}</span>
          <span className="dx-recap-card-unit">{unit}</span>
        </div>
        <div className="dx-recap-leader">
          <div className="dx-recap-leader-id">
            <Crest slug={top.clubSlug} size={36} className="dx-half-crest-sm" />
            <div>
              <h3>{top.player}</h3>
              <ClubLink slug={top.clubSlug} className="dx-recap-leader-club">
                {lang === "th" ? top.clubNameTh : top.clubName}
              </ClubLink>
            </div>
          </div>
          <div className="dx-recap-leader-val">
            <strong>{formatInt(top.value)}</strong>
            {showBreakdown &&
              top.goals !== undefined &&
              top.assists !== undefined && (
                <small>
                  {formatInt(top.goals)}G · {formatInt(top.assists)}A
                </small>
              )}
          </div>
        </div>
      </div>

      <ol className="dx-recap-ranks">
        {rows.map((row, idx) => (
          <li
            key={`${row.player}-${row.clubSlug}`}
            style={
              {
                ...clubVars(row.color),
                "--v": Math.max(0.08, row.value / maxVal),
                "--k": idx,
              } as CSSProperties
            }
          >
            <ClubLink slug={row.clubSlug} className="dx-recap-rank-row">
              <span className="dx-recap-pos">{formatInt(row.rank)}</span>
              <Crest slug={row.clubSlug} size={22} />
              <span className="dx-recap-player">
                <b>{row.player}</b>
                <small>
                  {lang === "th" ? row.clubNameTh : row.clubName}
                  {showBreakdown &&
                    row.goals !== undefined &&
                    row.assists !== undefined && (
                      <>
                        {" "}
                        · {formatInt(row.goals)}G + {formatInt(row.assists)}A
                      </>
                    )}
                </small>
              </span>
              <em className="dx-recap-val">{formatInt(row.value)}</em>
              <i className="dx-recap-bar" aria-hidden />
            </ClubLink>
          </li>
        ))}
      </ol>
    </article>
  );
}

function MatchHighlightItem({
  match,
  lang,
  badgeText,
}: {
  match: RecapMatchHighlight;
  lang: "en" | "th";
  badgeText: string;
}) {
  const home = lang === "th" ? match.homeNameTh : match.homeName;
  const away = lang === "th" ? match.awayNameTh : match.awayName;
  const meta = `${formatDateShort(match.date, lang)} · ${seasonCode(match.season)} ${
    lang === "th" ? `นัดที่ ${formatInt(match.matchweek)}` : `MW${formatInt(match.matchweek)}`
  }`;

  const inner = (
    <>
      <div className="dx-recap-match-top">
        <span className="dx-recap-match-meta">{meta}</span>
        <span className="dx-badge dx-badge-acc">{badgeText}</span>
      </div>
      <div className="dx-recap-match-score">
        <span className="dx-recap-team dx-recap-team-h">
          <span className="dx-trunc">{home}</span>
          <Crest slug={match.homeSlug} size={22} />
        </span>
        <strong className="dx-recap-scorebox">
          {formatInt(match.homeGoals)}–{formatInt(match.awayGoals)}
        </strong>
        <span className="dx-recap-team dx-recap-team-a">
          <Crest slug={match.awaySlug} size={22} />
          <span className="dx-trunc">{away}</span>
        </span>
      </div>
      {match.hasDetail && (
        <span className="dx-recap-match-cta">
          {lang === "th" ? "เปิดรายงานแมตช์" : "Match report"}
          <ArrowUpRight size={14} aria-hidden />
        </span>
      )}
    </>
  );

  if (match.hasDetail) {
    return (
      <li>
        <MatchLink id={match.id} className="dx-recap-match-row dx-recap-match-link">
          {inner}
        </MatchLink>
      </li>
    );
  }

  return (
    <li>
      <div className="dx-recap-match-row">{inner}</div>
    </li>
  );
}

export default function Recap2026Page() {
  const lang = useAppStore((s) => s.lang);
  const [copiedLink, setCopiedLink] = useState(false);
  const [spanFilter, setSpanFilter] = useState<SpanFilter>("all");
  const [sortBy, setSortBy] = useState<TableSort>("pts");
  const [search, setSearch] = useState("");
  const [fullTable, setFullTable] = useState(false);
  const [showAllHighScoring, setShowAllHighScoring] = useState(false);

  const handleCopyLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const filteredTable = useMemo(() => {
    const base: RecapClubRow[] = [...RECAP_2026.calendarTable];
    const bySpan =
      spanFilter === "all"
        ? base
        : spanFilter === "full"
          ? base.filter((c) => c.span === "full")
          : base.filter((c) => c.span !== "full");

    const sorted =
      sortBy === "pts"
        ? [...bySpan].sort(
            (a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name)
          )
        : [...bySpan].sort(
            (a, b) => b.ppg - a.ppg || b.pts - a.pts || b.gd - a.gd || a.name.localeCompare(b.name)
          );

    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((c) =>
      [c.name, c.nameTh, c.shortName, c.slug].some((s) => s.toLowerCase().includes(q))
    );
  }, [spanFilter, sortBy, search]);

  const { window: win, attackingKings, teamCarriers, highlights, sources } = RECAP_2026;
  const barca = RECAP_2026.calendarTable[0];
  const topGa = attackingKings.ga[0];

  const visibleHighScoring = showAllHighScoring
    ? highlights.highestScoringMatches
    : highlights.highestScoringMatches.slice(0, 6);

  return (
    <div className="dx">
      {/* Hero */}
      <section className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <div className="dx-sechead">
            <p className="dx-hero-badge">
              <i aria-hidden data-live />
              <Sparkles size={14} aria-hidden />
              {lang === "th"
                ? "สรุปปีปฏิทิน 2026 · 1 ม.ค. – 31 ธ.ค. 2026 (Europe/Madrid)"
                : "CALENDAR YEAR 2026 · 1 JAN – 31 DEC 2026 (EUROPE/MADRID)"}
            </p>
            <div className="dx-recap-head-actions">
              <Link prefetch={false} href="/" className="dx-btn">
                <ArrowLeft size={15} aria-hidden />
                <span>{lang === "th" ? "กลับหน้าแรก" : "Home"}</span>
              </Link>
              <button type="button" className="dx-btn" onClick={handleCopyLink}>
                {copiedLink ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}
                <span aria-live="polite">
                  {copiedLink
                    ? lang === "th"
                      ? "คัดลอกลิงก์แล้ว!"
                      : "Link copied!"
                    : lang === "th"
                      ? "คัดลอกลิงก์"
                      : "Copy link"}
                </span>
              </button>
            </div>
          </div>

          <h1>
            {lang === "th"
              ? "ที่สุดแห่งลาลีกา ปี 2026"
              : "Best of 2026 — La Liga Recap"}
          </h1>
          <p>
            {lang === "th"
              ? `สรุปผลงานเกมลาลีกาที่แข่งจบในปีปฏิทิน 2026 (${formatInt(win.matches2526)} นัดช่วงท้าย 2025/26 + ${formatInt(win.matches2627)} นัดช่วงต้น 2026/27) ครอบคลุมราชาเกมรุก ตารางคะแนน 23 สโมสร เดอะแบกประจำทีม และไฮไลต์จากผลแข่งจริง`
              : `Complete calendar-year review of Spanish La Liga matches played in 2026 (${formatInt(win.matches2526)} from 2025/26 + ${formatInt(win.matches2627)} from 2026/27): attacking leaders, all 23 clubs, biggest team carriers, and verified match highlights.`}
          </p>

          <dl className="dx-recap-hero-kpis">
            <div>
              <dt>{lang === "th" ? "เกมลาลีกาปี 2026" : "2026 League Matches"}</dt>
              <dd>{formatInt(win.totalMatches)}</dd>
              <dd className="dx-recap-hero-sub">
                {formatDateShort(win.firstMatchDate, lang)} – {formatDateShort(win.lastMatchDate, lang)}
              </dd>
            </div>
            <div>
              <dt>{lang === "th" ? "ประตูรวมทั้งปี" : "Total Goals"}</dt>
              <dd>{formatInt(win.totalGoals)}</dd>
              <dd className="dx-recap-hero-sub">
                {formatDecimal(win.goalsPerMatch)}{" "}
                {lang === "th" ? "ประตู/นัด" : "goals/match"}
              </dd>
            </div>
            <div>
              <dt>{lang === "th" ? "แชมป์ตารางปี 2026" : "Calendar-Year Leader"}</dt>
              <dd>{formatInt(barca.pts)}</dd>
              <dd className="dx-recap-hero-sub">
                {lang === "th" ? barca.nameTh : barca.name} · {formatDecimal(barca.ppg)} PPG
              </dd>
            </div>
            <div>
              <dt>{lang === "th" ? "G+A สูงสุดของปี" : "Top G+A Contributor"}</dt>
              <dd>{formatInt(topGa.value)}</dd>
              <dd className="dx-recap-hero-sub">
                {topGa.player} ({formatInt(topGa.goals)}G · {formatInt(topGa.assists)}A)
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Sticky Section Subnav */}
      <nav
        className="dx-subnav"
        aria-label={lang === "th" ? "หมวดหมู่สรุปปี 2026" : "2026 Recap sections"}
      >
        <div>
          {SECTIONS.map((sec) => (
            <a key={sec.id} href={`#${sec.id}`}>
              {lang === "th" ? sec.th : sec.en}
            </a>
          ))}
        </div>
      </nav>

      <div className="dx-wrap dx-stack">
        {/* (a) Attacking Kings 2026 */}
        <section id="attacking-kings" aria-labelledby="heading-attacking-kings">
          <div className="dx-sechead">
            <div>
              <h2 id="heading-attacking-kings">
                {lang === "th" ? "ราชาเกมรุก 2026" : "Attacking Kings 2026"}
              </h2>
              <p className="dx-lede">
                {lang === "th"
                  ? "Top 5 นักเตะลาลีกาที่ทำประตู แอสซิสต์ และประตู+แอสซิสต์ (G+A) สูงสุดเฉพาะเกมลีกในปีปฏิทิน 2026 — ราฟินญ่ายิงมากสุด 30 ลูก ขณะที่ลามีน ยามาลนำทั้งแอสซิสต์ (15) และ G+A รวม (36)"
                  : "Top 5 La Liga players in goals, assists, and combined G+A across 2026 calendar-year league fixtures — Raphinha led scoring with 30 goals while Lamine Yamal topped both assists (15) and total G+A (36)."}
              </p>
            </div>
          </div>

          <div className="dx-grid3 dx-recap-kings-grid">
            <LeaderBoardCard
              title={lang === "th" ? "ดาวซัลโว (ประตู)" : "Top Scorers (Goals)"}
              unit={lang === "th" ? "ประตู" : "GOALS"}
              rows={attackingKings.goals}
              lang={lang}
            />
            <LeaderBoardCard
              title={lang === "th" ? "ราชาแอสซิสต์" : "Top Assisters"}
              unit={lang === "th" ? "แอสซิสต์" : "ASSISTS"}
              rows={attackingKings.assists}
              lang={lang}
            />
            <LeaderBoardCard
              title={lang === "th" ? "มีส่วนร่วมประตูรวม (G+A)" : "Most Goals + Assists"}
              unit="G+A"
              rows={attackingKings.ga}
              lang={lang}
              showBreakdown
            />
          </div>

          <p className="dx-note">
            {lang === "th"
              ? "หมายเหตุ: อันดับที่ตัวเลขเท่ากันใช้ shared rank (แสดงครบทุกคนตรงเส้น Top 5) · ที่มา: StatMuse La Liga calendar-year 2026 queries ตรวจสอบไขว้กับ Sports Illustrated และ SofaScore (เกมลาลีกาเท่านั้น ไม่รวมบอลถ้วยและทีมชาติ)"
              : "Note: Tied players share the same rank (all players tied at the Top 5 cutoff are shown). Source: StatMuse La Liga 2026 calendar-year queries, cross-checked against Sports Illustrated and SofaScore (La Liga matches only; cups and internationals excluded)."}
          </p>
        </section>

        {/* (b) 2026 Calendar-Year League Table */}
        <section id="calendar-table" aria-labelledby="heading-calendar-table">
          <div className="dx-sechead">
            <div>
              <h2 id="heading-calendar-table">
                {lang === "th"
                  ? "ตารางคะแนนลาลีกา ปีปฏิทิน 2026"
                  : "2026 Calendar-Year League Table"}
              </h2>
              <p className="dx-lede">
                {lang === "th"
                  ? "ครบทั้ง 23 สโมสรที่ลงแข่งลาลีกาในปี 2026 คำนวณตรงจากบันทึกผลการแข่งขันจริงในระบบ (17 ทีมครบทั้งปี · 3 ทีมช่วงท้าย 2025/26 · 3 ทีมน้องใหม่ 2026/27) พร้อมแต้มต่อนัด (PPG) เพื่อเทียบอย่างเป็นธรรมเมื่อจำนวนนัดไม่เท่ากัน"
                  : "All 23 clubs that played La Liga matches in 2026, computed directly from verified local match logs (17 full-year clubs, 3 relegated after 2025/26, 3 promoted for 2026/27). Both Points and PPG are shown because match counts vary across clubs (17–39)."}
              </p>
            </div>
          </div>

          <div className="dx-ctrls">
            <Tabs<SpanFilter>
              label={lang === "th" ? "กรองช่วงสโมสร" : "Filter clubs by year span"}
              value={spanFilter}
              onChange={setSpanFilter}
              options={[
                { v: "all", label: lang === "th" ? `ทั้งหมด (${formatInt(win.totalClubs)})` : `All (${formatInt(win.totalClubs)})` },
                { v: "full", label: lang === "th" ? `ครบทั้งปี (${formatInt(win.fullYearClubs)})` : `Full-year (${formatInt(win.fullYearClubs)})` },
                { v: "part", label: lang === "th" ? `ครึ่งปี (${formatInt(win.partYearClubs)})` : `Part-year (${formatInt(win.partYearClubs)})` },
              ]}
            />
            <Tabs<TableSort>
              label={lang === "th" ? "เรียงลำดับตาราง" : "Sort standings"}
              value={sortBy}
              onChange={setSortBy}
              options={[
                { v: "pts", label: lang === "th" ? "เรียงตามแต้ม" : "By Points" },
                { v: "ppg", label: lang === "th" ? "เรียงตาม PPG" : "By PPG" },
              ]}
            />
            <SearchBox
              value={search}
              onChange={setSearch}
              label={lang === "th" ? "ค้นหาสโมสร" : "Filter club"}
            />
            <button
              type="button"
              className="dx-btn dx-fulltoggle"
              aria-pressed={fullTable}
              onClick={() => setFullTable((v) => !v)}
            >
              {fullTable
                ? lang === "th"
                  ? "มุมมองกระชับ"
                  : "Compact"
                : lang === "th"
                  ? "ดูตารางเต็ม"
                  : "Full Table"}
            </button>
          </div>

          {filteredTable.length === 0 ? (
            <p className="dx-none">
              {lang === "th" ? "ไม่พบสโมสรที่ค้นหา" : "No club matches your search."}
            </p>
          ) : (
            <div
              className="dx-tablewrap"
              data-full={fullTable || undefined}
              tabIndex={fullTable ? 0 : undefined}
              role={fullTable ? "region" : undefined}
              aria-label={
                fullTable
                  ? lang === "th"
                    ? "ตารางคะแนนลาลีกาปีปฏิทิน 2026"
                    : "2026 Calendar-Year La Liga Table"
                  : undefined
              }
            >
              <table className="dx-table dx-recap-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col" className="dx-l">
                      {lang === "th" ? "สโมสร" : "Club"}
                    </th>
                    <th scope="col">{lang === "th" ? "นัด" : "MP"}</th>
                    <th scope="col" className="dx-wide">
                      {lang === "th" ? "ชนะ-เสมอ-แพ้" : "W-D-L"}
                    </th>
                    <th scope="col" className="dx-wide">
                      {lang === "th" ? "ได้:เสีย" : "GF:GA"}
                    </th>
                    <th scope="col" className="dx-wide">
                      {lang === "th" ? "ต่าง" : "GD"}
                    </th>
                    <th scope="col">{lang === "th" ? "แต้ม" : "Pts"}</th>
                    <th scope="col">{lang === "th" ? "แต้ม/นัด" : "PPG"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTable.map((row, idx) => {
                    const displayRank =
                      spanFilter === "all" && sortBy === "pts" && !search.trim()
                        ? row.rank
                        : idx + 1;
                    const zone =
                      spanFilter === "all" && sortBy === "pts" && !search.trim()
                        ? row.rank <= 4
                          ? "cl"
                          : row.rank <= 6
                            ? "el"
                            : row.rank === 7
                              ? "conf"
                              : row.span !== "full"
                                ? "part"
                                : undefined
                        : undefined;

                    return (
                      <tr key={row.slug} data-zone={zone}>
                        <td className="dx-pos">{formatInt(displayRank)}</td>
                        <th>
                          <ClubLink slug={row.slug} className="dx-recap-clubcell">
                            <Crest slug={row.slug} size={24} />
                            <span className="dx-trunc">
                              {lang === "th" ? row.nameTh : row.name}
                            </span>
                            {row.span !== "full" && (
                              <span
                                className="dx-badge dx-recap-spanbadge"
                                title={
                                  row.span === "2025-2026"
                                    ? lang === "th"
                                      ? "ลงเล่นเฉพาะครึ่งหลังฤดูกาล 2025/26"
                                      : "Played 2025/26 half only"
                                    : lang === "th"
                                      ? "เลื่อนชั้นมาเล่นฤดูกาล 2026/27"
                                      : "Promoted for 2026/27 half"
                                }
                              >
                                {seasonCode(row.span)}
                              </span>
                            )}
                          </ClubLink>
                        </th>
                        <td>{formatInt(row.mp)}</td>
                        <td className="dx-wide">
                          {formatInt(row.w)}-{formatInt(row.d)}-{formatInt(row.l)}
                        </td>
                        <td className="dx-wide">
                          {formatInt(row.gf)}:{formatInt(row.ga)}
                        </td>
                        <td
                          className={`dx-wide ${
                            row.gd > 0
                              ? "dx-tone-up"
                              : row.gd < 0
                                ? "dx-tone-down"
                                : ""
                          }`}
                        >
                          {formatSignedInt(row.gd)}
                        </td>
                        <td className="dx-pts">{formatInt(row.pts)}</td>
                        <td className="dx-recap-ppg">{formatDecimal(row.ppg)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <ul className="dx-legend">
            <li data-zone="cl">
              {lang === "th" ? "Top 4 ตารางปี 2026" : "2026 Calendar Top 4"}
            </li>
            <li data-zone="el">
              {lang === "th" ? "อันดับ 5–6" : "Ranks 5–6"}
            </li>
            <li data-zone="conf">
              {lang === "th" ? "อันดับ 7" : "Rank 7"}
            </li>
            <li>
              <span className="dx-badge">25/26</span> / <span className="dx-badge">26/27</span>{" "}
              {lang === "th"
                ? "สโมสรที่ลงเล่นเพียงครึ่งปี (ตกชั้นหรือเลื่อนชั้น)"
                : "Part-year clubs (relegated after 25/26 or promoted for 26/27)"}
            </li>
          </ul>
          <p className="dx-note">
            {lang === "th"
              ? `รวมทั้งหมด ${formatInt(win.totalMatches)} นัด (${formatInt(win.totalMatches * 2)} การลงสนามของสโมสร) · ${formatInt(win.totalGoals)} ประตู (เฉลี่ย ${formatDecimal(win.goalsPerMatch)} ประตู/นัด) · ตรงกับ EuroStandings และ Cadena SER`
              : `Totals: ${formatInt(win.totalMatches)} completed matches (${formatInt(win.totalMatches * 2)} club appearances), ${formatInt(win.totalGoals)} goals (${formatDecimal(win.goalsPerMatch)} per match). Reconciled against EuroStandings and Cadena SER.`}
          </p>
        </section>

        {/* (c) Biggest Team Carriers 2026 */}
        <section id="team-carriers" aria-labelledby="heading-team-carriers">
          <div className="dx-sechead">
            <div>
              <h2 id="heading-team-carriers">
                {lang === "th"
                  ? "ใครแบกทีมหนักที่สุดในปี 2026?"
                  : "Biggest Team Carriers 2026"}
              </h2>
              <p className="dx-lede">
                {lang === "th"
                  ? "วัดสัดส่วนการมีส่วนร่วมกับประตูของทีม (G+A ของผู้เล่น ÷ ประตูรวมในลีกของสโมสรในปี 2026) เฉพาะผู้เล่นที่มี G+A ≥ 12 และระบุสโมสรที่ทำผลงานได้ชัดเจน — เวดัต มูรีกีนำสูงสุดที่ 53.57% ของประตูมายอร์กาทั้งปี"
                  : "Share of team league goals directly involved in (Player 2026 G+A ÷ Club 2026 La Liga goals), limited to players with G+A ≥ 12 and verified single-club attribution — Vedat Muriqi led La Liga at 53.57% of Mallorca's 2026 goals."}
              </p>
            </div>
          </div>

          <ol className="dx-recap-carriers">
            {teamCarriers.map((c, idx) => (
              <li
                key={`${c.player}-${c.clubSlug}`}
                style={
                  {
                    ...clubVars(c.color),
                    "--v": Math.min(1, c.sharePct / 60),
                    "--k": idx,
                  } as CSSProperties
                }
              >
                <div className="dx-recap-carrier-top">
                  <div className="dx-recap-carrier-id">
                    <span className="dx-recap-pos">{formatInt(c.rank)}</span>
                    <Crest slug={c.clubSlug} size={28} />
                    <div>
                      <h3>{c.player}</h3>
                      <ClubLink slug={c.clubSlug} className="dx-recap-carrier-club">
                        {lang === "th" ? c.clubNameTh : c.clubName}
                      </ClubLink>
                    </div>
                  </div>
                  <div className="dx-recap-carrier-nums">
                    <span className="dx-recap-carrier-frac">
                      {formatInt(c.ga)} / {formatInt(c.teamGoals)}{" "}
                      <small>{lang === "th" ? "G+A / ประตูทีม" : "G+A / team GF"}</small>
                    </span>
                    <strong className="dx-recap-carrier-pct">
                      {formatPercent(c.sharePct)}
                    </strong>
                  </div>
                </div>
                <div className="dx-recap-carrier-track" aria-hidden>
                  <i style={{ width: `${Math.min(100, c.sharePct)}%` }} />
                </div>
              </li>
            ))}
          </ol>

          <div className="dx-notice-inline dx-recap-note-box">
            <strong>
              {lang === "th"
                ? "เกณฑ์การคัดเลือก & การจัดการกรณีย้ายสโมสรกลางปี:"
                : "Qualification threshold & mid-year transfer policy:"}
            </strong>{" "}
            {lang === "th"
              ? "นับเฉพาะผู้เล่นที่มี G+A ≥ 12 ในลาลีกาปี 2026 (ตัวเศษจาก StatMuse, ตัวส่วนจากประตูรวมในลีกของสโมสรที่ตรวจสอบกับผลแข่งท้องถิ่น) หากผู้เล่นย้ายสโมสรกลางปีและไม่มีข้อมูลแยก G+A รายสโมสรที่พิสูจน์ได้ จะไม่นำยอดรวมข้ามทีมไปใส่ให้สโมสรใดสโมสรหนึ่งและจะถูกตัดออกจากการจัดอันดับนี้ อนึ่ง สัดส่วน G+A หมายถึงประตู+แอสซิสต์ ไม่ใช่การยิงเองทั้งหมด และไม่ได้วัดคุณภาพเกมรับ"
              : "Restricted to players with at least 12 La Liga G+A in 2026 (numerator from StatMuse; team-goal denominator verified from local 2026 fixtures). Multi-club annual totals are never attributed to a player's current club — players who transferred between La Liga clubs mid-year without verified club-by-club annual splits are excluded from this share ranking. G+A share reflects direct goal involvement (goals + credited assists), not solo goals or defensive contribution."}
          </div>
        </section>

        {/* (d) Team & Match Highlights 2026 */}
        <section id="highlights" aria-labelledby="heading-highlights">
          <div className="dx-sechead">
            <div>
              <h2 id="heading-highlights">
                {lang === "th"
                  ? "ไฮไลต์ทีมและแมตช์เด่น 2026"
                  : "Team & Match Highlights 2026"}
              </h2>
              <p className="dx-lede">
                {lang === "th"
                  ? "สถิติทีมและแมตช์ทั้งหมดด้านล่างคำนวณตรงจากบันทึกผลแข่งลาลีกาปี 2026 จำนวน 381 นัดในคลังข้อมูล (สถิติสโมสรคัดจากกลุ่ม 17 ทีมที่ลงแข่งครบทั้งสองฤดูกาลในปี 2026)"
                  : "Every team record and match highlight below is computed strictly from our 381 local 2026 La Liga match logs. Club superlatives compare the 17 full-year clubs active across both 2025/26 and 2026/27."}
              </p>
            </div>
          </div>

          {/* League-wide Home / Draw / Away split */}
          <div className="dx-recap-pulse">
            <div className="dx-recap-pulse-head">
              <h3>
                {lang === "th"
                  ? "สัดส่วนผลการแข่งขันทั้งปี (381 นัด)"
                  : "2026 Result Distribution (381 Matches)"}
              </h3>
              <span>
                {formatDecimal(win.goalsPerMatch)}{" "}
                {lang === "th" ? "ประตู/นัด" : "goals/match"}
              </span>
            </div>
            <div className="dx-recap-splitbar" role="img" aria-label={
              lang === "th"
                ? `เจ้าบ้านชนะ ${formatInt(win.homeWins)} นัด (${formatPercent(win.homeWinPct)}), เสมอ ${formatInt(win.draws)} นัด (${formatPercent(win.drawPct)}), ทีมเยือนชนะ ${formatInt(win.awayWins)} นัด (${formatPercent(win.awayWinPct)})`
                : `Home wins ${formatInt(win.homeWins)} (${formatPercent(win.homeWinPct)}), Draws ${formatInt(win.draws)} (${formatPercent(win.drawPct)}), Away wins ${formatInt(win.awayWins)} (${formatPercent(win.awayWinPct)})`
            }>
              <i className="dx-recap-sb-h" style={{ flexGrow: win.homeWins }} />
              <i className="dx-recap-sb-d" style={{ flexGrow: win.draws }} />
              <i className="dx-recap-sb-a" style={{ flexGrow: win.awayWins }} />
            </div>
            <ul className="dx-recap-splitlegend">
              <li>
                <i className="dx-recap-sb-h" aria-hidden />
                <span>{lang === "th" ? "เจ้าบ้านชนะ" : "Home wins"}</span>
                <b>{formatInt(win.homeWins)}</b>
                <small>({formatPercent(win.homeWinPct)})</small>
              </li>
              <li>
                <i className="dx-recap-sb-d" aria-hidden />
                <span>{lang === "th" ? "เสมอ" : "Draws"}</span>
                <b>{formatInt(win.draws)}</b>
                <small>({formatPercent(win.drawPct)})</small>
              </li>
              <li>
                <i className="dx-recap-sb-a" aria-hidden />
                <span>{lang === "th" ? "ทีมเยือนชนะ" : "Away wins"}</span>
                <b>{formatInt(win.awayWins)}</b>
                <small>({formatPercent(win.awayWinPct)})</small>
              </li>
            </ul>
          </div>

          {/* Full-year club highlight cards */}
          <div className="dx-recap-hlgrid">
            <article className="dx-recap-hlcard" style={clubVars(highlights.bestAttack.color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "เกมรุกยอดเยี่ยม (17 ทีมเต็มปี)" : "Best Attack (Full-Year)"}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={highlights.bestAttack.slug} size={34} />
                <div>
                  <ClubLink slug={highlights.bestAttack.slug}>
                    <b>{lang === "th" ? highlights.bestAttack.nameTh : highlights.bestAttack.name}</b>
                  </ClubLink>
                  <small>
                    {formatDecimal(highlights.bestAttack.perMatch)}{" "}
                    {lang === "th"
                      ? `ประตู/นัด (${formatInt(highlights.bestAttack.mp)} นัด)`
                      : `GF/match (${formatInt(highlights.bestAttack.mp)} MP)`}
                  </small>
                </div>
                <em>{formatInt(highlights.bestAttack.gf)}</em>
              </div>
            </article>

            <article className="dx-recap-hlcard" style={clubVars(highlights.bestDefense.color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "เกมรับเหนียวแน่นสุด (17 ทีมเต็มปี)" : "Best Defense (Full-Year)"}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={highlights.bestDefense.slug} size={34} />
                <div>
                  <ClubLink slug={highlights.bestDefense.slug}>
                    <b>{lang === "th" ? highlights.bestDefense.nameTh : highlights.bestDefense.name}</b>
                  </ClubLink>
                  <small>
                    {lang === "th"
                      ? `เสีย ${formatDecimal(highlights.bestDefense.perMatch)} ประตู/นัด (${formatInt(highlights.bestDefense.mp)} นัด)`
                      : `${formatDecimal(highlights.bestDefense.perMatch)} GA/match (${formatInt(highlights.bestDefense.mp)} MP)`}
                  </small>
                </div>
                <em>{formatInt(highlights.bestDefense.ga)}</em>
              </div>
            </article>

            <article className="dx-recap-hlcard" style={clubVars(highlights.mostCleanSheets.clubs[0].color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "คลีนชีตมากที่สุด (ครองอันดับ 1 ร่วม)" : "Most Clean Sheets (Tied)"}
              </span>
              <div className="dx-recap-hl-main">
                <div className="dx-recap-dualcrest">
                  {highlights.mostCleanSheets.clubs.map((cl) => (
                    <Crest key={cl.slug} slug={cl.slug} size={28} />
                  ))}
                </div>
                <div>
                  <b>
                    {highlights.mostCleanSheets.clubs
                      .map((cl) => (lang === "th" ? cl.nameTh : cl.name))
                      .join(" & ")}
                  </b>
                  <small>
                    {formatPercent(highlights.mostCleanSheets.clubs[0].pct)}{" "}
                    {lang === "th"
                      ? `จาก ${formatInt(highlights.mostCleanSheets.clubs[0].mp)} นัด`
                      : `in ${formatInt(highlights.mostCleanSheets.clubs[0].mp)} MP`}
                  </small>
                </div>
                <em>{formatInt(highlights.mostCleanSheets.cleanSheets)}</em>
              </div>
            </article>

            <article className="dx-recap-hlcard" style={clubVars(highlights.bestHome.color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "ฟอร์มในบ้านดีที่สุด" : "Best Home Record"}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={highlights.bestHome.slug} size={34} />
                <div>
                  <ClubLink slug={highlights.bestHome.slug}>
                    <b>{lang === "th" ? highlights.bestHome.nameTh : highlights.bestHome.name}</b>
                  </ClubLink>
                  <small>
                    {formatInt(highlights.bestHome.w)}-{formatInt(highlights.bestHome.d)}-{formatInt(highlights.bestHome.l)} ·{" "}
                    {formatDecimal(highlights.bestHome.ppg)} PPG ({formatInt(highlights.bestHome.mp)}{" "}
                    {lang === "th" ? "นัด" : "MP"})
                  </small>
                </div>
                <em>{formatInt(highlights.bestHome.pts)}</em>
              </div>
            </article>

            <article className="dx-recap-hlcard" style={clubVars(highlights.bestAway.color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "ฟอร์มเกมเยือนดีที่สุด" : "Best Away Record"}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={highlights.bestAway.slug} size={34} />
                <div>
                  <ClubLink slug={highlights.bestAway.slug}>
                    <b>{lang === "th" ? highlights.bestAway.nameTh : highlights.bestAway.name}</b>
                  </ClubLink>
                  <small>
                    {formatInt(highlights.bestAway.w)}-{formatInt(highlights.bestAway.d)}-{formatInt(highlights.bestAway.l)} ·{" "}
                    {formatDecimal(highlights.bestAway.ppg)} PPG ({formatInt(highlights.bestAway.mp)}{" "}
                    {lang === "th" ? "นัด" : "MP"})
                  </small>
                </div>
                <em>{formatInt(highlights.bestAway.pts)}</em>
              </div>
            </article>

            <article className="dx-recap-hlcard" style={clubVars(highlights.longestWinStreak.color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "ชนะรวดยาวสุด & 0 เสมอทั้งปี" : "Longest Win Streak & 0 Draws"}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={highlights.longestWinStreak.slug} size={34} />
                <div>
                  <ClubLink slug={highlights.longestWinStreak.slug}>
                    <b>
                      {lang === "th"
                        ? highlights.longestWinStreak.nameTh
                        : highlights.longestWinStreak.name}
                    </b>
                  </ClubLink>
                  <small>
                    {formatDateShort(highlights.longestWinStreak.fromDate, lang)} –{" "}
                    {formatDateShort(highlights.longestWinStreak.toDate, lang)} ·{" "}
                    {lang === "th"
                      ? `ไม่เสมอเลยตลอด ${formatInt(highlights.longestWinStreak.zeroDrawsMp)} นัด`
                      : `0 draws in ${formatInt(highlights.longestWinStreak.zeroDrawsMp)} MP`}
                  </small>
                </div>
                <em>{formatInt(highlights.longestWinStreak.length)}W</em>
              </div>
            </article>

            <article className="dx-recap-hlcard" style={clubVars(highlights.roadAnomaly.color)}>
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? "เก็บแต้มเกมเยือนมากกว่าในบ้าน" : "Better Away Than Home"}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={highlights.roadAnomaly.slug} size={34} />
                <div>
                  <ClubLink slug={highlights.roadAnomaly.slug}>
                    <b>{lang === "th" ? highlights.roadAnomaly.nameTh : highlights.roadAnomaly.name}</b>
                  </ClubLink>
                  <small>
                    {lang === "th"
                      ? `เยือน ${formatInt(highlights.roadAnomaly.awayPts)} แต้ม (${highlights.roadAnomaly.awayRecord}) vs เหย้า ${formatInt(highlights.roadAnomaly.homePts)} แต้ม (${highlights.roadAnomaly.homeRecord})`
                      : `Away ${formatInt(highlights.roadAnomaly.awayPts)} pts (${highlights.roadAnomaly.awayRecord}) vs Home ${formatInt(highlights.roadAnomaly.homePts)} pts (${highlights.roadAnomaly.homeRecord})`}
                  </small>
                </div>
                <em>+{formatInt(highlights.roadAnomaly.awayPts - highlights.roadAnomaly.homePts)}</em>
              </div>
            </article>
          </div>

          {/* Match Highlights: Highest-Scoring + Biggest Wins */}
          <div className="dx-grid2 dx-recap-matches-grid">
            <div>
              <div className="dx-sechead">
                <h3>
                  {lang === "th"
                    ? "แมตช์ยิงประตูรวมมากที่สุด"
                    : "Highest-Scoring Matches"}
                </h3>
                <span className="dx-badge">
                  {lang === "th"
                    ? `${formatInt(highlights.highestScoringMatches.length)} นัด (7+ ประตู)`
                    : `${formatInt(highlights.highestScoringMatches.length)} matches (7+ goals)`}
                </span>
              </div>
              <ul className="dx-recap-matchlist">
                {visibleHighScoring.map((m) => (
                  <MatchHighlightItem
                    key={m.id}
                    match={m}
                    lang={lang}
                    badgeText={
                      lang === "th"
                        ? `${formatInt(m.totalGoals)} ประตู`
                        : `${formatInt(m.totalGoals)} goals`
                    }
                  />
                ))}
              </ul>
              {highlights.highestScoringMatches.length > 6 && (
                <button
                  type="button"
                  className="dx-btn dx-btn-sm dx-recap-morebtn"
                  onClick={() => setShowAllHighScoring((v) => !v)}
                >
                  {showAllHighScoring ? (
                    <>
                      <ChevronUp size={15} aria-hidden />
                      <span>{lang === "th" ? "แสดงน้อยลง" : "Show fewer"}</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown size={15} aria-hidden />
                      <span>
                        {lang === "th"
                          ? `แสดงครบทั้งหมด ${formatInt(highlights.highestScoringMatches.length)} นัด (7+ ประตู)`
                          : `Show all ${formatInt(highlights.highestScoringMatches.length)} matches (7+ goals)`}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div>
              <div className="dx-sechead">
                <h3>
                  {lang === "th"
                    ? "ชัยชนะขาดลอยที่สุด (ผลต่าง 5+ ประตู)"
                    : "Biggest Winning Margins (5+ Goals)"}
                </h3>
                <span className="dx-badge">
                  {lang === "th"
                    ? `${formatInt(highlights.biggestWins.length)} นัด`
                    : `${formatInt(highlights.biggestWins.length)} matches`}
                </span>
              </div>
              <ul className="dx-recap-matchlist">
                {highlights.biggestWins.map((m) => (
                  <MatchHighlightItem
                    key={`win-${m.id}`}
                    match={m}
                    lang={lang}
                    badgeText={`+${formatInt(m.margin)}`}
                  />
                ))}
              </ul>
            </div>
          </div>
        </section>

          {/* Expanded 5 Verified Deep-Dive Sections */}
        <Recap2026DeepDive lang={lang} />

        {/* (e) Methodology & Sources */}
        <section id="methodology" className="dx-recap-meth" aria-labelledby="heading-methodology">
          <h2 id="heading-methodology">
            {lang === "th" ? "ระเบียบวิธีและแหล่งข้อมูล" : "Methodology & Sources"}
          </h2>

          <div className="dx-grid2 dx-recap-meth-grid">
            <div className="dx-recap-meth-col">
              <h3>{lang === "th" ? "ขอบเขตและวิธีคำนวณ" : "Scope & Verification"}</h3>
              <ul className="dx-recap-meth-list">
                <li>
                  <strong>{lang === "th" ? "ช่วงเวลา:" : "Calendar Window:"}</strong>{" "}
                  {lang === "th"
                    ? `นับเฉพาะเกมลาลีกาที่แข่งขันจบระหว่าง 1 ม.ค. – 31 ธ.ค. 2026 ตามวันที่ท้องถิ่นสเปน (Europe/Madrid) ครอบคลุม 209 นัดช่วงท้ายฤดูกาล 2025/26 และ 172 นัดช่วงต้นฤดูกาล 2026/27 รวม 381 นัด (1,111 ประตู) ไม่รวมโกปา เดล เรย์, ซูเปร์โกปา, บอลยุโรป หรือทีมชาติ`
                    : `Includes only completed La Liga matches played between Jan 1 and Dec 31, 2026 (Europe/Madrid local dates): 209 matches from 2025/26 and 172 from 2026/27 (381 total matches, 1,111 goals). Copa del Rey, Supercopa, UEFA competitions, and internationals are excluded.`}
                </li>
                <li>
                  <strong>
                    {lang === "th" ? "ตารางคะแนน สถิติต่อเนื่อง เหย้า/เยือน มินิลีก และไฮไลต์:" : "Standings, Streaks, H1/H2, Home/Away & Mini-Leagues:"}
                  </strong>{" "}
                  {lang === "th"
                    ? "คำนวณใหม่ทั้งหมดจากบันทึกผลการแข่งขันลาลีกาในคลังข้อมูลครบ 381/381 นัด (2025/26 และ 2026/27) ครบ 23 สโมสร และตรวจสอบตารางตรงกับ EuroStandings และ Cadena SER"
                    : "Recomputed directly from all 381/381 local 2025/26 and 2026/27 La Liga fixture logs across all 23 clubs, reconciled against EuroStandings and Cadena SER year-end figures."}
                </li>
                <li>
                  <strong>
                    {lang === "th" ? "xG รายนัด คัมแบ็ก ประตูท้ายเกม แฮตทริก พลิกล็อก จุดโทษ & ใบเหลืองแดง:" : "Match xG, Comebacks, Late Goals, Hat-Tricks, Upsets & Cards:"}
                  </strong>{" "}
                  {lang === "th"
                    ? `คำนวณตรงจากไฟล์รายงานแมตช์ละเอียดในคลังข้อมูลที่มีครบ ${formatInt(win.detailedMatches)}/${formatInt(win.totalMatches)} นัด (ครบ 100% ของครึ่งหลังปี 2026 ฤดูกาล 2026/27: xG จาก Sofascore ${formatInt(win.xgSofascore)} นัด + FotMob ${formatInt(win.xgFotmob)} นัด และไทม์ไลน์เหตุการณ์รายนาทีครบ 172 นัด; ช่วงครึ่งแรก 209 นัดของ 2025/26 ไม่มีข้อมูล xG/เหตุการณ์รายนาทีในระบบจึงไม่คาดเดาตัวเลข) ทั้งนี้ ยอดใบเหลือง/ใบแดงนับจากเหตุการณ์ผู้เล่นในสนาม (${formatInt(RECAP_2026.upsetsAndDiscipline.totalYellows)} เหลือง / ${formatInt(RECAP_2026.upsetsAndDiscipline.totalReds)} แดง) และรวมชื่อนักเตะที่สะกดต่างกันข้ามแหล่งข้อมูลแล้ว`
                    : `Computed strictly from local detailed match reports covering ${formatInt(win.detailedMatches)}/${formatInt(win.totalMatches)} matches (100% of H2 2026 / 2026–27: ${formatInt(win.xgSofascore)} Sofascore + ${formatInt(win.xgFotmob)} FotMob xG overlays and 172 minute-by-minute event timelines; H1 2025/26 lacks local match-level xG/event logs, so no H1 figures are extrapolated). Card leaders use on-pitch player event logs (${formatInt(RECAP_2026.upsetsAndDiscipline.totalYellows)} yellows / ${formatInt(RECAP_2026.upsetsAndDiscipline.totalReds)} reds) with cross-provider name normalization.`}
                </li>
                <li>
                  <strong>
                    {lang === "th" ? "สถิตินักเตะรายบุคคล:" : "Individual Player Leaderboards:"}
                  </strong>{" "}
                  {lang === "th"
                    ? "เนื่องจากคลังข้อมูลนักเตะในเครื่องเป็นยอดรวมระดับฤดูกาล ไม่ใช่บันทึกเหตุการณ์รายนัดครบทั้งสองช่วงของปี สถิติราชาเกมรุกและตัวเศษ G+A จึงอ้างอิงจาก StatMuse calendar-year query (ใช้เกณฑ์ credited assists ของ StatMuse สม่ำเสมอ) และตรวจสอบไขว้กับ Sports Illustrated และ SofaScore ทั้งนี้ บทความ SI มีข้อความบรรยายระบุราฟินญ่า 28 ประตู แต่ตารางอันดับของ SI และ StatMuse ตรงกันที่ 30 ประตู จึงยึดตัวเลขที่ตรงกันทั้งสองตาราง"
                    : "Because local player dumps store season-level aggregates rather than complete Jan–Dec match-by-match player event logs, Attacking Kings totals and G+A numerators come from StatMuse calendar-year La Liga queries (using StatMuse's credited-assist convention consistently), cross-checked against Sports Illustrated and SofaScore. Note: Sports Illustrated's prose mentions 28 goals for Raphinha while its ranking table and StatMuse both list 30; this page uses the concordant ranking-table figure (30)."}
                </li>
                <li>
                  <strong>
                    {lang === "th" ? "เกณฑ์เดอะแบกและการย้ายทีม:" : "Team Carriers & Transfers:"}
                  </strong>{" "}
                  {lang === "th"
                    ? "จำกัดเฉพาะนักเตะที่มี G+A ≥ 12 และระบุสโมสรได้ชัดเจน ไม่รวมยอดข้ามสโมสรให้ทีมปัจจุบัน หากไม่มีข้อมูลแยกสโมสรที่พิสูจน์ได้จะถูกตัดออกจากการจัดอันดับ ค่าทศนิยมทั้งหมดปัด 2 ตำแหน่งตามมาตรฐานเว็บ"
                    : "Team Carriers requires G+A ≥ 12 with verified single-club attribution; players who switched league clubs mid-year without verified club-split calendar data are excluded rather than misattributed. All percentages and per-match rates are rounded strictly to 2 decimal places."}
                </li>
              </ul>
            </div>

            <div className="dx-recap-meth-col">
              <h3>{lang === "th" ? "แหล่งอ้างอิงภายนอก" : "Verified External Sources"}</h3>
              <ul className="dx-recap-sources">
                {sources
                  .filter((src) => isSafeExternalUrl(src.url))
                  .map((src) => (
                    <li key={src.id}>
                      <a href={src.url} target="_blank" rel="noopener noreferrer">
                        <span>{lang === "th" ? src.labelTh : src.labelEn}</span>
                        <ExternalLink size={15} aria-hidden />
                      </a>
                    </li>
                  ))}
              </ul>
              <div className="dx-recap-meth-foot">
                <Link prefetch={false} href="/" className="dx-btn dx-btn-solid">
                  <ArrowLeft size={16} aria-hidden />
                  <span>
                    {lang === "th"
                      ? "กลับไปดูตารางฤดูกาล 2026–27"
                      : "Back to 2026–27 La Liga Home"}
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
