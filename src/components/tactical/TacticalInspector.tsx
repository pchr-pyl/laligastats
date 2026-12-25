"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  Keyboard,
  Layers,
  Palette,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import {
  BASE_FORMATIONS,
  FALLBACK_LALIGA_CLUBS,
  PHASE_PRESETS,
  PITCH_SURFACES,
  TACTICAL_COLORS,
  TACTICAL_TOOLS,
  ZONE_GRID_OPTIONS,
  normalizePositionGroup,
  type PositionGroup,
  type TacticalSquadPlayer,
} from "@/components/tactical/presets";
import { fetchClubDossier, fetchClubs } from "@/lib/data";
import type { ClubInfo, SquadPlayerRow } from "@/lib/types";
import type { Lang } from "@/store/useAppStore";
import { useTacticalStore, type TeamSide } from "@/store/useTacticalStore";

interface TacticalInspectorProps {
  lang: Lang;
}

type InspectorTab = "squad" | "tactics" | "style";
type PosFilter = "ALL" | PositionGroup;

function extractSquadFromDossier(
  squadData: Record<string, SquadPlayerRow[]> | SquadPlayerRow[] | undefined,
  latestSeason: string
): TacticalSquadPlayer[] {
  let rows: SquadPlayerRow[] = [];
  if (Array.isArray(squadData)) {
    rows = squadData;
  } else if (squadData && typeof squadData === "object") {
    if (Array.isArray(squadData[latestSeason])) {
      rows = squadData[latestSeason];
    } else {
      const firstKey = Object.keys(squadData)[0];
      if (firstKey && Array.isArray(squadData[firstKey])) {
        rows = squadData[firstKey];
      }
    }
  }

  return rows
    .filter((r) => r && r.name)
    .sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0))
    .map((r, idx) => ({
      id: r.id || `pl-${idx}-${r.name.toLowerCase().replace(/\s+/g, "-")}`,
      name: r.name,
      number: typeof r.number === "number" && r.number > 0 ? r.number : idx + 1,
      position: normalizePositionGroup(r.position),
      role: r.role || r.position,
    }));
}

export function TacticalInspector({ lang }: TacticalInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>("squad");
  const [activeSide, setActiveSide] = useState<TeamSide>("home");
  const [clubs, setClubs] = useState<ClubInfo[]>([]);
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [selectedPitchTokenId, setSelectedPitchTokenId] = useState<string | null>(null);

  // Add Custom Player state
  const [showAddForm, setShowAddForm] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customNum, setCustomNum] = useState("25");
  const [customPos, setCustomPos] = useState<PositionGroup>("MF");

  // Save Custom Formation state
  const [customFormName, setCustomFormName] = useState("");

  const homeTeam = useTacticalStore((s) => s.homeTeam);
  const awayTeam = useTacticalStore((s) => s.awayTeam);
  const scenes = useTacticalStore((s) => s.scenes);
  const activeSceneIndex = useTacticalStore((s) => s.activeSceneIndex);
  const customFormations = useTacticalStore((s) => s.customFormations);
  const zoneGrid = useTacticalStore((s) => s.zoneGrid);
  const surface = useTacticalStore((s) => s.surface);
  const tokenSize = useTacticalStore((s) => s.tokenSize);
  const showNames = useTacticalStore((s) => s.showNames);
  const showNumbers = useTacticalStore((s) => s.showNumbers);
  const showPositions = useTacticalStore((s) => s.showPositions);
  const strokeColor = useTacticalStore((s) => s.strokeColor);
  const strokeWidth = useTacticalStore((s) => s.strokeWidth);
  const strokeOpacity = useTacticalStore((s) => s.strokeOpacity);
  const fillOpacity = useTacticalStore((s) => s.fillOpacity);
  const textSize = useTacticalStore((s) => s.textSize);

  const setTeamClub = useTacticalStore((s) => s.setTeamClub);
  const updateTeamColors = useTacticalStore((s) => s.updateTeamColors);
  const addCustomPlayer = useTacticalStore((s) => s.addCustomPlayer);
  const swapPitchAndBenchPlayer = useTacticalStore((s) => s.swapPitchAndBenchPlayer);
  const applyFormation = useTacticalStore((s) => s.applyFormation);
  const applyPhasePreset = useTacticalStore((s) => s.applyPhasePreset);
  const saveCustomFormation = useTacticalStore((s) => s.saveCustomFormation);
  const deleteCustomFormation = useTacticalStore((s) => s.deleteCustomFormation);
  const setZoneGrid = useTacticalStore((s) => s.setZoneGrid);
  const setSurface = useTacticalStore((s) => s.setSurface);
  const setTokenSize = useTacticalStore((s) => s.setTokenSize);
  const setShowNames = useTacticalStore((s) => s.setShowNames);
  const setShowNumbers = useTacticalStore((s) => s.setShowNumbers);
  const setShowPositions = useTacticalStore((s) => s.setShowPositions);
  const setStrokeColor = useTacticalStore((s) => s.setStrokeColor);
  const setStrokeWidth = useTacticalStore((s) => s.setStrokeWidth);
  const setStrokeOpacity = useTacticalStore((s) => s.setStrokeOpacity);
  const setFillOpacity = useTacticalStore((s) => s.setFillOpacity);
  const setTextSize = useTacticalStore((s) => s.setTextSize);

  useEffect(() => {
    let cancelled = false;
    fetchClubs()
      .then((list) => {
        if (!cancelled && list.length > 0) {
          setClubs(list);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const clubOptions = useMemo(() => {
    if (clubs.length > 0) {
      return clubs.map((c) => {
        const preset = FALLBACK_LALIGA_CLUBS.find((f) => f.slug === c.slug);
        return {
          slug: c.slug,
          name: c.name,
          nameTh: c.nameTh || preset?.nameTh || c.name,
          shortName: c.shortName || preset?.shortName || c.slug.slice(0, 3).toUpperCase(),
          logo: c.logo || preset?.logo || `/logos/${c.slug}.svg`,
          kitColor: preset?.kitColor || c.color || "#a50044",
          numberColor: preset?.numberColor || "#ffffff",
          gkColor: preset?.gkColor || "#22c55e",
        };
      });
    }
    return FALLBACK_LALIGA_CLUBS;
  }, [clubs]);

  const activeTeam = activeSide === "home" ? homeTeam : awayTeam;
  const activeScene = scenes[activeSceneIndex] ?? scenes[0];
  const pitchTokens =
    activeSide === "home" ? activeScene?.homePlayers ?? [] : activeScene?.awayPlayers ?? [];

  const onPitchPlayerIds = useMemo(
    () => new Set(pitchTokens.map((p) => p.playerId)),
    [pitchTokens]
  );

  const benchPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTeam.squad.filter((p) => {
      if (onPitchPlayerIds.has(p.id)) return false;
      if (posFilter !== "ALL" && p.position !== posFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !String(p.number).includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeTeam.squad, onPitchPlayerIds, posFilter, searchQuery]);

  const filteredPitchTokens = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pitchTokens.filter((p) => {
      if (posFilter !== "ALL" && p.position !== posFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !String(p.number).includes(q) &&
        !p.role.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [pitchTokens, posFilter, searchQuery]);

  const handleSelectClub = async (slug: string) => {
    const club = clubOptions.find((c) => c.slug === slug);
    if (!club) return;
    setSelectedPitchTokenId(null);

    // Immediately apply fallback squad so UI is instant
    setTeamClub(activeSide, club);
    setLoadingSlug(slug);

    try {
      const dossier = await fetchClubDossier(slug);
      const realSquad = extractSquadFromDossier(dossier.squad, dossier.latestSeason);
      if (realSquad.length > 0) {
        setTeamClub(activeSide, club, realSquad);
      }
    } catch {
      // Fallback squad already loaded cleanly
    } finally {
      setLoadingSlug((prev) => (prev === slug ? null : prev));
    }
  };

  const handleAddCustomPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const num = Math.max(1, Math.min(99, parseInt(customNum, 10) || 99));
    addCustomPlayer(activeSide, {
      name: customName.trim(),
      number: num,
      position: customPos,
    });
    setCustomName("");
    setCustomNum("25");
    setShowAddForm(false);
  };

  const handleSwapWithBench = (benchPlayerId: string) => {
    const targetTokenId = selectedPitchTokenId ?? pitchTokens[pitchTokens.length - 1]?.id;
    if (!targetTokenId) return;
    swapPitchAndBenchPlayer(activeSide, targetTokenId, benchPlayerId);
    setSelectedPitchTokenId(null);
  };

  const formationKeys = Object.keys(BASE_FORMATIONS);

  return (
    <aside
      aria-label="Tactical inspector"
      className="flex w-[320px] shrink-0 flex-col border-l overflow-hidden"
      style={{
        backgroundColor: "var(--tb-panel)",
        borderColor: "var(--tb-border)",
        color: "var(--tb-text)",
      }}
    >
      {/* 3 Inspector Tabs */}
      <div
        className="grid grid-cols-3 border-b p-1.5 gap-1 shrink-0"
        style={{
          backgroundColor: "var(--tb-bar)",
          borderColor: "var(--tb-border)",
        }}
      >
        {(
          [
            { id: "squad", icon: Users, en: "Squad", th: "นักเตะ" },
            { id: "tactics", icon: Layers, en: "Tactics", th: "แท็กติก" },
            { id: "style", icon: Palette, en: "Style", th: "สไตล์" },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer"
              style={
                active
                  ? { backgroundColor: "var(--brand-fill)", color: "#ffffff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              <Icon size={13} />
              <span>{lang === "th" ? item.th : item.en}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3.5 text-xs">
        {/* Home / Away Toggle (shared by Squad & Tactics) */}
        {tab !== "style" && (
          <div
            className="grid grid-cols-2 rounded-lg border p-1 gap-1"
            style={{
              backgroundColor: "var(--tb-input)",
              borderColor: "var(--tb-border)",
            }}
          >
            {(["home", "away"] as const).map((side) => {
              const team = side === "home" ? homeTeam : awayTeam;
              const active = activeSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => {
                    setActiveSide(side);
                    setSelectedPitchTokenId(null);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-all cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--tb-card)",
                          color: "var(--tb-text)",
                          boxShadow: "var(--shadow-sm)",
                        }
                      : { color: "var(--text-muted)" }
                  }
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/40 shrink-0"
                    style={{ backgroundColor: team.kitColor }}
                  />
                  <span>
                    {side === "home"
                      ? lang === "th"
                        ? "เหย้า (11)"
                        : "Home (11)"
                      : lang === "th"
                      ? "เยือน (11)"
                      : "Away (11)"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ==================== SQUAD TAB ==================== */}
        {tab === "squad" && (
          <>
            {/* La Liga Club Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="tactical-club-select" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {lang === "th" ? "เลือกสโมสรลาลีกา" : "La Liga Club"}
                </label>
                {loadingSlug === activeTeam.clubSlug && (
                  <span className="text-[11px] text-[var(--info-text)]">
                    {lang === "th" ? "กำลังโหลดรายชื่อ..." : "Loading squad..."}
                  </span>
                )}
              </div>
              <select
                id="tactical-club-select"
                aria-label={lang === "th" ? "เลือกสโมสรลาลีกา" : "Select La Liga club"}
                value={activeTeam.clubSlug}
                onChange={(e) => handleSelectClub(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--tb-input)",
                  borderColor: "var(--tb-border)",
                  color: "var(--tb-text)",
                }}
              >
                {clubOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {lang === "th" ? `${c.nameTh} (${c.shortName})` : `${c.name} (${c.shortName})`}
                  </option>
                ))}
              </select>
            </div>

            {/* Kit / Number / GK Color Pickers */}
            <div
              className="grid grid-cols-3 gap-2 rounded-lg border p-2.5"
              style={{
                backgroundColor: "var(--tb-card)",
                borderColor: "var(--tb-border)",
              }}
            >
              {(
                [
                  { key: "kitColor", labelEn: "Kit", labelTh: "เสื้อ" },
                  { key: "numberColor", labelEn: "Number", labelTh: "เบอร์" },
                  { key: "gkColor", labelEn: "GK", labelTh: "ผู้รักษาประตู" },
                ] as const
              ).map((c) => (
                <label key={c.key} className="flex flex-col items-center gap-1 cursor-pointer">
                  <span className="text-[10px] font-medium text-[var(--text-muted)]">
                    {lang === "th" ? c.labelTh : c.labelEn}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label={lang === "th" ? c.labelTh : `${c.labelEn} color`}
                      value={activeTeam[c.key]}
                      onChange={(e) => updateTeamColors(activeSide, { [c.key]: e.target.value })}
                      className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </div>
                </label>
              ))}
            </div>

            {/* Search + Add Custom Player */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search
                    size={13}
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  />
                  <input
                    type="text"
                    aria-label={lang === "th" ? "ค้นหานักเตะ" : "Search player"}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={lang === "th" ? "ค้นหานักเตะ..." : "Search player..."}
                    className="w-full rounded-lg border py-1.5 pl-8 pr-2.5 text-xs"
                    style={{
                      backgroundColor: "var(--tb-input)",
                      borderColor: "var(--tb-border)",
                      color: "var(--tb-text)",
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: showAddForm ? "var(--brand-fill)" : "var(--tb-card)",
                    borderColor: showAddForm ? "var(--brand-fill)" : "var(--tb-border)",
                    color: showAddForm ? "#ffffff" : "var(--tb-text)",
                  }}
                >
                  <Plus size={13} />
                  <span>{lang === "th" ? "เพิ่ม" : "Add"}</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleAddCustomPlayer}
                  className="space-y-2 rounded-lg border p-2.5"
                  style={{
                    backgroundColor: "var(--tb-card)",
                    borderColor: "var(--tb-border)",
                  }}
                >
                  <div className="text-[11px] font-semibold">
                    {lang === "th" ? "เพิ่มนักเตะกำหนดเอง" : "Add Custom Player"}
                  </div>
                  <input
                    type="text"
                    required
                    aria-label={lang === "th" ? "ชื่อนักเตะ" : "Custom player name"}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={lang === "th" ? "ชื่อนักเตะ" : "Player name"}
                    className="w-full rounded border px-2 py-1 text-xs"
                    style={{
                      backgroundColor: "var(--tb-input)",
                      borderColor: "var(--tb-border)",
                      color: "var(--tb-text)",
                    }}
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      aria-label={lang === "th" ? "หมายเลขเสื้อ" : "Shirt number"}
                      value={customNum}
                      onChange={(e) => setCustomNum(e.target.value)}
                      placeholder="#"
                      className="w-16 rounded border px-2 py-1 text-xs tabular-nums"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                        color: "var(--tb-text)",
                      }}
                    />
                    <select
                      aria-label={lang === "th" ? "ตำแหน่งนักเตะ" : "Player position"}
                      value={customPos}
                      onChange={(e) => setCustomPos(e.target.value as PositionGroup)}
                      className="flex-1 rounded border px-2 py-1 text-xs"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                        color: "var(--tb-text)",
                      }}
                    >
                      <option value="GK">GK</option>
                      <option value="DF">DF</option>
                      <option value="MF">MF</option>
                      <option value="FW">FW</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: "var(--tb-accent)" }}
                    >
                      {lang === "th" ? "บันทึก" : "Save"}
                    </button>
                  </div>
                </form>
              )}

              {/* Position Filter Pills */}
              <div className="grid grid-cols-5 gap-1">
                {(["ALL", "GK", "DF", "MF", "FW"] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setPosFilter(pos)}
                    className="rounded-md border py-1 text-[10px] font-bold transition-colors cursor-pointer"
                    style={
                      posFilter === pos
                        ? {
                            backgroundColor: "var(--brand-fill)",
                            borderColor: "var(--brand-fill)",
                            color: "#ffffff",
                          }
                        : {
                            backgroundColor: "var(--tb-input)",
                            borderColor: "var(--tb-border)",
                            color: "var(--text-muted)",
                          }
                    }
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            {/* Swap Instruction Hint */}
            <div
              className="flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px]"
              style={{
                backgroundColor: selectedPitchTokenId ? "var(--brand-soft)" : "var(--tb-card)",
                borderColor: selectedPitchTokenId ? "var(--tb-accent)" : "var(--tb-border)",
                color: selectedPitchTokenId ? "var(--tb-accent)" : "var(--text-muted)",
              }}
            >
              <ArrowLeftRight size={13} className="shrink-0" />
              <span>
                {selectedPitchTokenId
                  ? lang === "th"
                    ? "คลิกตัวสำรองด้านล่างเพื่อสลับลงสนาม"
                    : "Click any bench player below to swap in"
                  : lang === "th"
                  ? "เลือกตัวจริงในสนาม แล้วคลิกตัวสำรองเพื่อสลับตัว"
                  : "Select an On Pitch player, then click a Bench player to swap"}
              </span>
            </div>

            {/* Selected Player / Ball Numeric Position Controls (Keyboard & Non-Drag alternative) */}
            {(() => {
              const activeSceneNow = scenes[activeSceneIndex] ?? scenes[0];
              const movePlayerPos = useTacticalStore.getState().movePlayer;
              const moveBallPos = useTacticalStore.getState().moveBall;
              const selTok = selectedPitchTokenId
                ? (activeSide === "home" ? activeSceneNow?.homePlayers : activeSceneNow?.awayPlayers)?.find(
                    (p) => p.id === selectedPitchTokenId
                  )
                : null;
              if (selTok) {
                return (
                  <div
                    className="space-y-1.5 rounded-lg border p-2.5"
                    style={{ backgroundColor: "var(--tb-card)", borderColor: "var(--tb-border)" }}
                  >
                    <div className="text-[11px] font-semibold text-[var(--tb-text)]">
                      {lang === "th" ? `พิกัด: ${selTok.name}` : `Position: ${selTok.name}`}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>X (0–100)</span>
                        <input
                          type="number"
                          min={2}
                          max={98}
                          step={0.5}
                          aria-label={`${selTok.name} X coordinate`}
                          value={Number(selTok.x.toFixed(1))}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v)) {
                              movePlayerPos(activeSide, selTok.id, Math.max(2, Math.min(98, v)), selTok.y);
                            }
                          }}
                          className="h-8 rounded border px-2 text-xs tabular-nums"
                          style={{ backgroundColor: "var(--tb-input)", borderColor: "var(--tb-border)", color: "var(--tb-text)" }}
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>Y (0–100)</span>
                        <input
                          type="number"
                          min={2}
                          max={98}
                          step={0.5}
                          aria-label={`${selTok.name} Y coordinate`}
                          value={Number(selTok.y.toFixed(1))}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v)) {
                              movePlayerPos(activeSide, selTok.id, selTok.x, Math.max(2, Math.min(98, v)));
                            }
                          }}
                          className="h-8 rounded border px-2 text-xs tabular-nums"
                          style={{ backgroundColor: "var(--tb-input)", borderColor: "var(--tb-border)", color: "var(--tb-text)" }}
                        />
                      </label>
                    </div>
                  </div>
                );
              }
              if (activeSceneNow?.ball) {
                return (
                  <div
                    className="space-y-1.5 rounded-lg border p-2.5"
                    style={{ backgroundColor: "var(--tb-card)", borderColor: "var(--tb-border)" }}
                  >
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {lang === "th" ? "พิกัดลูกบอล (คีย์บอร์ด)" : "Ball Position"}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>X</span>
                        <input
                          type="number"
                          min={2}
                          max={98}
                          step={0.5}
                          aria-label="Ball X coordinate"
                          value={Number(activeSceneNow.ball.x.toFixed(1))}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v)) moveBallPos(Math.max(2, Math.min(98, v)), activeSceneNow.ball.y, true);
                          }}
                          className="h-8 rounded border px-2 text-xs tabular-nums"
                          style={{ backgroundColor: "var(--tb-input)", borderColor: "var(--tb-border)", color: "var(--tb-text)" }}
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>Y</span>
                        <input
                          type="number"
                          min={2}
                          max={98}
                          step={0.5}
                          aria-label="Ball Y coordinate"
                          value={Number(activeSceneNow.ball.y.toFixed(1))}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v)) moveBallPos(activeSceneNow.ball.x, Math.max(2, Math.min(98, v)), true);
                          }}
                          className="h-8 rounded border px-2 text-xs tabular-nums"
                          style={{ backgroundColor: "var(--tb-input)", borderColor: "var(--tb-border)", color: "var(--tb-text)" }}
                        />
                      </label>
                    </div>
                  </div>
                );
              }
              return null;
            })()}

            {/* On Pitch (11) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>{lang === "th" ? "ในสนาม (11)" : "On Pitch (11)"}</span>
                <span className="tabular-nums">{filteredPitchTokens.length}/11</span>
              </div>
              <div className="space-y-1">
                {filteredPitchTokens.map((tok) => {
                  const selected = selectedPitchTokenId === tok.id;
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      onClick={() =>
                        setSelectedPitchTokenId(selected ? null : tok.id)
                      }
                      className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: selected ? "var(--brand-soft)" : "var(--tb-card)",
                        borderColor: selected ? "var(--tb-accent)" : "var(--tb-border)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums"
                          style={{
                            backgroundColor: tok.isGk
                              ? activeTeam.gkColor
                              : activeTeam.kitColor,
                            color: tok.isGk ? "#ffffff" : activeTeam.numberColor,
                            border: "1px solid rgba(148,163,184,0.45)",
                          }}
                        >
                          {tok.number}
                        </span>
                        <span className="truncate font-medium">{tok.name}</span>
                      </div>
                      <span
                        className="ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: "var(--tb-input)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {tok.role}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bench / Squad */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <span>{lang === "th" ? "ตัวสำรอง / ขุมกำลัง" : "Bench / Squad"}</span>
                <span className="tabular-nums">{benchPlayers.length}</span>
              </div>
              {benchPlayers.length === 0 ? (
                <div className="rounded-lg border border-dashed p-3 text-center text-[11px] text-[var(--text-muted)]">
                  {lang === "th" ? "ไม่พบนักเตะสำรอง" : "No bench players matching filter"}
                </div>
              ) : (
                <div className="space-y-1">
                  {benchPlayers.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => handleSwapWithBench(pl.id)}
                      className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition-colors hover:border-[var(--tb-accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold tabular-nums text-[var(--text-muted)]">
                          {pl.number}
                        </span>
                        <span className="truncate">{pl.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                          {pl.position}
                        </span>
                        <ArrowLeftRight size={12} style={{ color: "var(--tb-accent)" }} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ==================== TACTICS TAB ==================== */}
        {tab === "tactics" && (
          <>
            {/* Base Formations */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "th" ? "แผนการเล่นพื้นฐาน" : "Base Formations"}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {formationKeys.map((key) => {
                  const active = activeTeam.formation === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyFormation(activeSide, key)}
                      className="rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--tb-accent)",
                              borderColor: "var(--tb-accent)",
                              color: "#ffffff",
                            }
                          : {
                              backgroundColor: "var(--tb-card)",
                              borderColor: "var(--tb-border)",
                              color: "var(--tb-text)",
                            }
                      }
                    >
                      {key}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Positional Play & Phase Presets */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "th" ? "เฟสการเล่น & Positional Play" : "Positional Play & Phases"}
              </div>
              <div className="space-y-1.5">
                {PHASE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPhasePreset(activeSide, preset.id)}
                    className="flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors hover:border-[var(--tb-accent)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--tb-card)",
                      borderColor: "var(--tb-border)",
                    }}
                  >
                    <span className="font-semibold">
                      {lang === "th" ? preset.labelTh : preset.labelEn}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {preset.tag}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Formation Save */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "th" ? "บันทึกแผนกำหนดเอง" : "Custom Formations"}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customFormName}
                  onChange={(e) => setCustomFormName(e.target.value)}
                  placeholder={lang === "th" ? "ชื่อแผน เช่น 3-2-4-1" : "Name e.g. 3-2-4-1 Flick"}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--tb-input)",
                    borderColor: "var(--tb-border)",
                    color: "var(--tb-text)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!customFormName.trim()) return;
                    saveCustomFormation(activeSide, customFormName.trim());
                    setCustomFormName("");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: "var(--tb-accent)" }}
                >
                  <BookmarkPlus size={13} />
                  <span>{lang === "th" ? "บันทึก" : "Save"}</span>
                </button>
              </div>
              {customFormations.length > 0 && (
                <div className="space-y-1 pt-1">
                  {customFormations.map((cf) => (
                    <div
                      key={cf.id}
                      className="flex items-center justify-between rounded-lg border px-2.5 py-1.5"
                      style={{
                        backgroundColor: "var(--tb-card)",
                        borderColor: "var(--tb-border)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => applyFormation(activeSide, cf.id)}
                        className="flex-1 text-left font-medium hover:text-[var(--tb-accent)] cursor-pointer"
                      >
                        {cf.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomFormation(cf.id)}
                        aria-label="Delete custom formation"
                        className="text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tactical Zone Grids */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "th" ? "ตารางโซนแท็กติก" : "Tactical Zone Grids"}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ZONE_GRID_OPTIONS.map((opt) => {
                  const active = zoneGrid === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setZoneGrid(opt.id)}
                      className="rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--tb-accent)",
                              borderColor: "var(--tb-accent)",
                              color: "#ffffff",
                            }
                          : {
                              backgroundColor: "var(--tb-card)",
                              borderColor: "var(--tb-border)",
                              color: "var(--tb-text)",
                            }
                      }
                    >
                      {lang === "th" ? opt.labelTh : opt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pitch Surfaces */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {lang === "th" ? "พื้นผิวสนาม" : "Pitch Surfaces"}
              </div>
              <div className="space-y-1">
                {PITCH_SURFACES.map((s) => {
                  const active = surface === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSurface(s.id)}
                      className="flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? "var(--brand-soft)" : "var(--tb-card)",
                        borderColor: active ? "var(--tb-accent)" : "var(--tb-border)",
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-4 w-6 rounded border border-white/30"
                          style={{ background: s.swatch }}
                        />
                        <span className="font-medium">
                          {lang === "th" ? s.labelTh : s.labelEn}
                        </span>
                      </div>
                      {active && <Check size={14} style={{ color: "var(--tb-accent)" }} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Token Size & Display Toggles */}
            <div
              className="space-y-2.5 rounded-lg border p-2.5"
              style={{
                backgroundColor: "var(--tb-card)",
                borderColor: "var(--tb-border)",
              }}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>{lang === "th" ? "ขนาดตัวหมาก" : "Token Size"}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {Math.round(tokenSize * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={tokenSize}
                  onChange={(e) => setTokenSize(Number(e.target.value))}
                  className="w-full accent-[var(--tb-accent)]"
                />
              </div>

              <div className="space-y-1.5 pt-1">
                {(
                  [
                    {
                      labelEn: "Show Player Names",
                      labelTh: "แสดงชื่อนักเตะ",
                      value: showNames,
                      setter: setShowNames,
                    },
                    {
                      labelEn: "Show Jersey Numbers",
                      labelTh: "แสดงเบอร์เสื้อ",
                      value: showNumbers,
                      setter: setShowNumbers,
                    },
                    {
                      labelEn: "Show Position Tags",
                      labelTh: "แสดงป้ายตำแหน่ง",
                      value: showPositions,
                      setter: setShowPositions,
                    },
                  ] as const
                ).map((tItem) => (
                  <label
                    key={tItem.labelEn}
                    className="flex items-center justify-between cursor-pointer"
                  >
                    <span>{lang === "th" ? tItem.labelTh : tItem.labelEn}</span>
                    <input
                      type="checkbox"
                      checked={tItem.value}
                      onChange={(e) => tItem.setter(e.target.checked)}
                      className="h-4 w-4 accent-[var(--tb-accent)] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ==================== STYLE TAB ==================== */}
        {tab === "style" && (
          <>
            {/* Color Palette */}
            <div
              className="space-y-2 rounded-lg border p-3"
              style={{
                backgroundColor: "var(--tb-card)",
                borderColor: "var(--tb-border)",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {lang === "th" ? "สีเส้นและสัญลักษณ์" : "Drawing Color"}
                </span>
                <input
                  type="color"
                  value={strokeColor}
                  onChange={(e) => setStrokeColor(e.target.value)}
                  className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                />
              </div>
              <div className="flex items-center gap-2">
                {TACTICAL_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setStrokeColor(c.hex)}
                    className="h-7 flex-1 rounded-md border transition-transform cursor-pointer"
                    style={{
                      backgroundColor: c.hex,
                      borderColor:
                        strokeColor.toLowerCase() === c.hex.toLowerCase()
                          ? "var(--tb-accent)"
                          : "rgba(148,163,184,0.45)",
                      transform:
                        strokeColor.toLowerCase() === c.hex.toLowerCase()
                          ? "scale(1.06)"
                          : "scale(1)",
                    }}
                    title={lang === "th" ? c.labelTh : c.labelEn}
                  />
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div
              className="space-y-3 rounded-lg border p-3"
              style={{
                backgroundColor: "var(--tb-card)",
                borderColor: "var(--tb-border)",
              }}
            >
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{lang === "th" ? "ความหนาเส้น" : "Stroke Width"}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">{strokeWidth}px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-full accent-[var(--tb-accent)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{lang === "th" ? "ความทึบแสงเส้น" : "Stroke Opacity"}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {Math.round(strokeOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={strokeOpacity}
                  onChange={(e) => setStrokeOpacity(Number(e.target.value))}
                  className="w-full accent-[var(--tb-accent)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{lang === "th" ? "ความทึบสีพื้นรูปทรง" : "Shape Fill Opacity"}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {Math.round(fillOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={fillOpacity}
                  onChange={(e) => setFillOpacity(Number(e.target.value))}
                  className="w-full accent-[var(--tb-accent)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold">
                  <span>{lang === "th" ? "ขนาดตัวอักษร" : "Text Size"}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">{textSize}px</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={32}
                  step={1}
                  value={textSize}
                  onChange={(e) => setTextSize(Number(e.target.value))}
                  className="w-full accent-[var(--tb-accent)]"
                />
              </div>
            </div>

            {/* Pro Keyboard Shortcuts Cheat-Sheet */}
            <div
              className="space-y-2 rounded-lg border p-3"
              style={{
                backgroundColor: "var(--tb-card)",
                borderColor: "var(--tb-border)",
              }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Keyboard size={13} />
                <span>{lang === "th" ? "คีย์ลัดระดับโปร" : "Pro Keyboard Shortcuts"}</span>
              </div>
              <div className="grid grid-cols-1 gap-1 text-[11px]">
                {TACTICAL_TOOLS.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex items-center justify-between py-0.5"
                  >
                    <span className="text-[var(--text-muted)]">
                      {lang === "th" ? tool.labelTh : tool.labelEn}
                    </span>
                    <kbd
                      className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                      }}
                    >
                      {tool.shortcut}
                    </kbd>
                  </div>
                ))}
                <div className="my-1 h-px" style={{ backgroundColor: "var(--tb-border)" }} />
                {[
                  { en: "Undo", th: "เลิกทำ", key: "Ctrl+Z" },
                  { en: "Redo", th: "ทำซ้ำ", key: "Ctrl+Y" },
                  { en: "Delete Selected", th: "ลบที่เลือก", key: "Del" },
                  { en: "Play / Pause", th: "เล่น / หยุด", key: "Space" },
                ].map((sc) => (
                  <div key={sc.key} className="flex items-center justify-between py-0.5">
                    <span className="text-[var(--text-muted)]">
                      {lang === "th" ? sc.th : sc.en}
                    </span>
                    <kbd
                      className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold"
                      style={{
                        backgroundColor: "var(--tb-input)",
                        borderColor: "var(--tb-border)",
                      }}
                    >
                      {sc.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
