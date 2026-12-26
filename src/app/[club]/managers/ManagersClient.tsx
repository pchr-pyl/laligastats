"use client";

import React, { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useClubDossier } from "@/components/ClubShell";
import { ManagerPortrait } from "@/components/ManagerPortrait";
import { Tabs } from "@/components/dx/bits";
import { LineChart } from "@/components/dx/charts";
import { DataTable, Duel, Figure, Figures, Missing, Select, type Col } from "@/components/dx/kit";
import { useSeen } from "@/lib/dx/client";
import {
  formatDateShort,
  formatDecimal,
  formatInt,
  formatPercent,
  formatSignedInt,
} from "@/lib/format";
import type { ClubSeasonRow, ManagerEra } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import {
  computeRolling10Series,
  filterMatchesByComp,
  getSeasonRowsForComp,
  tr,
} from "@/app/[club]/_lib/clubHelpers";

type ManagerTab = "eras" | "leaderboard" | "h2h" | "classic";

function eraKey(m: ManagerEra): string {
  return m.id || `${m.name}-${m.from}`;
}

export function ManagersClient() {
  const { slug, dossier, compGroup } = useClubDossier();
  const lang = useAppStore((s) => s.lang);
  const reignsRef = useSeen<HTMLDivElement>();

  const managers = useMemo(() => {
    const list = dossier?.managers || [];
    return [...list].sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return b.from.localeCompare(a.from);
    });
  }, [dossier?.managers]);

  const chronologicalEras = useMemo(
    () => [...managers].sort((a, b) => a.from.localeCompare(b.from)),
    [managers]
  );

  const [tab, setTab] = useState<ManagerTab>("eras");
  const [selectedEraKey, setSelectedEraKey] = useState<string>("");
  const [h2hA, setH2hA] = useState<string>("");
  const [h2hB, setH2hB] = useState<string>("");

  useEffect(() => {
    if (managers.length === 0) return;
    const firstKey = eraKey(managers[0]);
    const secondKey = managers.length > 1 ? eraKey(managers[1]) : firstKey;
    setSelectedEraKey(firstKey);
    setH2hA(firstKey);
    setH2hB(secondKey);
  }, [slug, managers]);

  const kpis = useMemo(() => {
    const current = managers.find((m) => m.isCurrent) ?? managers[0] ?? null;
    const highestPpg = [...managers].sort((a, b) => b.ppg - a.ppg)[0] ?? null;
    const bestWin = [...managers].sort((a, b) => b.winPct - a.winPct)[0] ?? null;
    const longest = [...managers].sort((a, b) => b.mp - a.mp)[0] ?? null;
    return { current, highestPpg, bestWin, longest };
  }, [managers]);

  const rollingSeries = useMemo(() => {
    if (!dossier) return [];
    return computeRolling10Series(
      managers,
      filterMatchesByComp(dossier.matches || [], compGroup)
    );
  }, [compGroup, dossier, managers]);

  const selectedManager = useMemo(
    () => managers.find((m) => eraKey(m) === selectedEraKey) ?? managers[0] ?? null,
    [managers, selectedEraKey]
  );

  const seasonRows = useMemo(
    () => (dossier ? getSeasonRowsForComp(dossier, compGroup) : []),
    [compGroup, dossier]
  );

  const selectedManagerSeasons = useMemo(() => {
    if (!selectedManager) return [];
    const targetSeasons = new Set(selectedManager.seasons || []);
    return seasonRows.filter(
      (r) =>
        targetSeasons.has(r.season) ||
        (r.manager && r.manager.toLowerCase().includes(selectedManager.name.toLowerCase()))
    );
  }, [seasonRows, selectedManager]);

  const avgPpg = useMemo(() => {
    const totalMp = managers.reduce((a, m) => a + m.mp, 0);
    const totalPts = managers.reduce((a, m) => a + m.pts, 0);
    return totalMp > 0 ? totalPts / totalMp : 0;
  }, [managers]);

  const mgrA = managers.find((m) => eraKey(m) === h2hA) ?? managers[0] ?? null;
  const mgrB = managers.find((m) => eraKey(m) === h2hB) ?? managers[1] ?? managers[0] ?? null;
  const clubHex = dossier?.club?.color || "#cc2a1e";

  const leaderCols = useMemo<Col<ManagerEra>[]>(
    () => [
      { k: "mp", h: "MP", best: true, v: (m) => m.mp, f: (m) => formatInt(m.mp) },
      { k: "w", h: "W", v: (m) => m.w, f: (m) => formatInt(m.w) },
      { k: "d", h: "D", v: (m) => m.d, f: (m) => formatInt(m.d) },
      { k: "l", h: "L", low: true, v: (m) => m.l, f: (m) => formatInt(m.l) },
      { k: "win", h: "Win%", best: true, v: (m) => m.winPct, f: (m) => formatPercent(m.winPct) },
      { k: "gf", h: "GF", v: (m) => m.gf, f: (m) => formatInt(m.gf) },
      { k: "ga", h: "GA", low: true, v: (m) => m.ga, f: (m) => formatInt(m.ga) },
      { k: "gd", h: "GD", best: true, v: (m) => m.gd, f: (m) => formatSignedInt(m.gd) },
      { k: "pts", h: "Pts", best: true, v: (m) => m.pts, f: (m) => formatInt(m.pts) },
      { k: "ppg", h: "PPG", best: true, dec: 2, v: (m) => m.ppg },
      {
        k: "tenure",
        h: tr(lang, "Tenure", "ช่วงเวลา"),
        left: true,
        v: (m) => m.from,
        f: (m) =>
          `${formatDateShort(m.from, lang)} – ${m.to ? formatDateShort(m.to, lang) : tr(lang, "Present", "ปัจจุบัน")}`,
      },
    ],
    [lang]
  );

  const spellSeasonCols = useMemo<Col<ClubSeasonRow>[]>(
    () => [
      { k: "rk", h: tr(lang, "Rk", "อันดับ"), low: true, v: (r) => r.rank, f: (r) => (r.rank != null ? formatInt(r.rank) : "—") },
      { k: "mp", h: "MP", v: (r) => r.mp, f: (r) => formatInt(r.mp) },
      { k: "w", h: "W", v: (r) => r.w, f: (r) => formatInt(r.w) },
      { k: "d", h: "D", v: (r) => r.d, f: (r) => formatInt(r.d) },
      { k: "l", h: "L", low: true, v: (r) => r.l, f: (r) => formatInt(r.l) },
      { k: "gd", h: "GD", v: (r) => r.gd, f: (r) => formatSignedInt(r.gd) },
      { k: "pts", h: "Pts", v: (r) => r.pts, f: (r) => formatInt(r.pts) },
      { k: "ppg", h: "PPG", dec: 2, v: (r) => r.ppg },
    ],
    [lang]
  );

  if (!dossier || managers.length === 0) {
    return (
      <Missing>
        {tr(lang, "No manager records available for this club.", "ไม่มีข้อมูลผู้จัดการทีมสำหรับสโมสรนี้")}
      </Missing>
    );
  }

  return (
    <>
      <section>
        <div className="dx-sechead">
          <h2>{tr(lang, "Managerial History", "ทำเนียบผู้จัดการทีม")}</h2>
          <Tabs
            label={tr(lang, "Manager views", "มุมมองกุนซือ")}
            value={tab}
            onChange={setTab}
            options={[
              { v: "eras", label: tr(lang, "Eras", "ยุคกุนซือ") },
              { v: "leaderboard", label: tr(lang, "Leaderboard", "ตารางอันดับ") },
              { v: "h2h", label: tr(lang, "Head-to-head", "เทียบตัวต่อตัว") },
              { v: "classic", label: tr(lang, "Classic", "ทำเนียบกุนซือ") },
            ]}
          />
        </div>

        <Figures
          items={[
            {
              l: tr(lang, "Current Manager", "ผู้จัดการทีมปัจจุบัน"),
              v: formatDecimal(kpis.current?.ppg),
              sub: kpis.current
                ? `${kpis.current.name} · ${formatInt(kpis.current.mp)} MP`
                : "—",
            },
            {
              l: tr(lang, "Highest PPG", "แต้มเฉลี่ยสูงสุด"),
              v: formatDecimal(kpis.highestPpg?.ppg),
              sub: kpis.highestPpg
                ? `${kpis.highestPpg.name} (${formatInt(kpis.highestPpg.mp)} MP)`
                : "—",
            },
            {
              l: tr(lang, "Best Win %", "อัตราชนะสูงสุด"),
              v: formatPercent(kpis.bestWin?.winPct),
              sub: kpis.bestWin?.name || "—",
            },
            {
              l: tr(lang, "Longest Tenure", "คุมทีมยาวนานที่สุด"),
              v: formatInt(kpis.longest?.mp),
              sub: kpis.longest?.name || "—",
            },
          ]}
        />
      </section>

      {tab === "eras" && (
        <>
          <section>
            <h3>{tr(lang, "Manager Reigns (width = matches, height = PPG)", "ยุคผู้จัดการทีม (กว้าง = นัด, สูง = PPG)")}</h3>
            <p className="dx-lede">
              {tr(lang, "Select any bar to inspect that manager's spell in detail.", "กดที่แท่งของกุนซือเพื่อดูรายละเอียดผลงานในยุคนั้น")}
            </p>
            <div className="dx-reigns" ref={reignsRef}>
              <div className="dx-reigns-avg" style={{ bottom: `${Math.min(100, (avgPpg / 3) * 100)}%` }}>
                <b>{tr(lang, "Avg", "เฉลี่ย")} {formatDecimal(avgPpg)}</b>
              </div>
              {chronologicalEras.map((m, i) => {
                const k = eraKey(m);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={k === selectedEraKey}
                    aria-label={`${m.name}: ${formatDecimal(m.ppg)} PPG in ${formatInt(m.mp)} matches`}
                    title={`${m.name} · ${formatDecimal(m.ppg)} PPG (${formatInt(m.mp)} MP)`}
                    style={{ flexGrow: Math.max(2, m.mp) }}
                    onClick={() => setSelectedEraKey(k)}
                  >
                    <i style={{ "--v": Math.min(1, m.ppg / 3), "--k": i } as CSSProperties} />
                  </button>
                );
              })}
            </div>

            {selectedManager && (
              <div className="dx-spell">
                <div className="dx-sechead manager-portrait-row">
                  <ManagerPortrait name={selectedManager.name} lang={lang} />
                  <div>
                    <p className="dx-bigname">{selectedManager.name}</p>
                    <p className="dx-lede">
                      {formatDateShort(selectedManager.from, lang)} –{" "}
                      {selectedManager.to
                        ? formatDateShort(selectedManager.to, lang)
                        : tr(lang, "Present", "ปัจจุบัน")}
                      {selectedManager.isCurrent && ` · ${tr(lang, "Current", "ปัจจุบัน")}`}
                    </p>
                  </div>
                </div>
                <Figures
                  items={[
                    { l: "MP", v: formatInt(selectedManager.mp) },
                    { l: "W–D–L", v: `${formatInt(selectedManager.w)}–${formatInt(selectedManager.d)}–${formatInt(selectedManager.l)}` },
                    { l: "PPG", v: formatDecimal(selectedManager.ppg) },
                    { l: "Win %", v: formatPercent(selectedManager.winPct) },
                    { l: "GF:GA", v: `${formatInt(selectedManager.gf)}:${formatInt(selectedManager.ga)}`, sub: `GD ${formatSignedInt(selectedManager.gd)}` },
                    { l: tr(lang, "Points", "คะแนน"), v: formatInt(selectedManager.pts) },
                  ]}
                />

                {selectedManagerSeasons.length > 0 && (
                  <div className="dx-gap-s">
                    <h4>{tr(lang, "Seasons under this manager", "ฤดูกาลภายใต้การคุมทีม")}</h4>
                    <DataTable
                      rows={selectedManagerSeasons}
                      cols={spellSeasonCols}
                      id={(r) => `${r.season}-${r.compGroup}`}
                      head={tr(lang, "Season", "ฤดูกาล")}
                      newest
                      name={(r) => r.season}
                    />
                  </div>
                )}
              </div>
            )}
          </section>

          {rollingSeries.length > 0 && (
            <Figure
              title={tr(lang, "Points per Match — Rolling 10", "แต้มเฉลี่ยต่อนัด — ย้อนหลัง 10 นัด")}
              lede={tr(lang, "Rolling 10-match PPG trajectory across managerial tenures", "กราฟแต้มเฉลี่ยสะสม 10 นัดล่าสุดตลอดยุคการคุมทีม")}
              file={`${slug}-managers-rolling10`}
            >
              <LineChart
                name="Rolling 10 PPG"
                x={rollingSeries.map((r) => r.date.slice(2, 7))}
                xFull={(i) => `${rollingSeries[i]?.date} · ${rollingSeries[i]?.manager}`}
                min={0}
                max={3}
                guides={[{ v: avgPpg, label: `Avg ${formatDecimal(avgPpg)}` }]}
                series={[
                  {
                    k: "ppg",
                    name: tr(lang, "Rolling 10 PPG", "PPG เฉลี่ย 10 นัด"),
                    color: clubHex,
                    v: rollingSeries.map((r) => r.ppg),
                  },
                ]}
                show={(v) => formatDecimal(v)}
              />
            </Figure>
          )}
        </>
      )}

      {tab === "leaderboard" && (
        <section>
          <h3>{tr(lang, "Manager Leaderboard", "ตารางอันดับผู้จัดการทีม")}</h3>
          <DataTable
            rows={managers}
            cols={leaderCols}
            id={(m) => eraKey(m)}
            head={tr(lang, "Manager", "ผู้จัดการทีม")}
            initial={{ k: "ppg", dir: 1 }}
            name={(m) => (
              <span>
                <b>{m.name}</b>
                {m.isCurrent && (
                  <>
                    {" "}
                    <span className="dx-badge dx-badge-acc">{tr(lang, "Current", "ปัจจุบัน")}</span>
                  </>
                )}
              </span>
            )}
          />
        </section>
      )}

      {tab === "h2h" && mgrA && mgrB && (
        <section>
          <div className="dx-ctrls">
            <Select
              label={tr(lang, "Manager A", "กุนซือ A")}
              value={eraKey(mgrA)}
              onChange={setH2hA}
              options={managers.map((m) => ({ v: eraKey(m), label: `${m.name} (${formatInt(m.mp)} MP)` }))}
            />
            <Select
              label={tr(lang, "Manager B", "กุนซือ B")}
              value={eraKey(mgrB)}
              onChange={setH2hB}
              options={managers.map((m) => ({ v: eraKey(m), label: `${m.name} (${formatInt(m.mp)} MP)` }))}
            />
          </div>
          <div className="manager-portrait-comparison">
            <div><ManagerPortrait name={mgrA.name} lang={lang} /><b>{mgrA.name}</b></div>
            <div><ManagerPortrait name={mgrB.name} lang={lang} /><b>{mgrB.name}</b></div>
          </div>
          <Duel
            a={mgrA.name}
            b={mgrB.name}
            colors={[clubHex, "var(--cl-zone)"]}
            rows={[
              { k: "mp", l: tr(lang, "Matches", "จำนวนนัด"), a: mgrA.mp, b: mgrB.mp, show: (v) => formatInt(v) },
              { k: "ppg", l: tr(lang, "Points / Match", "แต้ม/นัด"), a: mgrA.ppg, b: mgrB.ppg, show: (v) => formatDecimal(v) },
              { k: "win", l: tr(lang, "Win %", "ชนะ %"), a: mgrA.winPct, b: mgrB.winPct, show: (v) => formatPercent(v) },
              { k: "gf", l: tr(lang, "Goals For / Match", "ยิงได้/นัด"), a: mgrA.mp > 0 ? mgrA.gf / mgrA.mp : null, b: mgrB.mp > 0 ? mgrB.gf / mgrB.mp : null, show: (v) => formatDecimal(v) },
              { k: "ga", l: tr(lang, "Goals Against / Match", "เสียประตู/นัด"), a: mgrA.mp > 0 ? mgrA.ga / mgrA.mp : null, b: mgrB.mp > 0 ? mgrB.ga / mgrB.mp : null, low: true, show: (v) => formatDecimal(v) },
              { k: "gd", l: tr(lang, "Goal Difference", "ผลต่างประตู"), a: mgrA.gd ?? null, b: mgrB.gd ?? null, show: (v) => formatSignedInt(v) },
              { k: "pts", l: tr(lang, "Total Points", "คะแนนรวม"), a: mgrA.pts, b: mgrB.pts, show: (v) => formatInt(v) },
            ]}
          />
        </section>
      )}

      {tab === "classic" && (
        <section>
          <h3>{tr(lang, "Chronological Directory", "ทำเนียบผู้จัดการทีมตามลำดับเวลา")}</h3>
          <ul className="dx-list">
            {managers.map((m) => (
              <li key={eraKey(m)} className="dx-list-a">
                <span className="dx-list-main">
                  <span>
                    <b>{m.name}</b>
                    {m.isCurrent && (
                      <>
                        {" "}
                        <span className="dx-badge dx-badge-acc">{tr(lang, "Current", "ปัจจุบัน")}</span>
                      </>
                    )}
                  </span>
                  <small>
                    {formatDateShort(m.from, lang)} –{" "}
                    {m.to ? formatDateShort(m.to, lang) : tr(lang, "Present", "ปัจจุบัน")} ·{" "}
                    {formatInt(m.w)}W–{formatInt(m.d)}D–{formatInt(m.l)}L ({formatPercent(m.winPct)})
                  </small>
                </span>
                <span className="dx-list-score">
                  {formatDecimal(m.ppg)}
                  <small>{formatInt(m.mp)} MP</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
