"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, Link2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { fetchPlayersCompare } from "@/lib/data";
import { formatDecimal, formatInt, formatPercent } from "@/lib/format";
import { clubVars } from "@/lib/dx/theme";
import { Crest, Notice, Tabs } from "@/components/dx/bits";
import { Duel, Skeleton, type DuelRow } from "@/components/dx/kit";
import {
  computePercentiles,
  computeStyleOverlap,
  deriveProfile,
  sharedAxes,
} from "@/components/compare/playerMetrics";
import { PlayerRadarChart } from "@/components/compare/PlayerRadarChart";
import { PlayerAnalyticsSections } from "@/components/compare/PlayerAnalyticsSections";
import type { PlayerCompareRow, PlayersCompareData } from "@/lib/types";

const COLOR_A = "#ff4b44";
const COLOR_B = "#2563eb";
const PLAYER_SEASONS = ["2026-2027", "2025-2026", "2024-2025"] as const;
type PlayerSeason = (typeof PLAYER_SEASONS)[number];

function isValidPlayerSeason(s: string | null): s is PlayerSeason {
  return Boolean(s && (PLAYER_SEASONS as readonly string[]).includes(s));
}

export default function PlayersComparePage() {
  const lang = useAppStore((s) => s.lang);

  const [seasonA, setSeasonA] = useState<PlayerSeason>("2026-2027");
  const [seasonB, setSeasonB] = useState<PlayerSeason>("2026-2027");
  const [dataA, setDataA] = useState<PlayersCompareData | null>(null);
  const [dataB, setDataB] = useState<PlayersCompareData | null>(null);
  const [playerAId, setPlayerAId] = useState<string>("");
  const [playerBId, setPlayerBId] = useState<string>("");
  const [per90Mode, setPer90Mode] = useState<boolean>(true);
  const [peerScope, setPeerScope] = useState<"samePos" | "allOutfield">("samePos");
  const [posFilter, setPosFilter] = useState<string>("ALL");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [missingPlayer, setMissingPlayer] = useState<string | null>(null);
  const initializedFromUrl = useRef(false);

  // Read initial URL params once on mount
  useEffect(() => {
    if (initializedFromUrl.current || typeof window === "undefined") return;
    initializedFromUrl.current = true;
    const params = new URLSearchParams(window.location.search);
    const qSa = params.get("sa") || params.get("season");
    const qSb = params.get("sb") || params.get("season");
    const qMode = params.get("mode");
    if (isValidPlayerSeason(qSa)) setSeasonA(qSa);
    if (isValidPlayerSeason(qSb)) setSeasonB(qSb);
    if (qMode === "totals") setPer90Mode(false);
  }, []);

  // Load Season A & Season B player pools smoothly (cross-season capable!)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const reqA = fetchPlayersCompare(seasonA);
    const reqB = seasonB === seasonA ? reqA : fetchPlayersCompare(seasonB);

    Promise.all([reqA, reqB])
      .then(([resA, resB]) => {
        if (cancelled) return;
        setDataA(resA);
        setDataB(resB);

        const listA = resA.players ?? [];
        const listB = resB.players ?? [];

        const urlParams =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : null;
        // ?player= comes from the squad pages; treat it as side A.
        const qPlayer = urlParams?.get("a") ? "" : urlParams?.get("player") || "";
        const qA = urlParams?.get("a") || qPlayer;
        const hasPlayer = !qPlayer || listA.some((p) => p.id === qPlayer);
        setMissingPlayer(hasPlayer ? null : urlParams?.get("name") || qPlayer);
        const qB = urlParams?.get("b") || "";

        setPlayerAId((prevA) => {
          if (prevA && listA.some((p) => p.id === prevA)) return prevA;
          if (qA && listA.some((p) => p.id === qA)) return qA;
          return resA.featuredMatchups?.[0]?.playerIds?.[0] || listA[0]?.id || "";
        });

        setPlayerBId((prevB) => {
          if (prevB && listB.some((p) => p.id === prevB)) return prevB;
          if (qB && listB.some((p) => p.id === qB)) return qB;
          const featured = resB.featuredMatchups?.[0]?.playerIds;
          const candidate =
            featured?.find((id, i) => id !== qA && (i > 0 || featured[1] === qA)) ||
            listB[1]?.id ||
            listB[0]?.id ||
            "";
          return candidate;
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load player comparison");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [seasonA, seasonB, retryTick]);

  const playersA = useMemo(() => dataA?.players ?? [], [dataA]);
  const playersB = useMemo(() => dataB?.players ?? [], [dataB]);

  const profilesA = useMemo(() => playersA.map(deriveProfile), [playersA]);
  const profilesB = useMemo(
    () => (seasonB === seasonA ? profilesA : playersB.map(deriveProfile)),
    [seasonA, seasonB, profilesA, playersB]
  );

  const filteredPlayersA = useMemo(
    () =>
      posFilter === "ALL"
        ? playersA
        : playersA.filter((p) => p.position === posFilter),
    [playersA, posFilter]
  );

  const filteredPlayersB = useMemo(
    () =>
      posFilter === "ALL"
        ? playersB
        : playersB.filter((p) => p.position === posFilter),
    [playersB, posFilter]
  );

  const featuredPresets = useMemo(() => {
    if (dataA?.featuredMatchups?.length) {
      return dataA.featuredMatchups.filter(
        (m) =>
          m.playerIds.length >= 2 &&
          playersA.some((p) => p.id === m.playerIds[0]) &&
          playersA.some((p) => p.id === m.playerIds[1])
      );
    }
    const findByName = (needle: string) =>
      playersA.find((p) => p.name.toLowerCase().includes(needle.toLowerCase()))?.id;

    const pairs = [
      {
        id: "yamal-mbappe",
        titleEn: "Lamine Yamal vs Kylian Mbappé",
        titleTh: "ลามีน ยามาล vs คีลิยัน เอ็มบัปเป้",
        a: findByName("yamal"),
        b: findByName("mbapp"),
      },
      {
        id: "vini-alvarez",
        titleEn: "Vinícius Jr vs Julián Álvarez",
        titleTh: "วินิซิอุส จูเนียร์ vs ฮูเลียน อัลวาเรซ",
        a: findByName("vin"),
        b: findByName("lvarez"),
      },
      {
        id: "pedri-bellingham",
        titleEn: "Pedri vs Jude Bellingham",
        titleTh: "เปดรี vs จู๊ด เบลลิงแฮม",
        a: findByName("pedri"),
        b: findByName("bellingham"),
      },
    ];
    return pairs
      .filter((p): p is { id: string; titleEn: string; titleTh: string; a: string; b: string } =>
        Boolean(p.a && p.b)
      )
      .map((p) => ({
        id: p.id,
        titleEn: p.titleEn,
        titleTh: p.titleTh,
        playerIds: [p.a, p.b],
      }));
  }, [dataA, playersA]);

  const profileA = useMemo(
    () => profilesA.find((p) => p.player.id === playerAId) ?? profilesA[0],
    [profilesA, playerAId]
  );
  const profileB = useMemo(
    () =>
      profilesB.find((p) => p.player.id === playerBId) ??
      profilesB[1] ??
      profilesB[0],
    [profilesB, playerBId]
  );

  const pctA = useMemo(
    () => (profileA ? computePercentiles(profileA, profilesA, peerScope) : null),
    [profileA, profilesA, peerScope]
  );
  const pctB = useMemo(
    () => (profileB ? computePercentiles(profileB, profilesB, peerScope) : null),
    [profileB, profilesB, peerScope]
  );

  const scatterPool = useMemo(() => {
    if (seasonA === seasonB) return profilesA;
    if (!profileB) return profilesA;
    const exists = profilesA.some((p) => p.player.id === profileB.player.id);
    return exists ? profilesA : [...profilesA, profileB];
  }, [seasonA, seasonB, profilesA, profileB]);

  const edgeStats = useMemo(() => {
    if (!pctA || !pctB) return null;
    let winsA = 0;
    let winsB = 0;
    let ties = 0;
    const axes = sharedAxes(pctA, pctB);
    for (const { a, b } of axes) {
      if (a > b) winsA += 1;
      else if (b > a) winsB += 1;
      else ties += 1;
    }
    const overlap = computeStyleOverlap(pctA, pctB);
    return { winsA, winsB, ties, overlap, axes: Math.max(axes.length, 1) };
  }, [pctA, pctB]);

  const handleSetBothSeasons = (s: PlayerSeason) => {
    setSeasonA(s);
    setSeasonB(s);
  };

  const handleSwap = () => {
    setPlayerAId(playerBId);
    setPlayerBId(playerAId);
    setSeasonA(seasonB);
    setSeasonB(seasonA);
  };

  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("player");
    url.searchParams.delete("name");
    url.searchParams.set("a", playerAId);
    url.searchParams.set("sa", seasonA);
    url.searchParams.set("b", playerBId);
    url.searchParams.set("sb", seasonB);
    url.searchParams.set("mode", per90Mode ? "per90" : "totals");
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const isCrossSeason = seasonA !== seasonB;

  const duelRows = useMemo<DuelRow[]>(() => {
    if (!profileA || !profileB) return [];
    const raw: DuelRow[] = [
      {
        k: "goals",
        l: lang === "th" ? (per90Mode ? "ประตู / 90" : "ประตู") : per90Mode ? "Goals / 90" : "Goals",
        a: per90Mode ? profileA.player.per90.goals : profileA.player.goals,
        b: per90Mode ? profileB.player.per90.goals : profileB.player.goals,
        show: (v) => (per90Mode ? formatDecimal(v) : formatInt(v)),
      },
      {
        k: "assists",
        l: lang === "th" ? (per90Mode ? "แอสซิสต์ / 90" : "แอสซิสต์") : per90Mode ? "Assists / 90" : "Assists",
        a: per90Mode ? profileA.player.per90.assists : profileA.player.assists,
        b: per90Mode ? profileB.player.per90.assists : profileB.player.assists,
        show: (v) => (per90Mode ? formatDecimal(v) : formatInt(v)),
      },
      {
        k: "ga",
        l: lang === "th" ? (per90Mode ? "G+A / 90" : "G+A รวม") : per90Mode ? "G+A / 90" : "G+A",
        a: per90Mode ? profileA.gaPer90 : profileA.ga,
        b: per90Mode ? profileB.gaPer90 : profileB.ga,
        show: (v) => (per90Mode ? formatDecimal(v) : formatInt(v)),
      },
      {
        k: "xg",
        l: lang === "th" ? (per90Mode ? "xG / 90" : "xG รวม") : per90Mode ? "xG / 90" : "xG",
        a: per90Mode ? (profileA.player.per90.xg ?? null) : (profileA.player.xg ?? null),
        b: per90Mode ? (profileB.player.per90.xg ?? null) : (profileB.player.xg ?? null),
        show: (v) => formatDecimal(v),
      },
      {
        k: "shots",
        l: lang === "th" ? (per90Mode ? "ยิง / 90" : "ยิงรวม") : per90Mode ? "Shots / 90" : "Shots",
        a: per90Mode ? profileA.player.per90.shots : profileA.shotsTotal,
        b: per90Mode ? profileB.player.per90.shots : profileB.shotsTotal,
        show: (v) => (per90Mode ? formatDecimal(v) : formatInt(v)),
      },
      {
        k: "kp",
        l: lang === "th" ? "คีย์พาส / 90" : "Key Passes / 90",
        a: profileA.player.per90.keyPasses,
        b: profileB.player.per90.keyPasses,
        show: (v) => formatDecimal(v),
      },
    ];
    return raw.filter((r) => !(r.a == null && r.b == null));
  }, [profileA, profileB, per90Mode, lang]);

  const renderPlayerCard = (
    profile: NonNullable<typeof profileA>,
    color: string,
    sideLabel: string,
    playerSeason: PlayerSeason
  ) => {
    const p: PlayerCompareRow = profile.player;
    return (
      <article className="dx-pcard" style={clubVars(color)}>
        <div className="dx-pcard-head">
          <div className="dx-pcard-id">
            <span className="dx-pcard-eyebrow">
              {sideLabel} · {p.position} · {playerSeason}
            </span>
            <h2>{p.name}</h2>
            <p className="dx-pcard-club">
              <Crest slug={p.clubSlug} src={p.clubLogo} size={20} />
              <span>{lang === "th" && p.clubNameTh ? p.clubNameTh : p.clubName}</span>
            </p>
          </div>
          <dl className="dx-pcard-meta">
            <div>
              <dt>{lang === "th" ? "อายุ" : "Age"}</dt>
              <dd>{formatInt(p.age)}</dd>
            </div>
            <div>
              <dt>{lang === "th" ? "ลงสนาม" : "Apps"}</dt>
              <dd>
                {formatInt(p.appearances)}
              </dd>
            </div>
            <div>
              <dt>{lang === "th" ? "นาที/นัด" : "Mins/app"}</dt>
              <dd>{formatDecimal(profile.minutesPerApp)}</dd>
            </div>
          </dl>
        </div>

        <div className="dx-pcard-tags">
          <span className="dx-badge dx-badge-acc">
            {lang === "th" && p.roleTh ? p.roleTh : p.role}
          </span>
          <span className="dx-badge">
            {formatInt(p.minutes)} {lang === "th" ? "นาที" : "mins"}
          </span>
          {p.nationality && <span className="dx-badge">{p.nationality}</span>}
        </div>
      </article>
    );
  };

  return (
    <div className="dx">
      <section className="dx-pagehead">
        <div className="dx-wrap dx-pagehead-in">
          <div className="dx-sechead">
            <p className="dx-hero-badge">
              <i aria-hidden data-live />
              {lang === "th"
                ? "เปรียบเทียบนักเตะ · เรดาร์เปอร์เซ็นไทล์"
                : "PLAYER COMPARISON · PERCENTILE RADAR"}
            </p>
            <button type="button" className="dx-btn" onClick={handleShare}>
              {copiedUrl ? <Check size={15} aria-hidden /> : <Link2 size={15} aria-hidden />}
              <span aria-live="polite">
                {copiedUrl
                  ? lang === "th"
                    ? "คัดลอกแล้ว!"
                    : "Copied!"
                  : lang === "th"
                    ? "แชร์คู่นี้"
                    : "Share matchup"}
              </span>
            </button>
          </div>

          <h1>
            {lang === "th" ? "เปรียบเทียบนักเตะลาลีกา" : "Compare La Liga Players"}
          </h1>
          <p>
            {lang === "th"
              ? "เรดาร์เปอร์เซ็นไทล์ สถิติต่อ 90 นาที กรวยโอกาสยิง เทียบข้ามฤดูกาลได้ (2024–2027) และหานักเตะฝาแฝดทางสถิติ"
              : "Percentile radar & pizza charts, cross-season matchups (2024–2027), shot funnels, peer scatter, and statistical twins."}
          </p>

          <div className="dx-ctrls">
            <Tabs
              label={lang === "th" ? "ฤดูกาล" : "Season"}
              value={seasonA === seasonB ? seasonA : "custom"}
              onChange={(v) => {
                if (isValidPlayerSeason(v)) handleSetBothSeasons(v);
              }}
              options={PLAYER_SEASONS.map((s) => ({
                v: s,
                label: `${s.slice(2, 4)}/${s.slice(7, 9)}`,
              }))}
            />

            <Tabs
              label={lang === "th" ? "โหมดตัวเลข" : "Metric mode"}
              value={per90Mode ? "per90" : "totals"}
              onChange={(v) => setPer90Mode(v === "per90")}
              options={[
                { v: "per90", label: lang === "th" ? "ต่อ 90 นาที" : "Per 90" },
                { v: "totals", label: lang === "th" ? "รวมทั้งฤดูกาล" : "Season Totals" },
              ]}
            />
          </div>
        </div>
      </section>

      {/* Presets & Player Selectors Bar */}
      <section className="dx-compbar">
        <div className="dx-wrap dx-compare-tray">
          {featuredPresets.length > 0 && (
            <div className="dx-presets">
              <span className="dx-presets-lbl">
                {lang === "th" ? "คู่เทียบไฮไลต์" : "Featured"}
              </span>
              <div
                className="dx-pills"
                role="group"
                aria-label={lang === "th" ? "คู่เทียบไฮไลต์ลาลีกา" : "Featured La Liga Matchups"}
              >
                {featuredPresets.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={
                      seasonA === seasonB &&
                      playerAId === m.playerIds[0] &&
                      playerBId === m.playerIds[1]
                    }
                    onClick={() => {
                      setSeasonB(seasonA);
                      setPlayerAId(m.playerIds[0]);
                      setPlayerBId(m.playerIds[1]);
                    }}
                  >
                    {lang === "th" ? m.titleTh : m.titleEn}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="dx-pcomp-bar">
            <select
              aria-label="Filter by position"
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value)}
              className="dx-select dx-select-sm"
            >
              <option value="ALL">{lang === "th" ? "ทุกตำแหน่ง" : "All Positions"}</option>
              <option value="FW">FW</option>
              <option value="MF">MF</option>
              <option value="DF">DF</option>
              <option value="GK">GK</option>
            </select>

            <div className="dx-pcomp-side" style={clubVars(COLOR_A)}>
              <select
                aria-label="Season for Player A"
                value={seasonA}
                onChange={(e) => setSeasonA(e.target.value as PlayerSeason)}
                className="dx-select dx-select-sm dx-pcomp-s"
              >
                {PLAYER_SEASONS.map((s) => (
                  <option key={s} value={s}>
                    {s.slice(2, 4)}/{s.slice(7, 9)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select Player A"
                value={playerAId}
                onChange={(e) => setPlayerAId(e.target.value)}
                className="dx-select dx-select-sm dx-pcomp-p"
              >
                {filteredPlayersA.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.clubName} ({p.position})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwap}
              className="dx-btn dx-btn-sm dx-pcomp-swap"
            >
              <ArrowLeftRight size={14} aria-hidden />
              <span>{lang === "th" ? "สลับฝั่ง" : "Swap"}</span>
            </button>

            <div className="dx-pcomp-side" style={clubVars(COLOR_B)}>
              <select
                aria-label="Season for Player B"
                value={seasonB}
                onChange={(e) => setSeasonB(e.target.value as PlayerSeason)}
                className="dx-select dx-select-sm dx-pcomp-s"
              >
                {PLAYER_SEASONS.map((s) => (
                  <option key={s} value={s}>
                    {s.slice(2, 4)}/{s.slice(7, 9)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select Player B"
                value={playerBId}
                onChange={(e) => setPlayerBId(e.target.value)}
                className="dx-select dx-select-sm dx-pcomp-p"
              >
                {filteredPlayersB.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.clubName} ({p.position})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isCrossSeason && (
            <p className="dx-notice-inline">
              {lang === "th"
                ? `โหมดเทียบข้ามฤดูกาล: นักเตะ A (${seasonA}) vs นักเตะ B (${seasonB}) — เปอร์เซ็นไทล์ของแต่ละคนคำนวณเทียบกับนักเตะในฤดูกาลของตัวเอง`
                : `Cross-season matchup active: Player A (${seasonA}) vs Player B (${seasonB}) — each player's percentiles are ranked against their own season's peer pool.`}
            </p>
          )}
        </div>
      </section>

      {!loading && !error && missingPlayer && (
        <div className="dx-wrap pt-6">
          <p className="dx-none" role="status">
            {lang === "th"
              ? `${missingPlayer} ไม่อยู่ในกลุ่มนักเตะที่เปรียบเทียบได้ของฤดูกาล ${seasonA} จึงแสดงคู่แนะนำแทน`
              : `${missingPlayer} is not in the ${seasonA} comparison pool, so the featured matchup is shown instead.`}
          </p>
        </div>
      )}

      {loading ? (
        <div className="dx-wrap py-6">
          <Skeleton
            h={560}
            label={lang === "th" ? "กำลังโหลดข้อมูลเปรียบเทียบนักเตะ..." : "Loading player comparison..."}
          />
        </div>
      ) : error ? (
        <div className="dx-wrap py-6">
          <Notice
            title={lang === "th" ? "โหลดข้อมูลเปรียบเทียบนักเตะไม่สำเร็จ" : "Could not load player comparison"}
            body={error}
            action={
              <button
                type="button"
                className="dx-btn dx-btn-solid"
                onClick={() => setRetryTick((x) => x + 1)}
              >
                {lang === "th" ? "ลองใหม่" : "Retry"}
              </button>
            }
          />
        </div>
      ) : profileA && profileB && pctA && pctB && edgeStats ? (
        <div className="dx-wrap dx-stack">
          {/* Player Cards A & B + Center Profile Edge & Style Overlap */}
          <section className="dx-pcomp-cards">
            {renderPlayerCard(profileA, COLOR_A, lang === "th" ? "นักเตะ A" : "Player A", seasonA)}

            <div className="dx-edgebox">
              <div>
                <div className="dx-edgebox-top">
                  <b style={{ color: "var(--accent)" }}>
                    {formatInt(edgeStats.winsA)}{" "}
                    {lang === "th" ? "แกน" : edgeStats.winsA === 1 ? "axis" : "axes"}
                  </b>
                  <span>{lang === "th" ? "ความได้เปรียบโปรไฟล์" : "Profile Edge"}</span>
                  <b style={{ color: "#2563eb" }}>
                    {formatInt(edgeStats.winsB)}{" "}
                    {lang === "th" ? "แกน" : edgeStats.winsB === 1 ? "axis" : "axes"}
                  </b>
                </div>
                <div className="dx-edgebox-bar" aria-hidden>
                  <i
                    style={{
                      width: `${(edgeStats.winsA / edgeStats.axes) * 100}%`,
                      background: COLOR_A,
                    }}
                  />
                  <i
                    style={{
                      width: `${(edgeStats.ties / edgeStats.axes) * 100}%`,
                      background: "var(--line)",
                    }}
                  />
                  <i
                    style={{
                      width: `${(edgeStats.winsB / edgeStats.axes) * 100}%`,
                      background: COLOR_B,
                    }}
                  />
                </div>
              </div>

              <div className="dx-edgebox-ov">
                <span>{lang === "th" ? "ความคล้ายคลึงสไตล์การเล่น" : "Style Overlap"}</span>
                <strong>{formatPercent(edgeStats.overlap)}</strong>
              </div>
            </div>

            {renderPlayerCard(profileB, COLOR_B, lang === "th" ? "นักเตะ B" : "Player B", seasonB)}
          </section>

          {/* Headline Duel Comparison */}
          {duelRows.length > 0 && (
            <section>
              <h2>
                {lang === "th"
                  ? per90Mode
                    ? "สถิติเด่นต่อ 90 นาที"
                    : "สถิติเด่นรวมทั้งฤดูกาล"
                  : per90Mode
                    ? "Headline Comparison (Per 90)"
                    : "Headline Comparison (Totals)"}
              </h2>
              <Duel
                rows={duelRows}
                a={profileA.player.name}
                b={profileB.player.name}
                colors={[COLOR_A, COLOR_B]}
              />
            </section>
          )}

          {/* Percentile Radar / Dual Pizza Chart */}
          <PlayerRadarChart
            lang={lang}
            profileA={profileA}
            profileB={profileB}
            pctA={pctA}
            pctB={pctB}
            peerScope={peerScope}
            onPeerScopeChange={setPeerScope}
          />

          {/* Scouting Summary, Shot Funnel, Peer Scatter, Tug-of-War, Trajectory & Twins */}
          <PlayerAnalyticsSections
            lang={lang}
            profileA={profileA}
            profileB={profileB}
            allProfiles={scatterPool}
            pctA={pctA}
            pctB={pctB}
            per90Mode={per90Mode}
            onCompareTwin={(twinId) => {
              setSeasonB(seasonA);
              setPlayerBId(twinId);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
