"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { hasMatchPage } from "@/lib/data";
import { useClubDossier } from "@/components/ClubShell";
import { MatchDetailModal } from "@/components/MatchDetailModal";
import { Crest, ResultMark, Tabs } from "@/components/dx/bits";
import { Figures, Missing, Pills, SearchBox, Select } from "@/components/dx/kit";
import { getCompLabel } from "@/lib/competitions";
import {
  formatBkkDate,
  formatBkkTime,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
} from "@/lib/format";
import { t as trKey } from "@/lib/i18n";
import { useMatchUrlSync } from "@/app/[club]/_lib/useMatchUrlSync";
import { useAppStore } from "@/store/useAppStore";
import {
  computeResultForMatch,
  computeSplitFromMatches,
  filterMatchesByComp,
  getMatchComp,
  sortSeasonsDesc,
  tr,
  type ExtendedClubMatchRow,
} from "@/app/[club]/_lib/clubHelpers";

type VenueFilter = "all" | "H" | "A" | "N";
type ResultFilter = "all" | "W" | "D" | "L" | "upcoming";
type SortOrder = "newest" | "oldest";

export function MatchesClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);

  const seasons = useMemo(() => {
    if (!dossier) return [];
    const set = new Set<string>(dossier.availableSeasons || []);
    for (const m of dossier.matches || []) set.add(m.season);
    return sortSeasonsDesc(Array.from(set));
  }, [dossier]);

  const [selectedSeason, setSelectedSeason] = useState<string>("");
  const [venueFilter, setVenueFilter] = useState<VenueFilter>("all");
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const { activeMatchId, openMatch, closeMatch } = useMatchUrlSync();

  useEffect(() => {
    if (seasons.length === 0) return;
    setSelectedSeason(seasons[0]);
  }, [slug, seasons]);

  const seasonMatchesAllComps = useMemo(() => {
    if (!dossier || !selectedSeason) return [] as ExtendedClubMatchRow[];
    return (dossier.matches || []).filter(
      (m) => m.season === selectedSeason
    ) as ExtendedClubMatchRow[];
  }, [dossier, selectedSeason]);

  const compMatches = useMemo(
    () => filterMatchesByComp(seasonMatchesAllComps, compGroup),
    [compGroup, seasonMatchesAllComps]
  );

  const summary = useMemo(() => computeSplitFromMatches(compMatches), [compMatches]);

  const nextFixture = useMemo(() => {
    const upcoming = compMatches
      .filter((m) => m.status === "scheduled" || (m.gf === null && m.status !== "postponed"))
      .sort((a, b) => a.date.localeCompare(b.date));
    return upcoming[0] ?? null;
  }, [compMatches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = compMatches.filter((m) => {
      if (venueFilter !== "all" && m.venue !== venueFilter) return false;
      const res = computeResultForMatch(m);
      if (resultFilter === "upcoming") {
        if (m.status === "played" && m.gf !== null) return false;
      } else if (resultFilter !== "all" && res !== resultFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.opponentName} ${m.opponentNameTh || ""} ${m.round || ""} ${m.competition}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) =>
      sortOrder === "newest" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
  }, [compMatches, resultFilter, searchQuery, sortOrder, venueFilter]);

  const modalMatchIds = useMemo(
    () => filteredMatches.filter(hasMatchPage).map((m) => m.id),
    [filteredMatches]
  );

  if (!dossier) return null;

  const kickoffText = (m: ExtendedClubMatchRow) =>
    m.timeBkk ? formatBkkTime(m.timeBkk) : m.timeUtc ? formatBkkTime(`${m.timeUtc} UTC`) : null;

  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Scores & Fixtures", "ผลแข่งและโปรแกรม")}</h2>
          <span className="dx-count">
            {formatInt(filteredMatches.length)} / {formatInt(compMatches.length)}{" "}
            {tr(lang, "matches shown", "แมตช์ที่แสดง")}
          </span>
        </div>

        <div className="dx-ctrls">
          <Select
            label={tr(lang, "Season", "ฤดูกาล")}
            value={selectedSeason}
            onChange={setSelectedSeason}
            options={seasons.map((s) => ({ v: s, label: s }))}
          />
          <Pills
            label={tr(lang, "Venue", "สนาม")}
            value={venueFilter}
            onChange={setVenueFilter}
            options={[
              { v: "all", label: tr(lang, "All", "ทั้งหมด") },
              { v: "H", label: tr(lang, "Home", "เหย้า") },
              { v: "A", label: tr(lang, "Away", "เยือน") },
              { v: "N", label: tr(lang, "Neutral", "กลาง") },
            ]}
          />
          <Pills
            label={tr(lang, "Result", "ผลการแข่ง")}
            value={resultFilter}
            onChange={setResultFilter}
            options={[
              { v: "all", label: tr(lang, "All", "ทั้งหมด") },
              { v: "W", label: tr(lang, "Win", "ชนะ") },
              { v: "D", label: tr(lang, "Draw", "เสมอ") },
              { v: "L", label: tr(lang, "Loss", "แพ้") },
              { v: "upcoming", label: tr(lang, "Upcoming", "โปรแกรม") },
            ]}
          />
          <Tabs
            label={tr(lang, "Sort order", "เรียงลำดับ")}
            value={sortOrder}
            onChange={setSortOrder}
            options={[
              { v: "newest", label: tr(lang, "Newest", "ล่าสุดก่อน") },
              { v: "oldest", label: tr(lang, "Oldest", "เก่าสุดก่อน") },
            ]}
          />
          <SearchBox
            value={searchQuery}
            onChange={setSearchQuery}
            label={tr(lang, "Filter opponent or round", "ค้นหาคู่แข่งหรือรอบ")}
          />
        </div>

        <Figures
          items={[
            {
              l: tr(lang, "Matches Played", "ลงสนาม"),
              v: formatInt(summary.mp),
              sub: `${formatInt(Math.max(0, compMatches.length - summary.mp))} ${tr(lang, "remaining", "นัดที่เหลือ")}`,
            },
            {
              l: tr(lang, "Record", "สถิติ ชนะ-เสมอ-แพ้"),
              v: `${formatInt(summary.w)}–${formatInt(summary.d)}–${formatInt(summary.l)}`,
              sub: `${formatPercent(summary.winPct)} ${tr(lang, "Win%", "ชนะ%")} · ${formatInt(summary.cleanSheets)} ${tr(lang, "CS", "คลีนชีต")} (${summary.mp > 0 ? formatPercent((summary.cleanSheets / summary.mp) * 100) : "—"})`,
            },
            {
              l: tr(lang, "Goals & GD", "ประตู & ผลต่าง"),
              v: `${formatInt(summary.gf)}:${formatInt(summary.ga)} (${formatSignedInt(summary.gd)})`,
              sub:
                summary.xg !== null
                  ? `xG ${formatDecimal(summary.xg)} · xGA ${formatDecimal(summary.xga)}`
                  : "—",
              tone: summary.gd > 0 ? "up" : summary.gd < 0 ? "down" : undefined,
            },
            {
              l: tr(lang, "Points & PPG", "คะแนน & เฉลี่ย"),
              v: `${formatInt(summary.pts)} (${formatDecimal(summary.ppg)})`,
              sub: tr(lang, "Points per match", "คะแนนเฉลี่ยต่อนัด"),
            },
          ]}
        />

        {nextFixture && (
          <div className="dx-nextcard dx-gap-s">
            <div className="dx-nextcard-main">
              <Crest slug={nextFixture.opponentSlug} src={nextFixture.opponentLogo} size={36} />
              <div>
                <div className="dx-nextcard-meta">
                  <span className="dx-badge dx-badge-acc">{tr(lang, "Next Fixture", "โปรแกรมถัดไป")}</span>
                  <span className="dx-badge">{getCompLabel(getMatchComp(nextFixture), lang, true)}</span>
                  {nextFixture.round && <span>{nextFixture.round}</span>}
                </div>
                <b>
                  {nextFixture.venue === "H" ? "vs" : "@"}{" "}
                  {lang === "th" && nextFixture.opponentNameTh
                    ? nextFixture.opponentNameTh
                    : nextFixture.opponentName}
                </b>
                <div className="dx-nextcard-meta">
                  <span>{formatBkkDate(nextFixture.date, lang, nextFixture.timeUtc, nextFixture.timeBkk)}</span>
                  {kickoffText(nextFixture) && <span>{kickoffText(nextFixture)} ICT</span>}
                </div>
              </div>
            </div>
            {nextFixture.hasDetail && (
              <button
                type="button"
                className="dx-btn dx-btn-solid"
                onClick={() => openMatch(nextFixture.id)}
              >
                {tr(lang, "Open preview", "ดูพรีวิว")}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="dx-games">
        {!filteredMatches.length ? (
          <Missing>
            {tr(lang, "No matches match your current filters.", "ไม่พบแมตช์ที่ตรงกับตัวกรองที่เลือก")}
          </Missing>
        ) : (
          <ul className="dx-list">
            {filteredMatches.map((m) => {
              const res = computeResultForMatch(m);
              const isPlayed = m.status === "played" && m.gf !== null && m.ga !== null;
              const oppName = lang === "th" && m.opponentNameTh ? m.opponentNameTh : m.opponentName;
              const ko = kickoffText(m);
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    className="dx-list-a dx-games-btn"
                    disabled={!hasMatchPage(m)}
                    title={hasMatchPage(m) ? undefined : trKey(lang, "match.noDetail")}
                    onClick={() => hasMatchPage(m) && openMatch(m.id)}
                  >
                    <span className="dx-games-d">
                      <time dateTime={m.date}>
                        {formatBkkDate(m.date, lang, m.timeUtc, m.timeBkk)}
                      </time>
                      {ko && <small>{ko}</small>}
                    </span>

                    {isPlayed && res ? (
                      <ResultMark r={res} />
                    ) : (
                      <span className="dx-res dx-res-none" aria-hidden="true">–</span>
                    )}

                    <Crest slug={m.opponentSlug} src={m.opponentLogo} size={28} />

                    <span className="dx-list-main">
                      <span>
                        <b>{oppName}</b>
                        {" "}
                        <small>({m.venue === "H" ? tr(lang, "H", "เหย้า") : m.venue === "A" ? tr(lang, "A", "เยือน") : tr(lang, "N", "กลาง")})</small>
                      </span>
                      <small>
                        {getCompLabel(getMatchComp(m), lang, true)}
                        {m.round ? ` · ${m.round}` : ""}
                        {m.hasTactical ? " · " : ""}
                        {m.hasTactical && <Sparkles size={11} className="inline" aria-label={tr(lang, "Tactical data", "มีข้อมูลแท็กติก")} />}
                      </small>
                    </span>

                    <span className="dx-games-x">
                      {typeof m.xg === "number" && typeof m.xga === "number" && (
                        <small>xG {formatDecimal(m.xg)}–{formatDecimal(m.xga)}</small>
                      )}
                      {isPlayed && m.fotmobXg && (
                        <small>
                          {trKey(lang, "match.fotmobXg")}{" "}
                          {formatDecimal(m.venue === "A" ? m.fotmobXg.away : m.fotmobXg.home)}–{formatDecimal(m.venue === "A" ? m.fotmobXg.home : m.fotmobXg.away)}
                        </small>
                      )}
                      {typeof m.possession === "number" && (
                        <small>{formatPercent(m.possession)}</small>
                      )}
                    </span>

                    <span className="dx-list-score">
                      {isPlayed ? `${formatInt(m.gf)}–${formatInt(m.ga)}` : ko ?? "TBD"}
                      {m.hasDetail && <small>{tr(lang, "Report", "รายงาน")}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <MatchDetailModal
        matchId={activeMatchId}
        matchIds={modalMatchIds}
        onSelectMatch={openMatch}
        onClose={closeMatch}
      />
    </>
  );
}
