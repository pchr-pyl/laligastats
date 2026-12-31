"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import {
  formatDateShort,
  formatDecimal,
  formatInt,
  formatSignedDecimal,
  formatSignedInt,
} from "@/lib/format";
import { clubVars } from "@/lib/dx/theme";
import { ClubLink, Crest, MatchLink, Tabs } from "@/components/dx/bits";
import { RECAP_2026 } from "@/data/recap2026";

type XgFilter = "top5" | "bottom5" | "all";
type ComebackTab = "won" | "dropped";
type LateTab = "scored" | "conceded";
type HalfView = "movers" | "all";
type HaTab = "home" | "away" | "split";
type DiscTab = "penalties" | "clubs" | "players";

function CoverageBadge({
  lang,
  covered,
  total,
  labelEn,
  labelTh,
}: {
  lang: "en" | "th";
  covered: number;
  total: number;
  labelEn: string;
  labelTh: string;
}) {
  return (
    <span className="dx-badge dx-recap-covbadge">
      {formatInt(covered)}/{formatInt(total)} {lang === "th" ? labelTh : labelEn}
    </span>
  );
}

export function Recap2026DeepDive({ lang }: { lang: "en" | "th" }) {
  const {
    xgPerformance,
    comebacksDrama,
    streaksAndHalves,
    fortressAndKillers,
    upsetsAndDiscipline,
  } = RECAP_2026;

  // Section 1 state
  const [attView, setAttView] = useState<XgFilter>("top5");
  const [defView, setDefView] = useState<XgFilter>("top5");

  // Section 2 state
  const [cbTab, setCbTab] = useState<ComebackTab>("won");
  const [lateTab, setLateTab] = useState<LateTab>("scored");

  // Section 3 state
  const [halfView, setHalfView] = useState<HalfView>("movers");

  // Section 4 state
  const [haTab, setHaTab] = useState<HaTab>("home");

  // Section 5 state
  const [discTab, setDiscTab] = useState<DiscTab>("penalties");

  const attRows = useMemo(() => {
    const all = [...xgPerformance.byAttack];
    if (attView === "top5") return all.slice(0, 5);
    if (attView === "bottom5") return all.slice(-5).reverse();
    return all;
  }, [attView, xgPerformance.byAttack]);

  const defRows = useMemo(() => {
    const all = [...xgPerformance.byDefense];
    if (defView === "top5") return all.slice(0, 5);
    if (defView === "bottom5") return all.slice(-5).reverse();
    return all;
  }, [defView, xgPerformance.byDefense]);

  const maxAttDelta = Math.max(
    1,
    ...xgPerformance.byAttack.map((r) => Math.abs(r.gfMinusXg))
  );
  const maxDefDelta = Math.max(
    1,
    ...xgPerformance.byDefense.map((r) => Math.abs(r.xgaMinusGa))
  );

  const maxMonthGpm = Math.max(
    1,
    ...streaksAndHalves.monthly.map((m) => m.goalsPerMatch)
  );
  const peakMonth = [...streaksAndHalves.monthly].sort(
    (a, b) => b.goalsPerMatch - a.goalsPerMatch
  )[0];

  const improvedTop5 = streaksAndHalves.twoHalves.slice(0, 5);
  const droppedTop5 = [...streaksAndHalves.twoHalves].slice(-5).reverse();

  const cbRows =
    cbTab === "won"
      ? comebacksDrama.wonFromBehind
      : comebacksDrama.droppedFromAhead;
  const maxCb = Math.max(
    1,
    ...cbRows.map((r) => (cbTab === "won" ? r.wonFromBehind : r.droppedFromAhead))
  );

  const lateRows =
    lateTab === "scored"
      ? comebacksDrama.lateScored
      : comebacksDrama.lateConceded;
  const maxLate = Math.max(
    1,
    ...lateRows.map((r) => (lateTab === "scored" ? r.late85For : r.late85Against))
  );

  const earliest = comebacksDrama.earliestGoal;
  const latestTop = comebacksDrama.latestWinners[0];

  return (
    <>
      {/* (1) xG Over/Underperformers */}
      <section id="xg-performance" aria-labelledby="heading-xg-performance">
        <div className="dx-sechead">
          <div>
            <h2 id="heading-xg-performance">
              {lang === "th"
                ? "ความคม & เหนียวแน่นเกินคาด (xG)"
                : "xG Over & Underperformers"}
            </h2>
            <p className="dx-lede">
              {lang === "th"
                ? `เปรียบเทียบประตูจริงกับค่า xG จากแมตช์ที่มีข้อมูล xG รายนัดในระบบ (${formatInt(xgPerformance.coverageMatches)}/${formatInt(xgPerformance.total2026Matches)} นัด — ครบ 100% ของครึ่งหลังปี 2026 ฤดูกาล 2026/27: Sofascore ${formatInt(xgPerformance.sofascoreCount)} + FotMob ${formatInt(xgPerformance.fotmobCount)} นัด; ครึ่งแรก 2025/26 ไม่มี xG รายนัดในคลังข้อมูล)`
                : `Goals vs Expected Goals computed strictly from verified local match xG (${formatInt(xgPerformance.coverageMatches)}/${formatInt(xgPerformance.total2026Matches)} matches — 100% of H2 2026 / 2026–27: ${formatInt(xgPerformance.sofascoreCount)} Sofascore + ${formatInt(xgPerformance.fotmobCount)} FotMob; H1 2025/26 matches lack local match-level xG).`}
            </p>
          </div>
          <CoverageBadge
            lang={lang}
            covered={xgPerformance.coverageMatches}
            total={xgPerformance.total2026Matches}
            labelEn="matches (H2 2026 xG)"
            labelTh="นัด (xG ครึ่งปีหลัง)"
          />
        </div>

        <div className="dx-grid2 dx-recap-deepgrid">
          {/* Attack: GF - xG */}
          <article className="dx-recap-panel">
            <div className="dx-recap-panel-head">
              <div>
                <h3>
                  {lang === "th"
                    ? "ความคมเกมรุก (ประตู − xG)"
                    : "Finishing Efficiency (GF − xG)"}
                </h3>
                <p>
                  {lang === "th"
                    ? "ค่าบวก = ยิงได้มากกว่าคาด (คมสุด) · ค่าลบ = ยิงต่ำกว่าคาด (เปลืองโอกาส)"
                    : "Positive = clinical finishing above xG · Negative = wasteful below xG"}
                </p>
              </div>
              <Tabs<XgFilter>
                label={lang === "th" ? "ตัวกรองความคมเกมรุก" : "Finishing filter"}
                value={attView}
                onChange={setAttView}
                options={[
                  { v: "top5", label: lang === "th" ? "คมสุด" : "Clinical" },
                  { v: "bottom5", label: lang === "th" ? "เปลืองสุด" : "Wasteful" },
                  { v: "all", label: lang === "th" ? "ทั้ง 20 ทีม" : "All 20" },
                ]}
              />
            </div>

            <ol className="dx-recap-xglist">
              {attRows.map((row) => {
                const pos = row.gfMinusXg >= 0;
                const pct = Math.min(100, (Math.abs(row.gfMinusXg) / maxAttDelta) * 100);
                return (
                  <li key={row.slug}>
                    <div className="dx-recap-xgrow">
                      <ClubLink slug={row.slug} className="dx-recap-xgclub">
                        <Crest slug={row.slug} size={22} />
                        <span className="dx-trunc">
                          {lang === "th" ? row.nameTh : row.name}
                        </span>
                      </ClubLink>
                      <span className="dx-recap-xgmeta">
                        {formatInt(row.gf)} {lang === "th" ? "ประตู" : "GF"} · {formatDecimal(row.xg)} xG
                      </span>
                      <strong className={pos ? "dx-tone-up" : "dx-tone-down"}>
                        {formatSignedDecimal(row.gfMinusXg)}
                      </strong>
                    </div>
                    <div className="dx-recap-xgbar" aria-hidden>
                      <i
                        className={pos ? "dx-recap-xgfill-up" : "dx-recap-xgfill-down"}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </article>

          {/* Defense: xGA - GA */}
          <article className="dx-recap-panel">
            <div className="dx-recap-panel-head">
              <div>
                <h3>
                  {lang === "th"
                    ? "เกมรับ & โกลเหนียวแน่น (xGA − เสียจริง)"
                    : "Defensive / GK Resilience (xGA − GA)"}
                </h3>
                <p>
                  {lang === "th"
                    ? "ค่าบวก = เสียน้อยกว่าที่คาด (เซฟ/ต้านทานดี) · ค่าลบ = เสียมากกว่าที่คาด"
                    : "Positive = conceded fewer than expected · Negative = leaked more than xGA"}
                </p>
              </div>
              <Tabs<XgFilter>
                label={lang === "th" ? "ตัวกรองเกมรับ xGA" : "Defense filter"}
                value={defView}
                onChange={setDefView}
                options={[
                  { v: "top5", label: lang === "th" ? "เหนียวสุด" : "Resilient" },
                  { v: "bottom5", label: lang === "th" ? "รั่วสุด" : "Leaked" },
                  { v: "all", label: lang === "th" ? "ทั้ง 20 ทีม" : "All 20" },
                ]}
              />
            </div>

            <ol className="dx-recap-xglist">
              {defRows.map((row) => {
                const pos = row.xgaMinusGa >= 0;
                const pct = Math.min(100, (Math.abs(row.xgaMinusGa) / maxDefDelta) * 100);
                return (
                  <li key={row.slug}>
                    <div className="dx-recap-xgrow">
                      <ClubLink slug={row.slug} className="dx-recap-xgclub">
                        <Crest slug={row.slug} size={22} />
                        <span className="dx-trunc">
                          {lang === "th" ? row.nameTh : row.name}
                        </span>
                      </ClubLink>
                      <span className="dx-recap-xgmeta">
                        {formatInt(row.ga)} {lang === "th" ? "เสีย" : "GA"} · {formatDecimal(row.xga)} xGA
                      </span>
                      <strong className={pos ? "dx-tone-up" : "dx-tone-down"}>
                        {formatSignedDecimal(row.xgaMinusGa)}
                      </strong>
                    </div>
                    <div className="dx-recap-xgbar" aria-hidden>
                      <i
                        className={pos ? "dx-recap-xgfill-up" : "dx-recap-xgfill-down"}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </article>
        </div>
      </section>

      {/* (2) Comeback Kings & Late Drama */}
      <section id="comebacks-drama" aria-labelledby="heading-comebacks-drama">
        <div className="dx-sechead">
          <div>
            <h2 id="heading-comebacks-drama">
              {lang === "th"
                ? "ราชาคัมแบ็ก & ดราม่าท้ายเกม"
                : "Comeback Kings & Late Drama"}
            </h2>
            <p className="dx-lede">
              {lang === "th"
                ? `แต้มที่พลิกเก็บได้จากสถานการณ์ตามหลัง แต้มที่หลุดมือตอนนำอยู่ ประตูนาที 85+ / 90+ รวมถึงประตูเร็วที่สุดและประตูชัยท้ายเกมที่สุด — คำนวณจากไทม์ไลน์เหตุการณ์รายนาที (${formatInt(comebacksDrama.coverageMatches)}/${formatInt(comebacksDrama.total2026Matches)} นัด ครึ่งหลังปี 2026)`
                : `Points rescued from losing positions, points dropped from winning positions, 85+/90+ late goals, plus the earliest goal and latest match-winner — computed from minute-by-minute event logs (${formatInt(comebacksDrama.coverageMatches)}/${formatInt(comebacksDrama.total2026Matches)} matches, H2 2026).`}
            </p>
          </div>
          <CoverageBadge
            lang={lang}
            covered={comebacksDrama.coverageMatches}
            total={comebacksDrama.total2026Matches}
            labelEn="matches (H2 event logs)"
            labelTh="นัด (ไทม์ไลน์ครึ่งปีหลัง)"
          />
        </div>

        {/* Earliest Goal & Latest Match-Winner Spotlights */}
        <div className="dx-grid2 dx-recap-deepgrid">
          <MatchLink id={earliest.matchId} className="dx-recap-spotcard" style={clubVars(earliest.color)}>
            <span className="dx-recap-spot-kicker">
              {lang === "th" ? "ประตูเร็วที่สุด (H2 2026)" : "Earliest Goal (H2 2026)"}
            </span>
            <div className="dx-recap-spot-main">
              <strong className="dx-recap-spot-min">{earliest.minuteLabel}</strong>
              <div className="dx-recap-spot-info">
                <span className="dx-recap-spot-player">
                  <Crest slug={earliest.clubSlug} size={22} />
                  <b>{earliest.player}</b>
                </span>
                <small>
                  {lang === "th" ? earliest.homeNameTh : earliest.homeName}{" "}
                  {formatInt(earliest.homeGoals)}–{formatInt(earliest.awayGoals)}{" "}
                  {lang === "th" ? earliest.awayNameTh : earliest.awayName} ·{" "}
                  {formatDateShort(earliest.date, lang)}
                </small>
              </div>
              <ArrowUpRight size={18} aria-hidden className="dx-recap-spot-arr" />
            </div>
          </MatchLink>

          <MatchLink id={latestTop.matchId} className="dx-recap-spotcard" style={clubVars(latestTop.color)}>
            <span className="dx-recap-spot-kicker">
              {lang === "th"
                ? "ประตูชัยท้ายเกมที่สุด (H2 2026)"
                : "Latest Match-Winning Goal (H2 2026)"}
            </span>
            <div className="dx-recap-spot-main">
              <strong className="dx-recap-spot-min">{latestTop.minuteLabel}</strong>
              <div className="dx-recap-spot-info">
                <span className="dx-recap-spot-player">
                  <Crest slug={latestTop.clubSlug} size={22} />
                  <b>{latestTop.player}</b>
                </span>
                <small>
                  {lang === "th" ? latestTop.homeNameTh : latestTop.homeName}{" "}
                  {formatInt(latestTop.homeGoals)}–{formatInt(latestTop.awayGoals)}{" "}
                  {lang === "th" ? latestTop.awayNameTh : latestTop.awayName} ·{" "}
                  {formatDateShort(latestTop.date, lang)}
                </small>
              </div>
              <ArrowUpRight size={18} aria-hidden className="dx-recap-spot-arr" />
            </div>
          </MatchLink>
        </div>

        {/* Comeback & Late Goals Panels */}
        <div className="dx-grid2 dx-recap-deepgrid">
          <article className="dx-recap-panel">
            <div className="dx-recap-panel-head">
              <div>
                <h3>
                  {lang === "th"
                    ? "แต้มคัมแบ็ก vs แต้มหลุดมือ"
                    : "Points Rescued vs Dropped"}
                </h3>
                <p>
                  {cbTab === "won"
                    ? lang === "th"
                      ? "แต้มที่ได้จากเกมที่ตกเป็นฝ่ายตามหลังก่อน"
                      : "Points earned in matches after trailing"
                    : lang === "th"
                      ? "แต้มที่เสียไปจากเกมที่เคยขึ้นนำก่อน"
                      : "Points dropped in matches after leading"}
                </p>
              </div>
              <Tabs<ComebackTab>
                label={lang === "th" ? "สลับแต้มคัมแบ็กและหลุดมือ" : "Comeback toggle"}
                value={cbTab}
                onChange={setCbTab}
                options={[
                  { v: "won", label: lang === "th" ? "พลิกเก็บแต้ม" : "From behind" },
                  { v: "dropped", label: lang === "th" ? "ทำแต้มหลุด" : "Dropped" },
                ]}
              />
            </div>

            <ol className="dx-recap-xglist">
              {cbRows.map((row) => {
                const val = cbTab === "won" ? row.wonFromBehind : row.droppedFromAhead;
                return (
                  <li key={row.slug} style={clubVars(row.color)}>
                    <div className="dx-recap-xgrow">
                      <ClubLink slug={row.slug} className="dx-recap-xgclub">
                        <Crest slug={row.slug} size={22} />
                        <span className="dx-trunc">
                          {lang === "th" ? row.nameTh : row.name}
                        </span>
                      </ClubLink>
                      <strong className={cbTab === "won" ? "dx-tone-up" : "dx-tone-down"}>
                        {formatInt(val)} {lang === "th" ? "แต้ม" : "pts"}
                      </strong>
                    </div>
                    <div className="dx-recap-xgbar" aria-hidden>
                      <i
                        className={cbTab === "won" ? "dx-recap-xgfill-up" : "dx-recap-xgfill-down"}
                        style={{ width: `${Math.max(6, (val / maxCb) * 100)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </article>

          <article className="dx-recap-panel">
            <div className="dx-recap-panel-head">
              <div>
                <h3>
                  {lang === "th"
                    ? "ประตูช่วงท้ายเกม (นาที 85+ / 90+)"
                    : "Late Goals (85'+ & 90'+)"}
                </h3>
                <p>
                  {lateTab === "scored"
                    ? lang === "th"
                      ? "ทีมที่ยิงประตูตั้งแต่นาทีที่ 85 เป็นต้นไปมากที่สุด (พร้อมยอดทดเจ็บ 90+)"
                      : "Most goals scored from the 85th minute onward (with 90'+ stoppage-time count)"
                    : lang === "th"
                      ? "ทีมที่เสียประตูตั้งแต่นาทีที่ 85 เป็นต้นไปมากที่สุด (พร้อมยอดทดเจ็บ 90+)"
                      : "Most goals conceded from the 85th minute onward (with 90'+ stoppage-time count)"}
                </p>
              </div>
              <Tabs<LateTab>
                label={lang === "th" ? "สลับประตูท้ายเกมยิง/เสีย" : "Late goals toggle"}
                value={lateTab}
                onChange={setLateTab}
                options={[
                  { v: "scored", label: lang === "th" ? "ยิงท้ายเกม" : "Scored" },
                  { v: "conceded", label: lang === "th" ? "เสียท้ายเกม" : "Conceded" },
                ]}
              />
            </div>

            <ol className="dx-recap-xglist">
              {lateRows.map((row) => {
                const v85 = lateTab === "scored" ? row.late85For : row.late85Against;
                const v90 = lateTab === "scored" ? row.late90For : row.late90Against;
                return (
                  <li key={row.slug} style={clubVars(row.color)}>
                    <div className="dx-recap-xgrow">
                      <ClubLink slug={row.slug} className="dx-recap-xgclub">
                        <Crest slug={row.slug} size={22} />
                        <span className="dx-trunc">
                          {lang === "th" ? row.nameTh : row.name}
                        </span>
                      </ClubLink>
                      <span className="dx-badge">90&apos;+: {formatInt(v90)}</span>
                      <strong>{formatInt(v85)}</strong>
                    </div>
                    <div className="dx-recap-xgbar" aria-hidden>
                      <i
                        className="dx-recap-xgfill-club"
                        style={{ width: `${Math.max(6, (v85 / maxLate) * 100)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </article>
        </div>

        {/* Stoppage-Time Winners List */}
        <div className="dx-recap-subblock">
          <h3 className="dx-recap-subh3">
            {lang === "th"
              ? "ประตูชัยช่วงทดเจ็บสุดดราม่า (Top 6)"
              : "Latest Match-Winning Goals (Top 6)"}
          </h3>
          <ul className="dx-recap-minigrid">
            {comebacksDrama.latestWinners.map((w) => (
              <li key={`${w.matchId}-${w.player}`}>
                <MatchLink id={w.matchId} className="dx-recap-wincard">
                  <span className="dx-recap-winmin">{w.minuteLabel}</span>
                  <div className="dx-recap-winbody">
                    <span className="dx-recap-winplayer">
                      <Crest slug={w.clubSlug} size={18} />
                      <b>{w.player}</b>
                      {w.eventType === "penalty" && (
                        <span className="dx-badge">{lang === "th" ? "จุดโทษ" : "Pen"}</span>
                      )}
                    </span>
                    <small>
                      {lang === "th" ? w.homeNameTh : w.homeName} {formatInt(w.homeGoals)}–
                      {formatInt(w.awayGoals)} {lang === "th" ? w.awayNameTh : w.awayName} ·{" "}
                      {formatDateShort(w.date, lang)}
                    </small>
                  </div>
                  <ArrowUpRight size={15} aria-hidden />
                </MatchLink>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* (3) Streaks & Two-Half Story */}
      <section id="streaks-halves" aria-labelledby="heading-streaks-halves">
        <div className="dx-sechead">
          <div>
            <h2 id="heading-streaks-halves">
              {lang === "th"
                ? "สถิติต่อเนื่อง & เรื่องราวสองครึ่งปี"
                : "Streaks & Two-Half Story"}
            </h2>
            <p className="dx-lede">
              {lang === "th"
                ? "สถิติต่อเนื่องยาวนานที่สุดตลอดปี 2026 การเปลี่ยนแปลงแต้มต่อนัด (PPG) ระหว่างครึ่งแรก (ม.ค.–พ.ค. ปลาย 2025/26) กับครึ่งหลัง (ส.ค.–ธ.ค. ต้น 2026/27) ของ 17 สโมสรเต็มปี และจังหวะการยิงประตูรายเดือน"
                : "Longest runs across all 381 matches of 2026, PPG swing from H1 (Jan–May, end of 2025/26) to H2 (Aug–Dec, start of 2026/27) across the 17 full-year clubs, and month-by-month scoring pace."}
            </p>
          </div>
          <CoverageBadge
            lang={lang}
            covered={381}
            total={381}
            labelEn="matches (Full Year)"
            labelTh="นัด (ครบทั้งปี)"
          />
        </div>

        {/* 4 Streak Cards */}
        <div className="dx-recap-hlgrid">
          {[
            {
              kickerEn: "Longest Winning Streak",
              kickerTh: "ชนะติดต่อกันยาวสุด",
              top: streaksAndHalves.longestWin[0],
              runner: streaksAndHalves.longestWin[1],
              suffix: lang === "th" ? "นัด" : "W",
            },
            {
              kickerEn: "Longest Unbeaten Run",
              kickerTh: "ไม่แพ้ติดต่อกันยาวสุด",
              top: streaksAndHalves.longestUnbeaten[0],
              runner: streaksAndHalves.longestUnbeaten[1],
              suffix: lang === "th" ? "นัด" : "G",
            },
            {
              kickerEn: "Longest Clean-Sheet Streak",
              kickerTh: "คลีนชีตติดต่อกันยาวสุด",
              top: streaksAndHalves.longestCleanSheet[0],
              runner: streaksAndHalves.longestCleanSheet[1],
              suffix: "CS",
            },
            {
              kickerEn: "Longest Winless Run",
              kickerTh: "ไม่ชนะติดต่อกันยาวสุด",
              top: streaksAndHalves.longestWinless[0],
              runner: streaksAndHalves.longestWinless[1],
              suffix: lang === "th" ? "นัด" : "G",
            },
          ].map((item) => (
            <article
              key={item.kickerEn}
              className="dx-recap-hlcard"
              style={clubVars(item.top.color)}
            >
              <span className="dx-recap-hl-kicker">
                {lang === "th" ? item.kickerTh : item.kickerEn}
              </span>
              <div className="dx-recap-hl-main">
                <Crest slug={item.top.slug} size={34} />
                <div>
                  <ClubLink slug={item.top.slug}>
                    <b>{lang === "th" ? item.top.nameTh : item.top.name}</b>
                  </ClubLink>
                  <small>
                    {formatDateShort(item.top.fromDate, lang)} –{" "}
                    {formatDateShort(item.top.toDate, lang)}
                  </small>
                  <small>
                    {lang === "th" ? "อันดับ 2:" : "2nd:"}{" "}
                    {lang === "th" ? item.runner.nameTh : item.runner.name} (
                    {formatInt(item.runner.length)})
                  </small>
                </div>
                <em>
                  {formatInt(item.top.length)}
                  <small className="dx-recap-em-unit">{item.suffix}</small>
                </em>
              </div>
            </article>
          ))}
        </div>

        {/* H1 vs H2 PPG Swing */}
        <div className="dx-recap-subblock">
          <div className="dx-sechead">
            <div>
              <h3 className="dx-recap-subh3">
                {lang === "th"
                  ? "เปรียบเทียบฟอร์มครึ่งปีแรก vs ครึ่งปีหลัง (H1 → H2 PPG)"
                  : "H1 vs H2 2026 Form Swing (PPG)"}
              </h3>
              <p className="dx-note dx-recap-tightnote">
                {lang === "th"
                  ? "H1 = ม.ค.–พ.ค. 2026 (ปลาย 2025/26) · H2 = ส.ค.–ธ.ค. 2026 (ต้น 2026/27) · เฉพาะ 17 สโมสรที่ลงแข่งครบทั้งสองช่วง"
                  : "H1 = Jan–May 2026 (end of 2025/26) · H2 = Aug–Dec 2026 (start of 2026/27) · 17 full-year clubs only."}
              </p>
            </div>
            <Tabs<HalfView>
              label={lang === "th" ? "มุมมองฟอร์มสองครึ่งปี" : "Two-half view"}
              value={halfView}
              onChange={setHalfView}
              options={[
                { v: "movers", label: lang === "th" ? "ขึ้นแรง / ร่วงแรง" : "Top Movers" },
                { v: "all", label: lang === "th" ? "ครบ 17 ทีม" : "All 17" },
              ]}
            />
          </div>

          {halfView === "movers" ? (
            <div className="dx-grid2 dx-recap-deepgrid">
              <article className="dx-recap-panel">
                <h4 className="dx-recap-coltitle dx-tone-up">
                  {lang === "th" ? "พัฒนาการก้าวกระโดด (Most Improved)" : "Most Improved (H1 → H2)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {improvedTop5.map((row) => (
                    <li key={row.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={row.slug} className="dx-recap-xgclub">
                          <Crest slug={row.slug} size={22} />
                          <span className="dx-trunc">
                            {lang === "th" ? row.nameTh : row.name}
                          </span>
                        </ClubLink>
                        <span className="dx-recap-xgmeta">
                          {formatDecimal(row.h1Ppg)} → {formatDecimal(row.h2Ppg)}
                        </span>
                        <strong className="dx-tone-up">
                          {formatSignedDecimal(row.ppgDelta)}
                        </strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </article>

              <article className="dx-recap-panel">
                <h4 className="dx-recap-coltitle dx-tone-down">
                  {lang === "th" ? "ฟอร์มตกลงมากที่สุด (Biggest Drop)" : "Biggest Drop (H1 → H2)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {droppedTop5.map((row) => (
                    <li key={row.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={row.slug} className="dx-recap-xgclub">
                          <Crest slug={row.slug} size={22} />
                          <span className="dx-trunc">
                            {lang === "th" ? row.nameTh : row.name}
                          </span>
                        </ClubLink>
                        <span className="dx-recap-xgmeta">
                          {formatDecimal(row.h1Ppg)} → {formatDecimal(row.h2Ppg)}
                        </span>
                        <strong className="dx-tone-down">
                          {formatSignedDecimal(row.ppgDelta)}
                        </strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </article>
            </div>
          ) : (
            <div className="dx-scroll">
              <table className="dx-table dx-recap-table">
                <thead>
                  <tr>
                    <th scope="col" className="dx-l">{lang === "th" ? "สโมสร" : "Club"}</th>
                    <th scope="col">H1 {lang === "th" ? "(นัด)" : "(MP)"}</th>
                    <th scope="col">H1 PPG</th>
                    <th scope="col">H2 {lang === "th" ? "(นัด)" : "(MP)"}</th>
                    <th scope="col">H2 PPG</th>
                    <th scope="col">Δ PPG</th>
                  </tr>
                </thead>
                <tbody>
                  {streaksAndHalves.twoHalves.map((r) => (
                    <tr key={r.slug}>
                      <th>
                        <ClubLink slug={r.slug} className="dx-recap-clubcell">
                          <Crest slug={r.slug} size={22} />
                          <span className="dx-trunc">{lang === "th" ? r.nameTh : r.name}</span>
                        </ClubLink>
                      </th>
                      <td>{formatInt(r.h1Pts)} / {formatInt(r.h1Mp)}</td>
                      <td>{formatDecimal(r.h1Ppg)}</td>
                      <td>{formatInt(r.h2Pts)} / {formatInt(r.h2Mp)}</td>
                      <td>{formatDecimal(r.h2Ppg)}</td>
                      <td className={r.ppgDelta > 0 ? "dx-tone-up" : r.ppgDelta < 0 ? "dx-tone-down" : ""}>
                        <b>{formatSignedDecimal(r.ppgDelta)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Month-by-Month Goals / Match */}
        <div className="dx-recap-subblock">
          <div className="dx-sechead">
            <h3 className="dx-recap-subh3">
              {lang === "th"
                ? "อัตราการยิงประตูรายเดือนตลอดปี 2026"
                : "Month-by-Month Goals per Match (2026)"}
            </h3>
            <span className="dx-badge dx-badge-acc">
              {lang === "th"
                ? `สูงสุด: ${peakMonth.labelTh} (${formatDecimal(peakMonth.goalsPerMatch)} ประตู/นัด)`
                : `Peak: ${peakMonth.labelEn} (${formatDecimal(peakMonth.goalsPerMatch)} G/M)`}
            </span>
          </div>
          <ol className="dx-recap-months">
            {streaksAndHalves.monthly.map((m) => (
              <li
                key={m.month}
                data-peak={m.month === peakMonth.month || undefined}
                data-half={m.half}
              >
                <span className="dx-recap-m-val">{formatDecimal(m.goalsPerMatch)}</span>
                <div className="dx-recap-m-track" aria-hidden>
                  <i style={{ height: `${Math.max(18, (m.goalsPerMatch / maxMonthGpm) * 100)}%` }} />
                </div>
                <strong className="dx-recap-m-lbl">
                  {lang === "th" ? m.labelTh : m.labelEn}
                </strong>
                <small className="dx-recap-m-sub">
                  {formatInt(m.goals)}G / {formatInt(m.matches)}M
                </small>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* (4) Home Fortress vs Away Kings & Giant Killers */}
      <section id="fortress-killers" aria-labelledby="heading-fortress-killers">
        <div className="dx-sechead">
          <div>
            <h2 id="heading-fortress-killers">
              {lang === "th"
                ? "ป้อมปราการในบ้าน vs เจ้าแห่งเกมเยือน & แจ็คผู้ฆ่ายักษ์"
                : "Home Fortress vs Away Kings & Giant Killers"}
            </h2>
            <p className="dx-lede">
              {lang === "th"
                ? "เปรียบเทียบแต้มต่อนัดเกมเหย้า-เยือนของ 17 ทีมเต็มปี มินิลีกดวลกันเองของ Top 5 ปี 2026 และทำเนียบทีมนอก Top 5 ที่ปล้นแต้มจากกลุ่มยักษ์ใหญ่ได้มากที่สุด"
                : "Home vs away PPG splits across the 17 full-year clubs, the 2026 Top-5 head-to-head mini-league, and the Giant Killers outside the Top 5 who took the most points off them."}
            </p>
          </div>
          <CoverageBadge
            lang={lang}
            covered={381}
            total={381}
            labelEn="matches (Full Year)"
            labelTh="นัด (ครบทั้งปี)"
          />
        </div>

        {/* Home / Away / Split Panel */}
        <article className="dx-recap-panel dx-recap-deepgrid">
          <div className="dx-recap-panel-head">
            <div>
              <h3>
                {haTab === "home"
                  ? lang === "th"
                    ? "ป้อมปราการในบ้าน (Home PPG สูงสุด)"
                    : "Best Home PPG (Full-Year Clubs)"
                  : haTab === "away"
                    ? lang === "th"
                      ? "เจ้าแห่งเกมเยือน (Away PPG สูงสุด)"
                      : "Best Away PPG (Full-Year Clubs)"
                    : lang === "th"
                      ? "ส่วนต่างเหย้า vs เยือนมากที่สุด (Home − Away PPG)"
                      : "Biggest Home–Away PPG Splits"}
              </h3>
              <p>
                {haTab === "split"
                  ? lang === "th"
                    ? "ราโยและเลบันเตพึ่งพาเกมในบ้านเกิน +1.00 PPG ขณะที่บาเลนเซีย (−0.53) และเอสปันญอล (−0.22) เก็บแต้มนอกบ้านได้ดีกว่า"
                    : "Rayo Vallecano (+1.03) & Levante (+1.02) relied heavily on home form, while Valencia (-0.53) & Espanyol (-0.22) outperformed on the road."
                  : lang === "th"
                    ? "คัดเฉพาะ 17 สโมสรที่ลงเล่นลาลีกาครบทั้งปีปฏิทิน 2026"
                    : "Filtered to the 17 full-year La Liga clubs in 2026."}
              </p>
            </div>
            <Tabs<HaTab>
              label={lang === "th" ? "ตัวเลือกสถิติเหย้าเยือน" : "Home/Away split view"}
              value={haTab}
              onChange={setHaTab}
              options={[
                { v: "home", label: lang === "th" ? "เหย้าดีสุด" : "Best Home" },
                { v: "away", label: lang === "th" ? "เยือนดีสุด" : "Best Away" },
                { v: "split", label: lang === "th" ? "ต่างสุด" : "Biggest Split" },
              ]}
            />
          </div>

          {haTab === "split" ? (
            <div className="dx-grid2">
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "เก่งในบ้านกว่าเยือนมากสุด" : "Most Home-Heavy"}
                </h4>
                <ol className="dx-recap-xglist">
                  {fortressAndKillers.biggestHomeHeavy.map((r) => (
                    <li key={r.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={r.slug} className="dx-recap-xgclub">
                          <Crest slug={r.slug} size={22} />
                          <span className="dx-trunc">{lang === "th" ? r.nameTh : r.name}</span>
                        </ClubLink>
                        <span className="dx-recap-xgmeta">
                          H {formatDecimal(r.homePpg)} · A {formatDecimal(r.awayPpg)}
                        </span>
                        <strong className="dx-tone-up">{formatSignedDecimal(r.ppgSplit)}</strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "เก่งเกมเยือนกว่าในบ้าน" : "Better Away Than Home"}
                </h4>
                <ol className="dx-recap-xglist">
                  {fortressAndKillers.betterAway.filter((r) => r.ppgSplit < 0).map((r) => (
                    <li key={r.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={r.slug} className="dx-recap-xgclub">
                          <Crest slug={r.slug} size={22} />
                          <span className="dx-trunc">{lang === "th" ? r.nameTh : r.name}</span>
                        </ClubLink>
                        <span className="dx-recap-xgmeta">
                          H {formatDecimal(r.homePpg)} · A {formatDecimal(r.awayPpg)}
                        </span>
                        <strong className="dx-tone-down">{formatSignedDecimal(r.ppgSplit)}</strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <ol className="dx-recap-xglist">
              {(haTab === "home"
                ? fortressAndKillers.bestHomePpg
                : fortressAndKillers.bestAwayPpg
              ).map((r) => {
                const ppg = haTab === "home" ? r.homePpg : r.awayPpg;
                const rec = haTab === "home" ? r.homeRecord : r.awayRecord;
                const pts = haTab === "home" ? r.homePts : r.awayPts;
                const mp = haTab === "home" ? r.homeMp : r.awayMp;
                return (
                  <li key={r.slug} style={clubVars(r.color)}>
                    <div className="dx-recap-xgrow">
                      <ClubLink slug={r.slug} className="dx-recap-xgclub">
                        <Crest slug={r.slug} size={22} />
                        <span className="dx-trunc">{lang === "th" ? r.nameTh : r.name}</span>
                      </ClubLink>
                      <span className="dx-recap-xgmeta">
                        {rec} · {formatInt(pts)} {lang === "th" ? "แต้ม" : "pts"} ({formatInt(mp)}M)
                      </span>
                      <strong>{formatDecimal(ppg)} PPG</strong>
                    </div>
                    <div className="dx-recap-xgbar" aria-hidden>
                      <i
                        className="dx-recap-xgfill-club"
                        style={{ width: `${Math.min(100, (ppg / 3) * 100)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </article>

        {/* Top-5 Mini-League & Giant Killers */}
        <div className="dx-grid2 dx-recap-deepgrid">
          <article className="dx-recap-panel">
            <div className="dx-recap-panel-head">
              <div>
                <h3>
                  {lang === "th"
                    ? "มินิลีก Top 5 ดวลกันเอง"
                    : "Top-5 Head-to-Head Mini-League"}
                </h3>
                <p>
                  {lang === "th"
                    ? `ผลงานเฉพาะ ${formatInt(fortressAndKillers.top5H2hMatches)} นัดที่ บาร์เซโลนา, เรอัล มาดริด, อัตเลติโก, บียาร์เรอัล และเบติส พบกันเองในปี 2026`
                    : `${formatInt(fortressAndKillers.top5H2hMatches)} head-to-head matches among the 2026 Top 5 (Barcelona, Real Madrid, Atlético, Villarreal, Real Betis).`}
                </p>
              </div>
            </div>
            <div className="dx-scroll">
              <table className="dx-table dx-recap-table dx-recap-minitable">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col" className="dx-l">{lang === "th" ? "สโมสร" : "Club"}</th>
                    <th scope="col">{lang === "th" ? "นัด" : "MP"}</th>
                    <th scope="col">{lang === "th" ? "ช-ส-พ" : "W-D-L"}</th>
                    <th scope="col">{lang === "th" ? "ต่าง" : "GD"}</th>
                    <th scope="col">{lang === "th" ? "แต้ม" : "Pts"}</th>
                    <th scope="col">PPG</th>
                  </tr>
                </thead>
                <tbody>
                  {fortressAndKillers.top5MiniLeague.map((r, idx) => (
                    <tr key={r.slug}>
                      <td className="dx-pos">{formatInt(idx + 1)}</td>
                      <th>
                        <ClubLink slug={r.slug} className="dx-recap-clubcell">
                          <Crest slug={r.slug} size={22} />
                          <span className="dx-trunc">{lang === "th" ? r.nameTh : r.name}</span>
                        </ClubLink>
                      </th>
                      <td>{formatInt(r.mp)}</td>
                      <td>{formatInt(r.w)}-{formatInt(r.d)}-{formatInt(r.l)}</td>
                      <td className={r.gd > 0 ? "dx-tone-up" : r.gd < 0 ? "dx-tone-down" : ""}>
                        {formatSignedInt(r.gd)}
                      </td>
                      <td className="dx-pts">{formatInt(r.pts)}</td>
                      <td className="dx-recap-ppg">{formatDecimal(r.ppg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="dx-recap-panel">
            <div className="dx-recap-panel-head">
              <div>
                <h3>
                  {lang === "th"
                    ? "แจ็คผู้ฆ่ายักษ์ (Giant Killers 2026)"
                    : "Giant Killers 2026"}
                </h3>
                <p>
                  {lang === "th"
                    ? "สโมสรนอกกลุ่ม Top 5 ที่เก็บแต้มจากทีม Top 5 ปี 2026 ได้มากที่สุด"
                    : "Non-Top-5 clubs that took the most points off the 2026 Top 5."}
                </p>
              </div>
            </div>
            <div className="dx-scroll">
              <table className="dx-table dx-recap-table dx-recap-minitable">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col" className="dx-l">{lang === "th" ? "สโมสร" : "Club"}</th>
                    <th scope="col">{lang === "th" ? "นัด" : "MP"}</th>
                    <th scope="col">{lang === "th" ? "ช-ส-พ" : "W-D-L"}</th>
                    <th scope="col">{lang === "th" ? "แต้ม" : "Pts"}</th>
                    <th scope="col">PPG</th>
                  </tr>
                </thead>
                <tbody>
                  {fortressAndKillers.giantKillers.slice(0, 6).map((r, idx) => (
                    <tr key={r.slug}>
                      <td className="dx-pos">{formatInt(idx + 1)}</td>
                      <th>
                        <ClubLink slug={r.slug} className="dx-recap-clubcell">
                          <Crest slug={r.slug} size={22} />
                          <span className="dx-trunc">{lang === "th" ? r.nameTh : r.name}</span>
                          {r.span !== "full" && (
                            <span className="dx-badge dx-recap-spanbadge">
                              {r.span === "2025-2026" ? "25/26" : "26/27"}
                            </span>
                          )}
                        </ClubLink>
                      </th>
                      <td>{formatInt(r.mp)}</td>
                      <td>{formatInt(r.w)}-{formatInt(r.d)}-{formatInt(r.l)}</td>
                      <td className="dx-pts">{formatInt(r.pts)}</td>
                      <td className="dx-recap-ppg">{formatDecimal(r.ppg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      </section>

      {/* (5) Biggest xG Upsets, Hat-Tricks & Discipline/Penalties */}
      <section id="upsets-discipline" aria-labelledby="heading-upsets-discipline">
        <div className="dx-sechead">
          <div>
            <h2 id="heading-upsets-discipline">
              {lang === "th"
                ? "พลิกล็อก xG แฮตทริก จุดโทษ & ใบเหลืองแดง"
                : "Biggest xG Upsets, Hat-Tricks & Discipline"}
            </h2>
            <p className="dx-lede">
              {lang === "th"
                ? `เกมพลิกล็อกที่ผู้ชนะมีค่า xG เป็นรองมากที่สุด แฮตทริกในลีกทั้งหมด (${formatInt(upsetsAndDiscipline.hatTricks.length)} ครั้ง) และผู้นำสถิติจุดโทษ/ใบเหลือง-ใบแดง จาก ${formatInt(upsetsAndDiscipline.coverageMatches)}/${formatInt(upsetsAndDiscipline.total2026Matches)} นัดที่มีบันทึกเหตุการณ์และ xG รายนัด (ครึ่งหลังปี 2026)`
                : `Biggest xG smash-and-grabs (winners with the largest negative xG gap), all ${formatInt(upsetsAndDiscipline.hatTricks.length)} verified league hat-tricks, and penalty & card leaders across the ${formatInt(upsetsAndDiscipline.coverageMatches)}/${formatInt(upsetsAndDiscipline.total2026Matches)} detailed H2 2026 matches.`}
            </p>
          </div>
          <CoverageBadge
            lang={lang}
            covered={upsetsAndDiscipline.coverageMatches}
            total={upsetsAndDiscipline.total2026Matches}
            labelEn="matches (H2 xG & events)"
            labelTh="นัด (xG & เหตุการณ์ครึ่งปีหลัง)"
          />
        </div>

        <div className="dx-grid2 dx-recap-deepgrid">
          {/* Biggest xG Upsets */}
          <div>
            <div className="dx-sechead">
              <h3 className="dx-recap-subh3">
                {lang === "th" ? "พลิกล็อก xG ช็อกที่สุด (Top 6)" : "Biggest xG Upsets (Top 6)"}
              </h3>
              <span className="dx-badge">
                {lang === "th" ? "xG ผู้ชนะ − ผู้แพ้" : "Winner − Loser xG"}
              </span>
            </div>
            <ul className="dx-recap-matchlist">
              {upsetsAndDiscipline.biggestXgUpsets.map((u) => (
                <li key={u.id}>
                  <MatchLink id={u.id} className="dx-recap-match-row dx-recap-match-link">
                    <div className="dx-recap-match-top">
                      <span className="dx-recap-match-meta">
                        {formatDateShort(u.date, lang)} · 26/27{" "}
                        {lang === "th" ? `นัดที่ ${formatInt(u.matchweek)}` : `MW${formatInt(u.matchweek)}`}
                      </span>
                      <span className="dx-badge dx-badge-acc">
                        xG {formatSignedDecimal(u.winnerXgDiff)}
                      </span>
                    </div>
                    <div className="dx-recap-match-score">
                      <span className="dx-recap-team dx-recap-team-h">
                        <span className="dx-trunc">
                          {lang === "th" ? u.homeNameTh : u.homeName}
                        </span>
                        <Crest slug={u.homeSlug} size={22} />
                      </span>
                      <strong className="dx-recap-scorebox">
                        {formatInt(u.homeGoals)}–{formatInt(u.awayGoals)}
                      </strong>
                      <span className="dx-recap-team dx-recap-team-a">
                        <Crest slug={u.awaySlug} size={22} />
                        <span className="dx-trunc">
                          {lang === "th" ? u.awayNameTh : u.awayName}
                        </span>
                      </span>
                    </div>
                    <div className="dx-recap-upset-foot">
                      <span>
                        xG: <b>{formatDecimal(u.homeXg)}</b> – <b>{formatDecimal(u.awayXg)}</b>
                      </span>
                      <span className="dx-recap-match-cta">
                        {lang === "th" ? "เปิดรายงานแมตช์" : "Match report"}
                        <ArrowUpRight size={14} aria-hidden />
                      </span>
                    </div>
                  </MatchLink>
                </li>
              ))}
            </ul>
          </div>

          {/* All Verified 2026 Hat-Tricks (H2) */}
          <div>
            <div className="dx-sechead">
              <h3 className="dx-recap-subh3">
                {lang === "th"
                  ? `แฮตทริกในลาลีกาที่ยืนยันแล้ว (${formatInt(upsetsAndDiscipline.hatTricks.length)} ครั้ง)`
                  : `Verified League Hat-Tricks (${formatInt(upsetsAndDiscipline.hatTricks.length)})`}
              </h3>
              <span className="dx-badge">
                {lang === "th" ? "ราฟินญ่าทำคนเดียว 3 ครั้ง" : "Raphinha: 3 hat-tricks"}
              </span>
            </div>
            <ul className="dx-recap-matchlist">
              {upsetsAndDiscipline.hatTricks.map((ht) => (
                <li key={`${ht.matchId}-${ht.player}`}>
                  <MatchLink id={ht.matchId} className="dx-recap-htcard" style={clubVars(ht.color)}>
                    <div className="dx-recap-ht-top">
                      <span className="dx-recap-ht-player">
                        <Crest slug={ht.clubSlug} size={22} />
                        <b>{ht.player}</b>
                      </span>
                      <span className="dx-recap-match-meta">
                        {formatDateShort(ht.date, lang)} ·{" "}
                        {lang === "th" ? `นัดที่ ${formatInt(ht.matchweek)}` : `MW${formatInt(ht.matchweek)}`}
                      </span>
                    </div>
                    <div className="dx-recap-ht-mid">
                      <span>
                        {lang === "th" ? ht.homeNameTh : ht.homeName}{" "}
                        <b>
                          {formatInt(ht.homeGoals)}–{formatInt(ht.awayGoals)}
                        </b>{" "}
                        {lang === "th" ? ht.awayNameTh : ht.awayName}
                      </span>
                      <span className="dx-recap-ht-mins">{ht.minutes.join(" · ")}</span>
                    </div>
                  </MatchLink>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Penalties & Discipline Tabs */}
        <article className="dx-recap-panel dx-recap-subblock">
          <div className="dx-recap-panel-head">
            <div>
              <h3>
                {lang === "th"
                  ? "จุดโทษ & วินัยใบเหลือง-ใบแดง (H2 2026)"
                  : "Penalties & Discipline Leaders (H2 2026)"}
              </h3>
              <p>
                {lang === "th"
                  ? `รวม ${formatInt(upsetsAndDiscipline.totalPenaltiesScored)} ประตูจุดโทษ · ${formatInt(upsetsAndDiscipline.totalYellows)} ใบเหลือง · ${formatInt(upsetsAndDiscipline.totalReds)} ใบแดง จากไทม์ไลน์เหตุการณ์ ${formatInt(upsetsAndDiscipline.coverageMatches)} นัด`
                  : `${formatInt(upsetsAndDiscipline.totalPenaltiesScored)} penalties scored · ${formatInt(upsetsAndDiscipline.totalYellows)} yellow cards · ${formatInt(upsetsAndDiscipline.totalReds)} red cards across ${formatInt(upsetsAndDiscipline.coverageMatches)} event-logged matches.`}
              </p>
            </div>
            <Tabs<DiscTab>
              label={lang === "th" ? "หมวดจุดโทษและใบเหลืองแดง" : "Penalties and cards tabs"}
              value={discTab}
              onChange={setDiscTab}
              options={[
                { v: "penalties", label: lang === "th" ? "จุดโทษ" : "Penalties" },
                { v: "clubs", label: lang === "th" ? "ใบเหลือง-แดง (ทีม)" : "Clubs" },
                { v: "players", label: lang === "th" ? "ใบเหลือง-แดง (นักเตะ)" : "Players" },
              ]}
            />
          </div>

          {discTab === "penalties" && (
            <div className="dx-grid3 dx-recap-discgrid">
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "นักเตะยิงจุดโทษมากสุด" : "Top Penalty Scorers"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.penaltiesByPlayer.map((p) => (
                    <li key={`${p.player}-${p.slug}`}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={p.slug} className="dx-recap-xgclub">
                          <Crest slug={p.slug} size={20} />
                          <span className="dx-trunc">{p.player}</span>
                        </ClubLink>
                        <strong>{formatInt(p.count)}</strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "ทีมยิงจุดโทษมากสุด" : "Penalties Scored (Clubs)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.penaltiesByClub.map((c) => (
                    <li key={c.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={c.slug} className="dx-recap-xgclub">
                          <Crest slug={c.slug} size={20} />
                          <span className="dx-trunc">{lang === "th" ? c.nameTh : c.name}</span>
                        </ClubLink>
                        <strong>{formatInt(c.count)}</strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "ทีมเสียประตูจุดโทษมากสุด" : "Penalties Conceded (Clubs)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.penaltiesConcededByClub.map((c) => (
                    <li key={c.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={c.slug} className="dx-recap-xgclub">
                          <Crest slug={c.slug} size={20} />
                          <span className="dx-trunc">{lang === "th" ? c.nameTh : c.name}</span>
                        </ClubLink>
                        <strong>{formatInt(c.count)}</strong>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {discTab === "clubs" && (
            <div className="dx-grid3 dx-recap-discgrid">
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "ใบเหลืองมากสุด (ทีม)" : "Most Yellow Cards"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.mostYellowsClubs.map((c) => (
                    <li key={c.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={c.slug} className="dx-recap-xgclub">
                          <Crest slug={c.slug} size={20} />
                          <span className="dx-trunc">{lang === "th" ? c.nameTh : c.name}</span>
                        </ClubLink>
                        <span className="dx-recap-cardpills">
                          <span className="dx-recap-ycard">{formatInt(c.yellows)}</span>
                          <span className="dx-recap-rcard">{formatInt(c.reds)}</span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "ใบแดงมากสุด (ทีม)" : "Most Red Cards"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.mostRedsClubs.map((c) => (
                    <li key={c.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={c.slug} className="dx-recap-xgclub">
                          <Crest slug={c.slug} size={20} />
                          <span className="dx-trunc">{lang === "th" ? c.nameTh : c.name}</span>
                        </ClubLink>
                        <span className="dx-recap-cardpills">
                          <span className="dx-recap-rcard">{formatInt(c.reds)}</span>
                          <span className="dx-recap-ycard">{formatInt(c.yellows)}</span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "เล่นสะอาดที่สุด (ใบน้อยสุด)" : "Cleanest Clubs (Fewest Cards)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.cleanestClubs.map((c) => (
                    <li key={c.slug}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={c.slug} className="dx-recap-xgclub">
                          <Crest slug={c.slug} size={20} />
                          <span className="dx-trunc">{lang === "th" ? c.nameTh : c.name}</span>
                        </ClubLink>
                        <span className="dx-recap-xgmeta">
                          {formatDecimal(c.cardsPerMatch)}/M
                        </span>
                        <span className="dx-recap-cardpills">
                          <span className="dx-recap-ycard">{formatInt(c.yellows)}</span>
                          <span className="dx-recap-rcard">{formatInt(c.reds)}</span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {discTab === "players" && (
            <div className="dx-grid2 dx-recap-discgrid">
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "นักเตะรับใบเหลืองมากสุด" : "Most Yellow Cards (Players)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.mostYellowsPlayers.map((p) => (
                    <li key={`${p.player}-${p.slug}`}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={p.slug} className="dx-recap-xgclub">
                          <Crest slug={p.slug} size={20} />
                          <span className="dx-trunc">
                            {p.player}{" "}
                            <small className="dx-sub">
                              · {lang === "th" ? p.nameTh : p.name}
                            </small>
                          </span>
                        </ClubLink>
                        <span className="dx-recap-ycard">{formatInt(p.yellows)}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h4 className="dx-recap-coltitle">
                  {lang === "th" ? "นักเตะรับใบแดงมากสุด (2+ ใบ)" : "Most Red Cards (2+ Reds)"}
                </h4>
                <ol className="dx-recap-xglist">
                  {upsetsAndDiscipline.mostRedsPlayers.map((p) => (
                    <li key={`${p.player}-${p.slug}`}>
                      <div className="dx-recap-xgrow">
                        <ClubLink slug={p.slug} className="dx-recap-xgclub">
                          <Crest slug={p.slug} size={20} />
                          <span className="dx-trunc">
                            {p.player}{" "}
                            <small className="dx-sub">
                              · {lang === "th" ? p.nameTh : p.name}
                            </small>
                          </span>
                        </ClubLink>
                        <span className="dx-recap-cardpills">
                          <span className="dx-recap-rcard">{formatInt(p.reds)}</span>
                          <span className="dx-recap-ycard">{formatInt(p.yellows)}</span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </article>
      </section>
    </>
  );
}
