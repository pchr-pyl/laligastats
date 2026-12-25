"use client";

import React, { useState } from "react";
import { useT } from "@/lib/dx/client";
import { Tabs } from "../bits";
import { DataTable, type Col } from "../kit";
import type { Ctx } from "./parts";
import type { MatchPlayer, Side } from "./model";

const COLS: [string, keyof MatchPlayer | "tkl"][] = [
  ["#", "number"], ["Pos", "position"], ["Min", "minutes"], ["Gls", "goals"], ["Ast", "assists"], ["PK", "pk"], ["PKatt", "pkAtt"],
  ["Sh", "shots"], ["SoT", "sot"], ["CrdY", "yellowCards"], ["CrdR", "redCards"], ["Fls", "fouls"], ["Fld", "fouled"], ["Off", "offsides"],
  ["Crs", "crosses"], ["TklW", "tkl"], ["Int", "interceptions"], ["OG", "ownGoals"], ["PKwon", "pkWon"], ["PKcon", "pkCon"],
];

export function Players({ m, names }: Ctx) {
  const { t } = useT();
  const [side, setSide] = useState<Side>("home");
  const all = m.players ?? [];
  const rows = all.filter((p) => p.team === side);
  const cols: Col<MatchPlayer>[] = COLS.map(([h, key]) => ({
    k: h,
    h,
    v: (p) => (key === "tkl" ? (p.tacklesWon ?? p.tackles) : p[key]),
  }));
  return (
    <section>
      <div className="dx-sechead">
        <h2>{t("Player statistics", "สถิตินักเตะ")}</h2>
        {all.length > 0 && (
          <Tabs label={t("Team", "ทีม")} value={side} onChange={setSide} options={(["home", "away"] as const).map((s) => ({ v: s, label: `${names[s]} (${all.filter((p) => p.team === s).length})` }))} />
        )}
      </div>
      {!all.length ? (
        <p className="dx-none">{t("Detailed match data not available yet", "ยังไม่มีข้อมูลรายละเอียดแมตช์นี้")}</p>
      ) : (
        <DataTable
          key={side}
          rows={rows}
          cols={cols}
          id={(p) => `${p.name}-${p.number ?? ""}`}
          head={t("Player", "ผู้เล่น")}
          name={(p) => p.name}
          empty={t("Individual player match stats are not yet available.", "ยังไม่มีสถิตินักเตะรายบุคคลสำหรับแมตช์นี้")}
        />
      )}
    </section>
  );
}
