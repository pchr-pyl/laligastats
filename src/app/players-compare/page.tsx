"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, RefreshCw, Share2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { fetchPlayersCompare } from "@/lib/data";
import { formatDecimal, formatInt, formatPercent } from "@/lib/format";
import {
  RADAR_AXES,
  computePercentiles,
  computeStyleOverlap,
  deriveProfile,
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
        const qA = urlParams?.get("a") || "";
        const qB = urlParams?.get("b") || "";

        setPlayerAId((prevA) => {
          if (prevA && listA.some((p) => p.id === prevA)) return prevA;
          if (qA && listA.some((p) => p.id === qA)) return qA;
          return resA.featuredMatchups?.[0]?.playerIds?.[0] || listA[0]?.id || "";
        });

        setPlayerBId((prevB) => {
          if (prevB && listB.some((p) => p.id === prevB)) return prevB;
          if (qB && listB.some((p) => p.id === qB)) return qB;
          const candidate =
            resB.featuredMatchups?.[0]?.playerIds?.[1] ||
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
  }, [seasonA, seasonB]);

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

  // Featured La Liga Presets from active Season A pool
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

  // Each player's percentile is ranked against their own season's La Liga peer pool!
  const pctA = useMemo(
    () => (profileA ? computePercentiles(profileA, profilesA, peerScope) : null),
    [profileA, profilesA, peerScope]
  );
  const pctB = useMemo(
    () => (profileB ? computePercentiles(profileB, profilesB, peerScope) : null),
    [profileB, profilesB, peerScope]
  );

  // Combined peer pool for league scatter & twins (ensure Player B is present when cross-season)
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
    for (const axis of RADAR_AXES) {
      if (pctA[axis.key] > pctB[axis.key]) winsA += 1;
      else if (pctB[axis.key] > pctA[axis.key]) winsB += 1;
      else ties += 1;
    }
    const overlap = computeStyleOverlap(pctA, pctB);
    return { winsA, winsB, ties, overlap };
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

  const renderPlayerCard = (
    profile: NonNullable<typeof profileA>,
    color: string,
    sideLabel: string,
    playerSeason: PlayerSeason
  ) => {
    const p: PlayerCompareRow = profile.player;
    return (
      <div
        className="card-surface p-4 sm:p-5"
        style={{ borderTop: `4px solid ${color}` }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest" style={{ color }}>
              <span>{sideLabel} · {p.position}</span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text)",
                }}
              >
                {playerSeason}
              </span>
            </div>
            <h2 className="mt-0.5 truncate font-display text-xl font-bold text-[var(--text)]">
              {p.name}
            </h2>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              {p.clubLogo && (
                <img src={p.clubLogo} alt="" className="h-4 w-4 object-contain" />
              )}
              <span>{lang === "th" && p.clubNameTh ? p.clubNameTh : p.clubName}</span>
            </div>
          </div>
          <div className="text-right text-xs tabular-nums text-[var(--text-muted)]">
            <div>
              {lang === "th" ? "อายุ" : "Age"}:{" "}
              <strong className="text-[var(--text)]">{formatInt(p.age)}</strong>
            </div>
            <div>
              {lang === "th" ? "ตัวจริง" : "Starts"}:{" "}
              <strong className="text-[var(--text)]">{formatInt(profile.starts)}</strong>/
              {formatInt(p.appearances)}
            </div>
            <div>
              {lang === "th" ? "นาที" : "Mins"}:{" "}
              <strong className="text-[var(--text)]">
                {formatPercent(profile.minutesPct)}
              </strong>
            </div>
          </div>
        </div>

        {/* Style Role Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color,
            }}
          >
            {lang === "th" && p.roleTh ? p.roleTh : p.role}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            {formatInt(p.minutes)} {lang === "th" ? "นาที" : "mins"}
          </span>
          {p.nationality && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-secondary)",
              }}
            >
              {p.nationality}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      {/* Controls Header */}
      <section className="card-surface mb-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
              {lang === "th" ? "เปรียบเทียบนักเตะลาลีกา" : "Compare La Liga Players"}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {lang === "th"
                ? "เรดาร์เปอร์เซ็นไทล์ 10 มิติ สถิติต่อ 90 นาที กรวยโอกาสยิง เทียบข้ามฤดูกาลได้ (2024–2027) และหานักเตะฝาแฝดทางสถิติ"
                : "10-axis percentile radar & pizza charts, cross-season matchups (2024–2027), shot funnels, peer scatter, and statistical twins."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Season Switcher */}
            <div
              className="inline-flex h-9 items-center rounded-lg border p-0.5 text-xs font-semibold"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
              }}
            >
              {PLAYER_SEASONS.map((s) => {
                const active = seasonA === s && seasonB === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSetBothSeasons(s)}
                    className="rounded-md px-2.5 py-1 cursor-pointer tabular-nums"
                    style={
                      active
                        ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                        : { color: "var(--text-secondary)" }
                    }
                  >
                    {s.slice(2, 4)}/{s.slice(7, 9)}
                  </button>
                );
              })}
            </div>

            {/* Per 90 / Season Totals */}
            <div
              className="inline-flex h-9 items-center rounded-lg border p-0.5 text-xs font-semibold"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
              }}
            >
              <button
                type="button"
                onClick={() => setPer90Mode(true)}
                className="rounded-md px-3 py-1 cursor-pointer"
                style={
                  per90Mode
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {lang === "th" ? "ต่อ 90 นาที" : "Per 90"}
              </button>
              <button
                type="button"
                onClick={() => setPer90Mode(false)}
                className="rounded-md px-3 py-1 cursor-pointer"
                style={
                  !per90Mode
                    ? { backgroundColor: "var(--surface)", color: "var(--brand-text)" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {lang === "th" ? "รวมทั้งฤดูกาล" : "Season Totals"}
              </button>
            </div>

            {/* Share matchup */}
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              {copiedUrl ? <Check size={14} className="text-[var(--success)]" /> : <Share2 size={14} />}
              <span>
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
        </div>

        {/* Featured La Liga Presets */}
        {featuredPresets.length > 0 && (
          <div
            className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4"
            style={{ borderColor: "var(--border-light)" }}
          >
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              {lang === "th" ? "คู่เทียบไฮไลต์ลาลีกา:" : "Featured La Liga Matchups:"}
            </span>
            {featuredPresets.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setSeasonB(seasonA);
                  setPlayerAId(m.playerIds[0]);
                  setPlayerBId(m.playerIds[1]);
                }}
                className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              >
                {lang === "th" ? m.titleTh : m.titleEn}
              </button>
            ))}
          </div>
        )}

        {/* Position filter + Player A (with Season A) & Player B (with Season B) Selectors + Swap */}
        <div className="mt-4 grid grid-cols-1 items-center gap-3 lg:grid-cols-12">
          <div className="lg:col-span-2">
            <select
              aria-label="Filter by position"
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value)}
              className="h-10 w-full rounded-xl border px-3 text-xs font-semibold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <option value="ALL">{lang === "th" ? "ทุกตำแหน่ง" : "All Positions"}</option>
              <option value="FW">FW</option>
              <option value="MF">MF</option>
              <option value="DF">DF</option>
              <option value="GK">GK</option>
            </select>
          </div>

          {/* Player A + Season A */}
          <div className="flex gap-2 lg:col-span-4">
            <select
              aria-label="Season for Player A"
              value={seasonA}
              onChange={(e) => setSeasonA(e.target.value as PlayerSeason)}
              className="h-10 w-[92px] shrink-0 rounded-xl border-2 px-2 text-xs font-bold tabular-nums outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: COLOR_A,
                color: "var(--text)",
              }}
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
              className="h-10 min-w-0 flex-1 rounded-xl border-2 px-3 text-xs font-bold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: COLOR_A,
                color: "var(--text)",
              }}
            >
              {filteredPlayersA.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.clubName} ({p.position})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center lg:col-span-2">
            <button
              type="button"
              onClick={handleSwap}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-bold transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <ArrowLeftRight size={14} />
              <span>{lang === "th" ? "สลับฝั่ง" : "Swap players"}</span>
            </button>
          </div>

          {/* Player B + Season B */}
          <div className="flex gap-2 lg:col-span-4">
            <select
              aria-label="Season for Player B"
              value={seasonB}
              onChange={(e) => setSeasonB(e.target.value as PlayerSeason)}
              className="h-10 w-[92px] shrink-0 rounded-xl border-2 px-2 text-xs font-bold tabular-nums outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: COLOR_B,
                color: "var(--text)",
              }}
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
              className="h-10 min-w-0 flex-1 rounded-xl border-2 px-3 text-xs font-bold outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: COLOR_B,
                color: "var(--text)",
              }}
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
          <div
            className="mt-3 rounded-lg border px-3 py-1.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--info-soft)",
              borderColor: "var(--info)",
              color: "var(--info-text)",
            }}
          >
            {lang === "th"
              ? `โหมดเทียบข้ามฤดูกาล: นักเตะ A (${seasonA}) vs นักเตะ B (${seasonB}) — เปอร์เซ็นไทล์ของแต่ละคนคำนวณเทียบกับนักเตะในฤดูกาลของตัวเอง`
              : `Cross-season matchup active: Player A (${seasonA}) vs Player B (${seasonB}) — each player's percentiles are ranked against their own season's peer pool.`}
          </div>
        )}
      </section>

      {loading && (
        <div className="card-surface flex min-h-[240px] items-center justify-center p-10 text-sm text-[var(--text-muted)]">
          <RefreshCw size={18} className="mr-2 animate-spin text-[var(--brand)]" />
          <span>{lang === "th" ? "กำลังโหลดข้อมูลเปรียบเทียบนักเตะ..." : "Loading player comparison..."}</span>
        </div>
      )}

      {!loading && error && (
        <div className="card-surface p-8 text-center text-sm font-semibold text-[var(--danger)]">
          {error}
        </div>
      )}

      {!loading && !error && profileA && profileB && pctA && pctB && edgeStats && (
        <div className="space-y-6">
          {/* Player Cards A & B + Center Profile Edge & Style Overlap */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-4">
              {renderPlayerCard(profileA, COLOR_A, lang === "th" ? "นักเตะ A" : "Player A", seasonA)}
            </div>

            {/* Profile Edge Bar + Style Overlap % */}
            <div className="lg:col-span-4 card-surface flex flex-col justify-between p-4 sm:p-5">
              <div>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span style={{ color: "var(--brand-text)" }}>
                    {formatInt(edgeStats.winsA)} {lang === "th" ? "แกน" : edgeStats.winsA === 1 ? "axis" : "axes"}
                  </span>
                  <span className="uppercase tracking-wider text-[var(--text-muted)]">
                    {lang === "th" ? "ความได้เปรียบโปรไฟล์" : "Profile Edge"}
                  </span>
                  <span style={{ color: "var(--info-text)" }}>
                    {formatInt(edgeStats.winsB)} {lang === "th" ? "แกน" : edgeStats.winsB === 1 ? "axis" : "axes"}
                  </span>
                </div>
                <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                  <div
                    style={{
                      width: `${(edgeStats.winsA / RADAR_AXES.length) * 100}%`,
                      backgroundColor: COLOR_A,
                    }}
                  />
                  <div
                    style={{
                      width: `${(edgeStats.ties / RADAR_AXES.length) * 100}%`,
                      backgroundColor: "var(--chart-neutral)",
                    }}
                  />
                  <div
                    style={{
                      width: `${(edgeStats.winsB / RADAR_AXES.length) * 100}%`,
                      backgroundColor: COLOR_B,
                    }}
                  />
                </div>
              </div>

              <div
                className="mt-4 flex items-center justify-between rounded-xl border px-3.5 py-2.5"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border)",
                }}
              >
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {lang === "th" ? "ความคล้ายคลึงสไตล์การเล่น" : "Style Overlap"}
                </span>
                <span className="font-display text-xl font-bold tabular-nums text-[var(--text)]">
                  {formatPercent(edgeStats.overlap)}
                </span>
              </div>
            </div>

            <div className="lg:col-span-4">
              {renderPlayerCard(profileB, COLOR_B, lang === "th" ? "นักเตะ B" : "Player B", seasonB)}
            </div>
          </div>

          {/* Headline Comparisons (hide cards where both sides are missing '—') */}
          {(() => {
            const items = [
              {
                labelEn: per90Mode ? "Goals / 90" : "Goals",
                labelTh: per90Mode ? "ประตู / 90" : "ประตู",
                a: per90Mode ? formatDecimal(profileA.player.per90.goals) : formatInt(profileA.player.goals),
                b: per90Mode ? formatDecimal(profileB.player.per90.goals) : formatInt(profileB.player.goals),
                aBetter: (per90Mode ? profileA.player.per90.goals : profileA.player.goals) >
                  (per90Mode ? profileB.player.per90.goals : profileB.player.goals),
              },
              {
                labelEn: per90Mode ? "Assists / 90" : "Assists",
                labelTh: per90Mode ? "แอสซิสต์ / 90" : "แอสซิสต์",
                a: per90Mode ? formatDecimal(profileA.player.per90.assists) : formatInt(profileA.player.assists),
                b: per90Mode ? formatDecimal(profileB.player.per90.assists) : formatInt(profileB.player.assists),
                aBetter: (per90Mode ? profileA.player.per90.assists : profileA.player.assists) >
                  (per90Mode ? profileB.player.per90.assists : profileB.player.assists),
              },
              {
                labelEn: per90Mode ? "G+A / 90" : "G+A",
                labelTh: per90Mode ? "G+A / 90" : "G+A รวม",
                a: per90Mode ? formatDecimal(profileA.gaPer90) : formatInt(profileA.ga),
                b: per90Mode ? formatDecimal(profileB.gaPer90) : formatInt(profileB.ga),
                aBetter: (per90Mode ? profileA.gaPer90 : profileA.ga) >
                  (per90Mode ? profileB.gaPer90 : profileB.ga),
              },
              {
                labelEn: per90Mode ? "xG / 90" : "xG",
                labelTh: per90Mode ? "xG / 90" : "xG รวม",
                a: formatDecimal(per90Mode ? profileA.player.per90.xg : profileA.player.xg),
                b: formatDecimal(per90Mode ? profileB.player.per90.xg : profileB.player.xg),
                aBetter: (per90Mode ? (profileA.player.per90.xg ?? 0) : (profileA.player.xg ?? 0)) >
                  (per90Mode ? (profileB.player.per90.xg ?? 0) : (profileB.player.xg ?? 0)),
              },
              {
                labelEn: per90Mode ? "Shots / 90" : "Shots",
                labelTh: per90Mode ? "ยิง / 90" : "ยิงรวม",
                a: per90Mode ? formatDecimal(profileA.player.per90.shots) : formatInt(profileA.shotsTotal),
                b: per90Mode ? formatDecimal(profileB.player.per90.shots) : formatInt(profileB.shotsTotal),
                aBetter: (per90Mode ? profileA.player.per90.shots : profileA.shotsTotal) >
                  (per90Mode ? profileB.player.per90.shots : profileB.shotsTotal),
              },
              {
                labelEn: "Key Passes / 90",
                labelTh: "คีย์พาส / 90",
                a: formatDecimal(profileA.player.per90.keyPasses),
                b: formatDecimal(profileB.player.per90.keyPasses),
                aBetter: profileA.player.per90.keyPasses > profileB.player.per90.keyPasses,
              },
            ].filter((item) => !(item.a === "—" && item.b === "—"));
            if (items.length === 0) return null;
            const gridCols =
              items.length <= 3
                ? "grid-cols-1 sm:grid-cols-3"
                : items.length === 4
                  ? "grid-cols-2 lg:grid-cols-4"
                  : items.length === 5
                    ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                    : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6";
            return (
              <div className={`grid gap-3 ${gridCols}`}>
                {items.map((item) => (
                  <div key={item.labelEn} className="card-surface p-3.5 text-center">
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {lang === "th" ? item.labelTh : item.labelEn}
                    </div>
                    <div className="mt-2 flex items-baseline justify-center gap-2 font-display text-lg font-bold tabular-nums">
                      <span style={{ color: "var(--brand-text)", opacity: item.aBetter ? 1 : 0.72 }}>
                        {item.a}
                      </span>
                      <span className="text-xs font-normal text-[var(--text-muted)]">vs</span>
                      <span style={{ color: "var(--info-text)", opacity: item.aBetter ? 0.72 : 1 }}>
                        {item.b}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* 10-Axis Radar / Dual Pizza Chart */}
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
      )}
    </div>
  );
}
