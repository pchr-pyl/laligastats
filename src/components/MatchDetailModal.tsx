"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ExternalLink, Link2, X } from "lucide-react";
import { getCompLabel } from "@/lib/competitions";
import { fetchMatchPage } from "@/lib/data";
import { t } from "@/lib/i18n";
import {
  formatBkkDateTime,
  formatBkkTime,
  formatDecimal,
  formatInt,
  isSafeExternalUrl,
} from "@/lib/format";
import { useAppStore } from "@/store/useAppStore";
import { useDialogA11y } from "@/hooks/useDialogA11y";
import { useClubs } from "@/lib/dx/client";
import { clubName, matchColors, matchHex } from "@/lib/dx/theme";
import { Notice } from "@/components/dx/bits";
import { Skeleton } from "@/components/dx/kit";
import { HighlightsButton } from "@/components/dx/HighlightsButton";
import { Scoreboard } from "@/components/dx/Scoreboard";
import { goalsOf } from "@/components/dx/match/model";
import { Events, Flow, Meetings, TeamStats, type Ctx } from "@/components/dx/match/parts";
import { Lineups, Passing, Shots } from "@/components/dx/match/pitch";
import { Players } from "@/components/dx/match/players";
import type { MatchDetailData } from "@/lib/types";

export { sourceLabel as getTacticalSourceLabel } from "@/components/dx/match/pitch";

export interface MatchDetailModalProps {
  matchId: string | null;
  matchIds?: string[];
  onSelectMatch?: (matchId: string) => void;
  onClose: () => void;
  standalone?: boolean;
}

export function MatchDetailModal({
  matchId,
  matchIds,
  onSelectMatch,
  onClose,
  standalone = false,
}: MatchDetailModalProps) {
  const lang = useAppStore((s) => s.lang);
  const { map: clubs } = useClubs();
  const [data, setData] = useState<MatchDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const currentIdx = useMemo(() => {
    if (!matchId || !matchIds || matchIds.length === 0) return -1;
    return matchIds.indexOf(matchId);
  }, [matchId, matchIds]);

  const prevMatchId =
    currentIdx > 0 && matchIds ? matchIds[currentIdx - 1] : null;
  const nextMatchId =
    currentIdx >= 0 && matchIds && currentIdx < matchIds.length - 1
      ? matchIds[currentIdx + 1]
      : null;

  useEffect(() => {
    if (!matchId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchMatchPage(matchId)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err instanceof Error ? err.message : "Failed to load match");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const dialogRef = useDialogA11y<HTMLDivElement>({
    open: Boolean(matchId),
    onClose,
  });

  useEffect(() => {
    if (!matchId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable ||
        target?.closest("[role=region], .dx-tabs, .dx-pills")
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && prevMatchId && onSelectMatch) {
        onSelectMatch(prevMatchId);
      }
      if (e.key === "ArrowRight" && nextMatchId && onSelectMatch) {
        onSelectMatch(nextMatchId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [matchId, prevMatchId, nextMatchId, onSelectMatch]);

  const handleCopyLink = () => {
    if (!matchId || typeof window === "undefined") return;
    const currentUrl = new URL(window.location.href);
    const hasMatchParam =
      currentUrl.searchParams.has("match") ||
      (currentUrl.pathname.startsWith("/match") && currentUrl.searchParams.has("id"));
    const shareUrl = hasMatchParam
      ? currentUrl.toString()
      : `${window.location.origin}/match/?id=${encodeURIComponent(matchId)}`;

    const finish = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).then(finish).catch(() => {
        try {
          const el = document.createElement("textarea");
          el.value = shareUrl;
          el.style.position = "fixed";
          el.style.opacity = "0";
          document.body.appendChild(el);
          el.select();
          document.execCommand("copy");
          document.body.removeChild(el);
          finish();
        } catch {
          // ignore
        }
      });
    }
  };

  if (!matchId) return null;

  const timeUtc = (data as (MatchDetailData & { timeUtc?: string | null }) | null)?.timeUtc;
  const home = (
    <Link prefetch={false} href="/" className="dx-btn">
      <ArrowLeft size={15} aria-hidden /> {t(lang, "match.backHome")}
    </Link>
  );

  let report: React.ReactNode;
  if (loading) report = <Skeleton h={720} label={lang === "th" ? "กำลังโหลดข้อมูลแมตช์..." : "Loading match report..."} />;
  else if (error || !data)
    report = (
      <Notice
        title={t(lang, "match.notFoundTitle")}
        body={t(lang, "match.notFoundDesc")}
        action={standalone ? home : <button type="button" className="dx-btn dx-btn-solid" onClick={onClose}>{lang === "th" ? "ปิดหน้าต่าง" : "Close"}</button>}
      />
    );
  else report = <Report key={data.id} m={data} clubs={clubs} timeUtc={timeUtc} onClose={onClose} />;

  const card = (
    <div className={standalone ? "dx dx-match" : "dx dx-match dx-modal-card"}>
      <div className="dx-matchbar">
        {standalone ? home : (
          <button type="button" className="dx-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} aria-hidden /> {lang === "th" ? "ปิด" : "Close"}
          </button>
        )}
        <span className="dx-matchbar-end">
          {!loading && data?.id === matchId && <HighlightsButton match={data} />}
          <button type="button" className="dx-btn" onClick={handleCopyLink} title={t(lang, "match.copyLink")}>
            {copied ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}
            <span aria-live="polite">{copied ? t(lang, "match.linkCopied") : t(lang, "match.copyLink")}</span>
          </button>
          {matchIds && matchIds.length > 1 && onSelectMatch && (
            <span className="dx-matchbar-nav">
              <button type="button" className="dx-btn" disabled={!prevMatchId} onClick={() => prevMatchId && onSelectMatch(prevMatchId)} aria-label="Previous match">
                <ChevronLeft size={17} aria-hidden />
              </button>
              <button type="button" className="dx-btn" disabled={!nextMatchId} onClick={() => nextMatchId && onSelectMatch(nextMatchId)} aria-label="Next match">
                <ChevronRight size={17} aria-hidden />
              </button>
            </span>
          )}
        </span>
      </div>
      {report}
    </div>
  );

  if (standalone) {
    return card;
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={lang === "th" ? "รายละเอียดแมตช์" : "Match Details"}
      className="dx-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {card}
    </div>
  );
}

const SECTIONS = [
  ["flow", "Facts", "สรุปเหตุการณ์"],
  ["lineups", "Lineups", "รายชื่อผู้เล่น"],
  ["passing", "Passing map", "โครงข่ายจ่ายบอล"],
  ["stats", "Stats", "สถิติ"],
  ["shots", "Shot map", "แผนที่ลูกยิง"],
  ["players", "Players", "นักเตะ"],
  ["h2h", "H2H", "สถิติพบกัน"],
] as const;

function Report({ m, clubs, timeUtc, onClose }: {
  m: MatchDetailData;
  clubs: ReturnType<typeof useClubs>["map"];
  timeUtc?: string | null;
  onClose: () => void;
}) {
  const lang = useAppStore((s) => s.lang);
  const th = lang === "th";
  const side = (s: "home" | "away") => {
    const x = m[s];
    const club = x.external ? undefined : clubs[x.slug];
    return {
      slug: club ? x.slug : null,
      name: club ? clubName(club, lang) : (th && x.nameTh) || x.name,
      logo: x.logo,
      color: club?.color || x.color,
      score: m.status === "played" ? x.goals : null,
      note: x.formation,
    };
  };
  const home = side("home"), away = side("away");
  const ctx: Ctx = {
    m,
    colors: matchColors(home, away),
    hex: matchHex(home, away),
    names: { home: home.name, away: away.name },
  };
  const xg = m.home.xg != null || m.away.xg != null ? `xG ${formatDecimal(m.home.xg)} – ${formatDecimal(m.away.xg)}` : null;
  const played = home.score != null && away.score != null;
  const sources = m.sources
    ? [
        { url: m.sources.uefaMatchCentre, label: th ? "รายงานแมตช์ UEFA" : "UEFA match report" },
        { url: m.sources.attendanceContext, label: t(lang, "match.rcCeltaReport") },
        { url: m.sources.opta, label: t(lang, "match.optaCrosses") },
        { url: m.sources.fotmob, label: th ? "สถิติ FotMob" : "FotMob statistics" },
        { url: m.sources.fbref, label: th ? "รายงานแมตช์ FBref" : "FBref match report" },
      ]
    : [{ url: "https://fbref.com/en/comps/12/schedule/La-Liga-Scores-and-Fixtures", label: th ? "โปรแกรมแข่ง FBref" : "FBref fixture list" }];

  return (
    <>
      <Scoreboard
        id={m.id}
        home={home}
        away={away}
        goals={goalsOf(m)}
        centre={m.timeBkk ? formatBkkTime(m.timeBkk) : th ? "พบ" : "vs"}
        sub={played ? "FT" : th ? "เวลาไทย ICT" : "BKK (UTC+7)"}
        onClubClick={onClose}
        line={[
          m.date && formatBkkDateTime(m.date, lang, timeUtc, m.timeBkk),
          m.basic && m.compGroup !== "europe" ? getCompLabel(m.compGroup, lang) : m.competition || "La Liga",
          m.season,
          m.matchweek != null && `${th ? "สัปดาห์ที่" : "Matchweek"} ${m.matchweek}${m.totalMatchweeks ? `/${m.totalMatchweeks}` : ""}`,
          m.round,
          m.venue,
          m.attendance != null && (th ? `ผู้ชม ${formatInt(m.attendance)} คน` : `${formatInt(m.attendance)} in attendance`),
          m.behindClosedDoors && t(lang, "match.behindClosedDoors"),
          m.referee && `${t(lang, "match.referee")} ${m.referee}`,
          xg,
        ]}
      />
      {m.basic ? (
        <div className="dx-wrap">
          <Notice title={t(lang, "match.noDetail")} body={t(lang, "match.noDetailDesc")} />
        </div>
      ) : (
      <>
      <nav className="dx-subnav" aria-label={th ? "หัวข้อของนัดนี้" : "Match detail sections"}>
        <div>
          {SECTIONS.map(([k, en, thai]) => (
            <button key={k} type="button" onClick={() => document.getElementById(`m-${k}`)?.scrollIntoView({ block: "start" })}>
              {th ? thai : en}
            </button>
          ))}
        </div>
      </nav>
      <div className="dx-wrap dx-stack">
        <div id="m-flow" className="dx-stack-in"><Flow {...ctx} /><Events {...ctx} /></div>
        <div id="m-lineups"><Lineups {...ctx} /></div>
        <div id="m-passing"><Passing {...ctx} /></div>
        <div id="m-stats"><TeamStats {...ctx} /></div>
        <div id="m-shots"><Shots {...ctx} /></div>
        <div id="m-players"><Players {...ctx} /></div>
        <div id="m-h2h"><Meetings {...ctx} /></div>
        <p className="dx-meet">
          {sources.map(({ url, label }) => isSafeExternalUrl(url) && (
            <a key={url} className="dx-btn" href={url} target="_blank" rel="noopener noreferrer">
              {label} <ExternalLink size={14} aria-hidden />
            </a>
          ))}
        </p>
      </div>
      </>
      )}
    </>
  );
}
