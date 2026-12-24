import type { Lang } from "@/store/useAppStore";

export const DICT = {
  // Brand & Navigation
  "brand.title": { en: "La Liga Stats", th: "สถิติลาลีกา" },
  "brand.subtitle": {
    en: "Spanish La Liga Club Analytics",
    th: "วิเคราะห์ข้อมูลสโมสรลาลีกาสเปน",
  },
  "nav.allClubs": { en: "All clubs", th: "ทุกสโมสร" },
  "nav.europe": { en: "Europe", th: "บอลยุโรป" },
  "nav.insights": { en: "Insights", th: "เจาะลึก" },
  "nav.comparePlayers": { en: "Compare players", th: "เทียบนักเตะ" },
  "nav.compareClubs": { en: "Compare clubs", th: "เทียบสโมสร" },
  "nav.tacticalBoard": { en: "Tactical Board", th: "กระดานแท็กติก" },
  "nav.admin": { en: "Admin", th: "ผู้ดูแลระบบ" },
  "nav.switchClub": { en: "Jump to club...", th: "เลือกสโมสร..." },
  "nav.toggleTheme": { en: "Toggle dark/light mode", th: "สลับโหมดมืด/สว่าง" },
  "nav.eplLabel": { en: "Premier League", th: "พรีเมียร์ลีก" },
  "nav.eplShort": { en: "EPL", th: "พรีเมียร์ลีก" },
  "nav.switchToEpl": {
    en: "Switch to Premier League Stats",
    th: "สลับไปดูสถิติพรีเมียร์ลีก",
  },

  "match.optaCrosses": { en: "Crosses from Opta", th: "สถิติการเปิดบอลจาก Opta" },
  "match.fotmobXg": { en: "FotMob xG", th: "xG จาก FotMob" },
  // Common UI
  "common.loading": { en: "Loading data...", th: "กำลังโหลดข้อมูล..." },
  "common.error": { en: "Unable to load data", th: "ไม่สามารถโหลดข้อมูลได้" },
  "common.retry": { en: "Retry", th: "ลองใหม่" },
  "common.noData": { en: "No data available", th: "ไม่มีข้อมูล" },
  "common.search": { en: "Search...", th: "ค้นหา..." },
  "common.season": { en: "Season", th: "ฤดูกาล" },
  "common.matchweek": { en: "Matchweek", th: "สัปดาห์ที่" },
  "common.mwShort": { en: "MW", th: "นัดที่" },
  "common.all": { en: "All", th: "ทั้งหมด" },
  "common.home": { en: "Home", th: "เหย้า" },
  "common.away": { en: "Away", th: "เยือน" },
  "common.last5": { en: "Last 5", th: "5 นัดล่าสุด" },
  "common.xg": { en: "xG", th: "xG" },
  "common.close": { en: "Close", th: "ปิด" },
  "common.fit": { en: "Fit", th: "พอดีจอ" },
  "common.fullscreen": { en: "Fullscreen", th: "เต็มจอ" },
  "common.exportPng": { en: "PNG", th: "PNG" },
  "common.copy": { en: "Copy", th: "คัดลอก" },
  "common.copied": { en: "Copied!", th: "คัดลอกแล้ว!" },
  "common.bkkTime": { en: "BKK Time (ICT)", th: "เวลาไทย (ICT)" },
  "common.updated": { en: "Updated", th: "อัปเดตล่าสุด" },

  // Competitions
  "comp.all": { en: "All", th: "ทุกรายการ" },
  "comp.laliga": { en: "La Liga", th: "ลาลีกา" },
  "comp.copa_del_rey": { en: "Copa del Rey", th: "โกปา เดล เรย์" },
  "comp.supercopa": { en: "Supercopa", th: "ซูเปร์โกปา" },
  "comp.europe": { en: "Europe", th: "บอลยุโรป" },

  // Homepage & Standings
  "home.heroTitle": { en: "La Liga 2026–27 Overview", th: "ภาพรวมลาลีกา 2026–27" },
  "home.heroSubtitle": {
    en: "Matchweek time-travel standings, fixtures, xG analytics, and club dossiers.",
    th: "ตารางคะแนนย้อนเวลาทุกสัปดาห์ โปรแกรมแข่งขัน วิเคราะห์ xG และข้อมูลเจาะลึกสโมสร",
  },
  "home.standingsTitle": { en: "League Standings", th: "ตารางคะแนนลาลีกา" },
  "home.fixturesTitle": { en: "Matchweek Fixtures & Results", th: "โปรแกรมและผลแข่งประจำสัปดาห์" },
  "home.clubsDirectory": { en: "La Liga Clubs Directory", th: "ทำเนียบสโมสรลาลีกา" },
  "home.currentClubs": { en: "2026–27 Clubs", th: "สโมสรฤดูกาล 2026–27" },
  "home.historicalClubs": { en: "Historical Clubs", th: "สโมสรในอดีต" },
  "home.timeTravel": { en: "Time-Travel Matchweek", th: "ย้อนดูตารางคะแนนรายสัปดาห์" },
  "home.viewClub": { en: "Open club dossier", th: "เปิดข้อมูลสโมสร" },
  "home.zoneUcl": { en: "Champions League", th: "ยูฟ่า แชมเปียนส์ลีก" },
  "home.zoneUel": { en: "Europa League", th: "ยูโรปาลีก" },
  "home.zoneUecl": { en: "Conference League", th: "คอนเฟอเรนซ์ลีก" },
  "home.zoneRel": { en: "Relegation Zone", th: "โซนตกชั้น" },

  // Table Columns
  "table.rank": { en: "#", th: "#" },
  "table.club": { en: "Club", th: "สโมสร" },
  "table.mp": { en: "MP", th: "แข่ง" },
  "table.w": { en: "W", th: "ชนะ" },
  "table.d": { en: "D", th: "เสมอ" },
  "table.l": { en: "L", th: "แพ้" },
  "table.gf": { en: "GF", th: "ได้" },
  "table.ga": { en: "GA", th: "เสีย" },
  "table.gd": { en: "GD", th: "ต่าง" },
  "table.pts": { en: "Pts", th: "คะแนน" },
  "table.ppg": { en: "PPG", th: "แต้ม/นัด" },
  "table.xg": { en: "xG", th: "xG" },
  "table.xga": { en: "xGA", th: "xGA" },
  "table.xgd": { en: "xGD", th: "xGD" },
  "table.xpts": { en: "xPts", th: "xPts" },
  "table.form": { en: "Form", th: "ฟอร์ม" },
  "table.date": { en: "Date", th: "วันที่" },
  "table.comp": { en: "Comp", th: "รายการ" },
  "table.venue": { en: "Venue", th: "สนาม" },
  "table.opponent": { en: "Opponent", th: "คู่แข่ง" },
  "table.score": { en: "Score", th: "สกอร์" },
  "table.result": { en: "Result", th: "ผล" },

  // Match Detail Modal
  "match.title": { en: "Match Center", th: "ศูนย์ข้อมูลแมตช์" },
  "match.tabSummary": { en: "Summary & Stats", th: "สรุปและสถิติ" },
  "match.tabLineups": { en: "Lineups", th: "รายชื่อผู้เล่น" },
  "match.tabTactical": { en: "Tactical Lab", th: "วิเคราะห์แท็กติก" },
  "match.tabPlayers": { en: "Player Stats", th: "สถิตินักเตะ" },
  "match.tabH2h": { en: "Head-to-Head", th: "สถิติพบกัน" },
  "match.passNetwork": { en: "Pass Network", th: "โครงข่ายการจ่ายบอล" },
  "match.passingDistribution": { en: "{team} passing distribution", th: "ตารางการจ่ายบอลของ {team}" },
  "match.passingFromTo": { en: "From → To", th: "ผู้จ่าย → ผู้รับ" },
  "match.passingUefaSource": { en: "UEFA passing report (PDF)", th: "รายงานการจ่ายบอล UEFA (PDF)" },
  "match.passingOptaSource": { en: "Opta Pass Map", th: "แผนที่การจ่ายบอล Opta" },
  "match.passingDistributionHelp": {
    en: "Completed passes for the full match. Rows show the passer and columns show the receiving player’s shirt number.",
    th: "จำนวนการจ่ายสำเร็จตลอดแมตช์ แถวคือผู้จ่ายและคอลัมน์คือหมายเลขเสื้อของผู้รับ",
  },
  "match.passingUnpaired": {
    en: "Completed passes without a published player pair ({count})",
    th: "จ่ายสำเร็จ {count} ครั้งที่รายงานไม่ได้ระบุคู่ผู้เล่น",
  },
  "match.behindClosedDoors": { en: "Played behind closed doors", th: "แข่งขันแบบปิดสนาม" },
  "match.rcCeltaReport": { en: "RC Celta match report", th: "รายงานจาก RC Celta" },
  "match.penaltySaved": { en: "Penalty saved", th: "ยิงจุดโทษติดเซฟ" },
  "match.shotMap": { en: "Shot Map", th: "แผนที่ลูกยิง" },
  "match.xgFlow": { en: "xG Flow", th: "กราฟ xG สะสม" },
  "match.momentum": { en: "Match Momentum", th: "โมเมนตัมเกม" },
  "match.noTactical": {
    en: "Detailed tactical tracking data is not yet available for this match.",
    th: "ยังไม่มีข้อมูลแท็กติกระดับละเอียดสำหรับแมตช์นี้",
  },
  "match.attendance": { en: "Attendance", th: "ผู้ชมในสนาม" },
  "match.referee": { en: "Referee", th: "ผู้ตัดสิน" },
  "match.venue": { en: "Stadium", th: "สนามแข่งขัน" },

  // Club Dossier (9 Tabs)
  "club.tabOverview": { en: "Overview", th: "ภาพรวม" },
  "club.tabMatches": { en: "Matches", th: "ผลการแข่ง" },
  "club.tabAttack": { en: "Attack", th: "เกมรุก" },
  "club.tabDefense": { en: "Defense", th: "เกมรับ" },
  "club.tabMisc": { en: "Discipline & Misc", th: "วินัยและอื่นๆ" },
  "club.tabSquad": { en: "Squad", th: "ขุมกำลัง" },
  "club.tabWages": { en: "Wages", th: "ค่าเหนื่อย" },
  "club.tabManagers": { en: "Managers", th: "ผู้จัดการทีม" },
  "club.tabH2h": { en: "Head-to-Head", th: "สถิติพบคู่แข่ง" },
  "club.stadium": { en: "Stadium", th: "สนามเหย้า" },
  "club.seasonsInLaLiga": { en: "La Liga Seasons", th: "ฤดูกาลในลาลีกา" },
  "club.rolling10Ppg": { en: "Rolling 10-Match PPG", th: "ค่าเฉลี่ยแต้ม 10 นัดล่าสุด" },
  "club.wageBill": { en: "Estimated Annual Wage Bill", th: "ค่าเหนื่อยรวมต่อปี (ประมาณการ)" },
  "club.weeklyWage": { en: "Weekly Wage", th: "ค่าเหนื่อย/สัปดาห์" },
  "club.annualWage": { en: "Annual Wage", th: "ค่าเหนื่อย/ปี" },

  // Insights Page
  "insights.title": { en: "La Liga Analytics & Insights", th: "บทวิเคราะห์เจาะลึกลาลีกา" },
  "insights.subtitle": {
    en: "Power quadrants, xG luck, title projections, manager tracking, and ready-to-share storylines.",
    th: "กราฟวัดพลังทีม ดัชนีโชค xG การจำลองลุ้นแชมป์ ฟอร์มกุนซือ และแคปชันสรุปประจำสัปดาห์",
  },
  "insights.weeklyBriefing": { en: "Weekly Briefing", th: "สรุปสถานการณ์ประจำสัปดาห์" },
  "insights.powerQuadrant": { en: "Attack vs Defense Power Quadrant", th: "กราฟพลังเกมรุก vs เกมรับ" },
  "insights.rankHeatmap": { en: "Matchweek Rank Heatmap", th: "แผนที่อันดับรายสัปดาห์" },
  "insights.startVsHistory": { en: "Current Pace vs Historical Average", th: "ผลงานปีนี้เทียบค่าเฉลี่ยประวัติศาสตร์" },
  "insights.managerTracker": { en: "Manager PPG Tracker", th: "ตารางผลงานผู้จัดการทีม" },
  "insights.pointsRace": { en: "Title & European Points Race", th: "กราฟไล่ล่าคะแนน" },
  "insights.xgLuck": { en: "xG Over/Underperformance", th: "ดัชนีเหนือ/ต่ำกว่าค่า xG" },
  "insights.goalTiming": { en: "Goal Timing Distribution", th: "ช่วงเวลาการทำประตู" },
  "insights.clutchIndex": { en: "Clutch & Resilience Index", th: "ดัชนีเกมพลิกและประตูท้ายเกม" },
  "insights.formAndStreaks": { en: "Form & Active Streaks", th: "ฟอร์มและสถิติต่อเนื่อง" },
  "insights.homeAwaySplits": { en: "Home vs Away Splits", th: "สถิติเกมเหย้า vs เกมเยือน" },
  "insights.projections": { en: "Season End Projections", th: "คาดการณ์อันดับจบฤดูกาล" },
  "insights.playerLeaders": { en: "League Statistical Leaders", th: "ผู้นำสถิตินักเตะลาลีกา" },
  "insights.storylines": { en: "Storylines & Social Captions", th: "ประเด็นน่าสนใจ & แคปชันโซเชียล" },

  // Europe Page
  "europe.title": { en: "Spanish Clubs in Europe", th: "สโมสรสเปนในเวทียุโรป" },
  "europe.subtitle": {
    en: "Champions League, Europa League, Conference League & UEFA Super Cup tracker.",
    th: "ติดตามผลงานทีมสเปนใน UCL, UEL, UECL และยูฟ่า ซูเปอร์คัพ",
  },
  "europe.currentCampaigns": { en: "2026–27 European Campaigns", th: "ผลงานบอลยุโรปฤดูกาล 2026–27" },
  "europe.trophiesAndFinals": {
    en: "Spanish European Trophies & Finals",
    th: "ทำเนียบแชมป์และนัดชิงฯ บอลยุโรปของทีมสเปน",
  },
  "europe.coefficient": { en: "UEFA Country Coefficient Trend", th: "แนวโน้มคะแนนสัมประสิทธิ์ยูฟ่าสเปน" },

  // Compare Clubs
  "compareClubs.title": { en: "Compare La Liga Clubs", th: "เปรียบเทียบสโมสรลาลีกา" },
  "compareClubs.subtitle": {
    en: "Side-by-side radar, attacking/defensive metrics, historical rank trajectory, and wage efficiency.",
    th: "เปรียบเทียบเรดาร์ สถิติรุก-รับ เส้นทางอันดับย้อนหลัง และความคุ้มค่าค่าเหนื่อย",
  },
  "compareClubs.presets": { en: "Quick Presets", th: "ชุดเปรียบเทียบยอดนิยม" },
  "compareClubs.selectClubs": { en: "Select Clubs (up to 4)", th: "เลือกสโมสร (สูงสุด 4 ทีม)" },
  "compareClubs.wageEfficiency": { en: "Wage Bill vs Points Efficiency", th: "ความคุ้มค่าค่าเหนื่อยต่อคะแนน" },

  // Compare Players
  "comparePlayers.title": { en: "Compare La Liga Players", th: "เปรียบเทียบนักเตะลาลีกา" },
  "comparePlayers.subtitle": {
    en: "Per-90 production, role percentiles, radar profiles, and featured head-to-head matchups.",
    th: "สถิติต่อ 90 นาที เปอร์เซ็นไทล์ตามตำแหน่ง กราฟเรดาร์ และคู่เทียบไฮไลต์",
  },
  "comparePlayers.featured": { en: "Featured Matchups", th: "คู่เทียบไฮไลต์" },
  "comparePlayers.per90": { en: "Per 90 Metrics", th: "สถิติต่อ 90 นาที" },
  "comparePlayers.percentiles": { en: "Role Percentiles", th: "เปอร์เซ็นไทล์เทียบตำแหน่ง" },
  "comparePlayers.filterPosition": { en: "Position", th: "ตำแหน่ง" },
  "comparePlayers.filterClub": { en: "Club", th: "สโมสร" },

  // Tactical Board
  "tactical.title": { en: "Tactical Board Studio", th: "สตูดิโอกระดานแท็กติก" },
  "tactical.subtitle": {
    en: "Design La Liga formations, draw passing sequences, animate phases, and export tactical frames.",
    th: "วางแผนระบบการเล่น วาดลูกศรการเคลื่อนที่ สร้างเฟรมแอนิเมชัน และส่งออกภาพแท็กติก",
  },
  "tactical.formation": { en: "Formation", th: "ระบบการเล่น" },
  "tactical.tools": { en: "Drawing Tools", th: "เครื่องมือวาด" },
  "tactical.keyframes": { en: "Animation Phases", th: "เฟรมแอนิเมชัน" },
  "tactical.play": { en: "Play", th: "เล่น" },
  "tactical.pause": { en: "Pause", th: "หยุด" },
  "tactical.reset": { en: "Reset", th: "รีเซ็ต" },
  "tactical.export": { en: "Export PNG", th: "บันทึกภาพ PNG" },

  // Feedback Modal
  "feedback.button": { en: "Send feedback", th: "ส่งข้อเสนอแนะ" },
  "feedback.title": { en: "Send Feedback", th: "ส่งข้อเสนอแนะ / แจ้งปัญหา" },
  "feedback.subtitle": {
    en: "Report a bug, suggest a new metric, or share ideas for La Liga Stats.",
    th: "แจ้งปัญหาการใช้งาน เสนอสถิติเพิ่มเติม หรือส่งคำแนะนำสำหรับเว็บสถิติลาลีกา",
  },
  "feedback.category": { en: "Category", th: "หมวดหมู่" },
  "feedback.bug": { en: "Bug", th: "แจ้งบั๊ก" },
  "feedback.suggestion": { en: "Suggestion", th: "ข้อเสนอแนะ" },
  "feedback.other": { en: "Other", th: "อื่นๆ" },
  "feedback.message": { en: "Message", th: "รายละเอียด" },
  "feedback.messagePlaceholder": {
    en: "Describe what you noticed or what we can improve...",
    th: "อธิบายปัญหาที่พบ หรือสิ่งที่อยากให้พัฒนาเพิ่มเติม...",
  },
  "feedback.email": { en: "Email (optional)", th: "อีเมล (ไม่บังคับ)" },
  "feedback.emailPlaceholder": { en: "you@example.com", th: "you@example.com" },
  "feedback.screenshot": {
    en: "Screenshot (upload or press Ctrl+V to paste)",
    th: "ภาพหน้าจอ (อัปโหลด หรือกด Ctrl+V เพื่อวางภาพ)",
  },
  "feedback.uploadImage": { en: "Choose image", th: "เลือกรูปภาพ" },
  "feedback.removeImage": { en: "Remove", th: "ลบรูป" },
  "feedback.submit": { en: "Submit Feedback", th: "ส่งข้อมูล" },
  "feedback.submitting": { en: "Sending...", th: "กำลังส่ง..." },
  "feedback.success": {
    en: "Thank you! Your feedback has been received.",
    th: "ขอบคุณ! เราได้รับข้อเสนอแนะของคุณเรียบร้อยแล้ว",
  },
  "feedback.error": {
    en: "Could not send feedback. Please try again.",
    th: "ไม่สามารถส่งข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
  },

  // Admin Console
  "admin.title": { en: "Admin Dashboard", th: "แดชบอร์ดผู้ดูแลระบบ" },
  "admin.tokenLabel": { en: "Admin Token", th: "โทเค็นผู้ดูแลระบบ" },
  "admin.signIn": { en: "Unlock Console", th: "เข้าสู่ระบบ" },
  "admin.signOut": { en: "Lock Console", th: "ออกจากระบบ" },
  "admin.views7d": { en: "Views (7d)", th: "ยอดเข้าชม (7 วัน)" },
  "admin.views30d": { en: "Views (30d)", th: "ยอดเข้าชม (30 วัน)" },
  "admin.topPages": { en: "Top Pages (30d)", th: "หน้ายอดนิยม (30 วัน)" },
  "admin.dailyTrend": { en: "Daily Traffic Trend", th: "แนวโน้มผู้เข้าชมรายวัน" },
  "admin.feedbackQueue": { en: "Feedback Inbox", th: "กล่องข้อความข้อเสนอแนะ" },
  "admin.statusOpen": { en: "Open", th: "รอดำเนินการ" },
  "admin.statusResolved": { en: "Resolved", th: "แก้ไขแล้ว" },
  "admin.statusArchived": { en: "Archived", th: "จัดเก็บ" },
} as const;

export type TranslationKey = keyof typeof DICT;

export function t(
  lang: Lang,
  key: TranslationKey | string,
  vars?: Record<string, string | number>
): string {
  const entry = (DICT as Record<string, { en: string; th: string }>)[key];
  let text = entry ? entry[lang] ?? entry.en : key;

  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }

  return text;
}
