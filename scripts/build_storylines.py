# -*- coding: utf-8 -*-
"""Generate Thai Facebook-ready storyline captions from built La Liga insights.

IMPORTANT: Dynamically reads `coverageFrom` from manifest / config — NEVER hardcodes a start year!
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import (
    LATEST_SEASON,
    PUBLIC_DATA_DIR,
    get_coverage_from,
    round2,
    write_json,
)


def _fmt2(val: Any) -> str:
    if val is None:
        return "—"
    return f"{float(val):.2f}"


def build_storylines(
    *,
    standings: list[dict[str, Any]],
    latest_mw: int,
    start_vs_history: list[dict[str, Any]],
    form_streaks: list[dict[str, Any]],
    home_away: list[dict[str, Any]],
    projections: list[dict[str, Any]],
    coverage_from: str | None = None,
    season: str = LATEST_SEASON,
) -> list[dict[str, Any]]:
    cov = coverage_from or get_coverage_from()
    storylines: list[dict[str, Any]] = []

    if len(standings) >= 2:
        leader = standings[0]
        second = standings[1]
        gap = leader["pts"] - second["pts"]
        storylines.append(
            {
                "id": "title-race-pulse",
                "category": "Title Race",
                "titleEn": f"{leader['club']} lead La Liga by {gap} pts after MW{latest_mw}",
                "titleTh": f"{leader['nameTh']} นำจ่าฝูงลาลีกาห่าง {gap} แต้ม หลังผ่านนัดที่ {latest_mw}",
                "summaryEn": (
                    f"{leader['club']} sit top on {leader['pts']} pts ({_fmt2(leader['ppg'])} PPG, "
                    f"GD +{leader['gd']}), holding a {gap}-point cushion over {second['club']} ({second['pts']} pts)."
                ),
                "summaryTh": (
                    f"{leader['nameTh']} เก็บไปแล้ว {leader['pts']} คะแนน ({_fmt2(leader['ppg'])} แต้มต่อเกม, "
                    f"ผลต่าง +{leader['gd']}) นำหน้า {second['nameTh']} อยู่ {gap} คะแนน"
                ),
                "captionTh": (
                    f"🏆 เช็กจ่าฝูงลาลีกา {season} หลังจบ MW{latest_mw}\n\n"
                    f"1. {leader['nameTh']} — {leader['pts']} แต้ม ({leader['w']} ชนะ {leader['d']} เสมอ {leader['l']} แพ้ | ยิง {leader['gf']} เสีย {leader['ga']} | PPG {_fmt2(leader['ppg'])})\n"
                    f"2. {second['nameTh']} — {second['pts']} แต้ม (ตามหลัง {gap} คะแนน | PPG {_fmt2(second['ppg'])})\n\n"
                    f"📊 ดูตารางย้อนหลังรายนัดและสถิติสะสมตั้งแต่ฤดูกาล {cov} ได้ที่ La Liga Stats\n"
                    f"#LaLiga #ลาลีกา #{leader['shortName']} #{second['shortName']}"
                ),
                "clubSlugs": [leader["slug"], second["slug"]],
                "metricLabel": "Title Gap",
                "metricValue": f"+{gap} pts",
            }
        )

    if standings:
        top_attack = max(standings, key=lambda r: r["gf"] / max(r["mp"], 1))
        gf_per_g = round2(top_attack["gf"] / max(top_attack["mp"], 1))
        storylines.append(
            {
                "id": "attacking-juggernaut",
                "category": "Attack",
                "titleEn": f"{top_attack['club']} averaging {_fmt2(gf_per_g)} goals per match",
                "titleTh": f"{top_attack['nameTh']} ยิงเฉลี่ย {_fmt2(gf_per_g)} ประตูต่อเกม โหดสุดในลีก",
                "summaryEn": (
                    f"{top_attack['club']} have scored {top_attack['gf']} goals in {top_attack['mp']} matches "
                    f"({_fmt2(gf_per_g)} GF/game), setting the attacking benchmark in La Liga {season}."
                ),
                "summaryTh": (
                    f"{top_attack['nameTh']} ซัดไปแล้ว {top_attack['gf']} ประตูจาก {top_attack['mp']} นัด "
                    f"เฉลี่ย {_fmt2(gf_per_g)} ประตูต่อเกม สูงที่สุดในลาลีกา {season}"
                ),
                "captionTh": (
                    f"🔥 เกมรุกร้อนแรงที่สุดในลาลีกา {season}\n\n"
                    f"{top_attack['nameTh']} ยิงไปแล้ว {top_attack['gf']} ประตูจาก {top_attack['mp']} นัด "
                    f"(เฉลี่ย {_fmt2(gf_per_g)} ประตู/เกม)\n"
                    f"เทียบกับค่าเฉลี่ยตั้งแต่ฤดูกาล {cov} นี่คือหนึ่งในเกมรุกที่ดุดันที่สุดของสเปน!\n\n"
                    f"#LaLiga #ลาลีกา #เกมรุกโหด"
                ),
                "clubSlugs": [top_attack["slug"]],
                "metricLabel": "GF / Game",
                "metricValue": _fmt2(gf_per_g),
            }
        )

        best_def = min(standings, key=lambda r: r["ga"] / max(r["mp"], 1))
        ga_per_g = round2(best_def["ga"] / max(best_def["mp"], 1))
        storylines.append(
            {
                "id": "defensive-wall",
                "category": "Defense",
                "titleEn": f"{best_def['club']} boast La Liga's stingiest defense ({_fmt2(ga_per_g)} GA/G)",
                "titleTh": f"{best_def['nameTh']} เกมรับเหนียวสุดในลีก เสียแค่ {_fmt2(ga_per_g)} ประตูต่อเกม",
                "summaryEn": (
                    f"{best_def['club']} have conceded just {best_def['ga']} goals across {best_def['mp']} games "
                    f"with {best_def.get('cleanSheets', 0)} clean sheets."
                ),
                "summaryTh": (
                    f"{best_def['nameTh']} เสียเพียง {best_def['ga']} ประตูจาก {best_def['mp']} นัด "
                    f"เก็บได้ {best_def.get('cleanSheets', 0)} คลีนชีต"
                ),
                "captionTh": (
                    f"🧱 กำแพงเหล็กแห่งลาลีกา {season}\n\n"
                    f"{best_def['nameTh']} เสียแค่ {best_def['ga']} ประตูจาก {best_def['mp']} นัด "
                    f"(เฉลี่ย {_fmt2(ga_per_g)} ประตู/เกม | {best_def.get('cleanSheets', 0)} คลีนชีต)\n"
                    f"อัปเดตสถิติเกมรับย้อนหลังตั้งแต่ {cov} ครบทุกสโมสร\n\n"
                    f"#LaLiga #ลาลีกา #คลีนชีต"
                ),
                "clubSlugs": [best_def["slug"]],
                "metricLabel": "GA / Game",
                "metricValue": _fmt2(ga_per_g),
            }
        )

    valid_svh = [r for r in start_vs_history if r.get("delta") is not None]
    if valid_svh:
        surger = max(valid_svh, key=lambda r: r["delta"])
        storylines.append(
            {
                "id": "historical-overachiever",
                "category": "History",
                "titleEn": f"{surger['name']} are +{surger['delta']:.2f} pts ahead of their {cov} baseline",
                "titleTh": f"{surger['nameTh']} ออกสตาร์ทดีเกินค่าเฉลี่ยตั้งแต่ {cov} ถึง +{surger['delta']:.2f} แต้ม",
                "summaryEn": (
                    f"Comparing MW{latest_mw} pace against seasons since {cov}, {surger['name']} have "
                    f"{surger['currentPts']} pts vs a historical average of {_fmt2(surger['historicalAvgPts'])} pts."
                ),
                "summaryTh": (
                    f"เทียบผลงานหลังผ่าน MW{latest_mw} กับค่าเฉลี่ยตั้งแต่ฤดูกาล {cov}: {surger['nameTh']} "
                    f"เก็บได้ {surger['currentPts']} แต้ม เทียบกับค่าเฉลี่ยเดิม {_fmt2(surger['historicalAvgPts'])} แต้ม"
                ),
                "captionTh": (
                    f"📈 ออกสตาร์ททะลุมาตรฐานประวัติศาสตร์ (เทียบฐานข้อมูลตั้งแต่ {cov})\n\n"
                    f"{surger['nameTh']} เก็บไปแล้ว {surger['currentPts']} คะแนน "
                    f"เหนือกว่าค่าเฉลี่ยเดิมของสโมสร ({_fmt2(surger['historicalAvgPts'])} คะแนน) ถึง +{_fmt2(surger['delta'])} แต้ม!\n\n"
                    f"#LaLiga #ลาลีกา #สถิติฟุตบอล"
                ),
                "clubSlugs": [surger["slug"]],
                "metricLabel": f"vs {cov} Avg",
                "metricValue": f"+{_fmt2(surger['delta'])}",
            }
        )

    if form_streaks:
        hottest = max(form_streaks, key=lambda r: (r["last5Pts"], r["unbeatenRun"]))
        storylines.append(
            {
                "id": "hottest-form",
                "category": "Form",
                "titleEn": f"{hottest['name']} top the 5-match form table ({hottest['last5Pts']}/15 pts)",
                "titleTh": f"{hottest['nameTh']} ฟอร์มแรงสุดใน 5 นัดหลัง เก็บ {hottest['last5Pts']} จาก 15 แต้ม",
                "summaryEn": (
                    f"{hottest['name']} lead the La Liga form table on {hottest['last5Pts']} pts from their last 5 "
                    f"({_fmt2(hottest['last5Ppg'])} PPG, streak: {hottest['currentStreak']})."
                ),
                "summaryTh": (
                    f"{hottest['nameTh']} ฟอร์ม 5 นัดหลังสุดร้อนแรงที่สุด เก็บ {hottest['last5Pts']} แต้ม "
                    f"({_fmt2(hottest['last5Ppg'])} PPG | สถิติปัจจุบัน {hottest['currentStreak']})"
                ),
                "captionTh": (
                    f"⚡ ทีมฟอร์มแรงที่สุดในลาลีกา 5 นัดล่าสุด\n\n"
                    f"{hottest['nameTh']} เก็บ {hottest['last5Pts']}/15 คะแนน (PPG {_fmt2(hottest['last5Ppg'])}) "
                    f"ฟอร์ม 5 นัด: {'-'.join(hottest['form'])}\n"
                    f"เช็กแนวโน้มฟอร์มสะสมตั้งแต่ {cov} ได้ในหน้า Insights!\n\n"
                    f"#LaLiga #ลาลีกา #ฟอร์มร้อนแรง"
                ),
                "clubSlugs": [hottest["slug"]],
                "metricLabel": "Last 5 Pts",
                "metricValue": f"{hottest['last5Pts']}/15",
            }
        )

    if home_away:
        fortress = max(home_away, key=lambda r: r["homePpg"])
        storylines.append(
            {
                "id": "home-fortress",
                "category": "Home / Away",
                "titleEn": f"{fortress['name']} own the toughest home ground ({_fmt2(fortress['homePpg'])} PPG)",
                "titleTh": f"รังเหย้าของ {fortress['nameTh']} แข็งแกร่งสุดในลาลีกา ({_fmt2(fortress['homePpg'])} PPG)",
                "summaryEn": (
                    f"{fortress['name']} are collecting {_fmt2(fortress['homePpg'])} PPG at home "
                    f"({fortress['homePts']} pts) vs {_fmt2(fortress['awayPpg'])} PPG away."
                ),
                "summaryTh": (
                    f"{fortress['nameTh']} เก็บค่าเฉลี่ยในบ้านสูงถึง {_fmt2(fortress['homePpg'])} แต้มต่อเกม "
                    f"({fortress['homePts']} แต้ม) เทียบกับเกมเยือน {_fmt2(fortress['awayPpg'])} PPG"
                ),
                "captionTh": (
                    f"🏟️ รังเหย้านรกแห่งลาลีกา {season}\n\n"
                    f"{fortress['nameTh']} เก็บในบ้านได้เฉลี่ย {_fmt2(fortress['homePpg'])} แต้ม/เกม "
                    f"(รวม {fortress['homePts']} คะแนนในบ้าน)\n"
                    f"สถิติเหย้า-เยือนครบทุกฤดูกาลตั้งแต่ {cov}\n\n"
                    f"#LaLiga #ลาลีกา #เกมเหย้า"
                ),
                "clubSlugs": [fortress["slug"]],
                "metricLabel": "Home PPG",
                "metricValue": _fmt2(fortress["homePpg"]),
            }
        )

    if projections:
        fav = max(projections, key=lambda r: r["titlePct"])
        storylines.append(
            {
                "id": "title-projection",
                "category": "Projection",
                "titleEn": f"Model projects {fav['name']} at {_fmt2(fav['projectedPts'])} pts ({_fmt2(fav['titlePct'])}% title odds)",
                "titleTh": f"โมเดลคาดการณ์ {fav['nameTh']} จบที่ {_fmt2(fav['projectedPts'])} แต้ม โอกาสแชมป์ {_fmt2(fav['titlePct'])}%",
                "summaryEn": (
                    f"Based on current PPG and goal difference through MW{latest_mw}, {fav['name']} project to "
                    f"{_fmt2(fav['projectedPts'])} pts with a {_fmt2(fav['titlePct'])}% chance of lifting the La Liga trophy."
                ),
                "summaryTh": (
                    f"จากฟอร์มปัจจุบันหลังผ่าน MW{latest_mw} โมเดลประเมิน {fav['nameTh']} มีโอกาสจบฤดูกาลที่ "
                    f"{_fmt2(fav['projectedPts'])} แต้ม และโอกาสคว้าแชมป์ {_fmt2(fav['titlePct'])}%"
                ),
                "captionTh": (
                    f"🔮 คาดการณ์แชมป์ลาลีกา {season} (อัปเดต MW{latest_mw})\n\n"
                    f"เต็ง 1: {fav['nameTh']} — คาดการณ์จบ {_fmt2(fav['projectedPts'])} แต้ม | โอกาสแชมป์ {_fmt2(fav['titlePct'])}% | โอกาสติดท็อป 4 {_fmt2(fav['uclPct'])}%\n"
                    f"อ้างอิงฐานข้อมูลลาลีกาตั้งแต่ {cov}\n\n"
                    f"#LaLiga #ลาลีกา #คาดการณ์แชมป์"
                ),
                "clubSlugs": [fav["slug"]],
                "metricLabel": "Title Odds",
                "metricValue": f"{_fmt2(fav['titlePct'])}%",
            }
        )

    return storylines


def main() -> None:
    insights_path = PUBLIC_DATA_DIR / "insights.json"
    league_path = PUBLIC_DATA_DIR / "league-mw" / f"{LATEST_SEASON}.json"
    if not insights_path.exists() or not league_path.exists():
        print("[build_storylines] Run build_all.py first so insights.json and league-mw exist.")
        return
    insights = json.loads(insights_path.read_text(encoding="utf-8"))
    league = json.loads(league_path.read_text(encoding="utf-8"))
    cov = get_coverage_from()
    storylines = build_storylines(
        standings=league.get("standings", []),
        latest_mw=league.get("latestMatchweek", 1),
        start_vs_history=insights.get("startVsHistory", []),
        form_streaks=insights.get("formAndStreaks", []),
        home_away=insights.get("homeAwaySplits", []),
        projections=insights.get("projections", []),
        coverage_from=cov,
        season=league.get("season", LATEST_SEASON),
    )
    insights["storylines"] = storylines
    write_json(insights_path, insights)
    print(f"[build_storylines] updated {len(storylines)} storylines (coverageFrom={cov})")


if __name__ == "__main__":
    main()
