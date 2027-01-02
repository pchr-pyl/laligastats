import type { CompGroup } from "./competitions";

export type ResultCode = "W" | "D" | "L";

export interface ManifestData {
  league: string;
  leagueName: string;
  leagueNameTh: string;
  coverageFrom: string;
  latestSeason: string;
  seasons: string[];
  availableSeasons?: string[];
  latestMatchweek: number;
  totalClubs: number;
  currentSeasonClubs: number;
  updatedAt: string;
  dataPhase?: number;
  sources?: string[];
}

export interface ClubInfo {
  slug: string;
  name: string;
  nameTh: string;
  shortName: string;
  fbrefId: string;
  fbrefSlug: string;
  understatName: string;
  capologySlug: string;
  color: string;
  brandLight: string;
  brandDark: string;
  stadium: string;
  stadiumTh: string;
  city: string;
  seasons: string[];
  inCurrentSeason: boolean;
  logo: string;
}

export interface StandingsRow {
  rank: number;
  prevRank?: number | null;
  rankChange?: number | null;
  club: string;
  slug: string;
  nameTh?: string;
  shortName?: string;
  logo?: string;
  color?: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  xg?: number | null;
  xga?: number | null;
  xgd?: number | null;
  xpts?: number | null;
  xgDiff?: number | null;
  form: ResultCode[];
  cleanSheets?: number;
  zone?: "ucl" | "uel" | "uecl" | "relegation" | null;
  home?: {
    mp: number;
    w: number;
    d: number;
    l: number;
    gf: number;
    ga: number;
    gd: number;
    pts: number;
    ppg: number;
    xg?: number | null;
    xga?: number | null;
  };
  away?: {
    mp: number;
    w: number;
    d: number;
    l: number;
    gf: number;
    ga: number;
    gd: number;
    pts: number;
    ppg: number;
    xg?: number | null;
    xga?: number | null;
  };
  last5?: {
    mp: number;
    w: number;
    d: number;
    l: number;
    gf: number;
    ga: number;
    gd: number;
    pts: number;
    ppg: number;
    form: ResultCode[];
  };
}

export interface RoundMatchSummary {
  fotmobXg?: { home: number; away: number };
  id: string;
  matchweek: number;
  date: string;
  timeBkk?: string | null;
  timeUtc?: string | null;
  status: "played" | "scheduled" | "postponed" | "live";
  compGroup?: CompGroup;
  competition?: string;
  homeSlug: string;
  homeName: string;
  homeNameTh?: string;
  homeShort?: string;
  homeLogo?: string;
  awaySlug: string;
  awayName: string;
  awayNameTh?: string;
  awayShort?: string;
  awayLogo?: string;
  homeGoals: number | null;
  awayGoals: number | null;
  homeXg?: number | null;
  awayXg?: number | null;
  venue?: string | null;
  attendance?: number | null;
  hasTactical?: boolean;
  hasDetail?: boolean;
  round?: string | null;
}

export interface LeagueKpiSummary {
  id: string;
  labelEn: string;
  labelTh: string;
  titleEn: string;
  titleTh: string;
  value: string | number;
  valueType?: "decimal" | "signedDecimal" | "percent" | "int" | "raw";
  clubSlug?: string | null;
  clubLogo?: string | null;
  accentColor?: string;
  subtitleEn?: string;
  subtitleTh?: string;
}

export interface MatchweekSnapshot {
  matchweek: number;
  standings: StandingsRow[];
  matches: RoundMatchSummary[];
  kpis?: LeagueKpiSummary[];
}

export interface LeagueMatchweekData {
  season: string;
  latestMatchweek: number;
  totalMatchweeks: number;
  updatedAt?: string;
  kpis: LeagueKpiSummary[];
  standings: StandingsRow[];
  matchweeks: Record<string, MatchweekSnapshot>;
  fixtures: RoundMatchSummary[];
}

export interface ClubSeasonRow {
  season: string;
  compGroup: CompGroup;
  competition?: string;
  rank: number | null;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  winPct: number;
  xg?: number | null;
  xga?: number | null;
  xgd?: number | null;
  xpts?: number | null;
  possession?: number | null;
  shotsPer90?: number | null;
  sotPer90?: number | null;
  cleanSheets?: number | null;
  cleanSheetPct?: number | null;
  yellowCards?: number | null;
  redCards?: number | null;
  manager?: string | null;
  topScorer?: string | null;
  topScorerGoals?: number | null;
}

export interface ClubMatchRow {
  fotmobXg?: { home: number; away: number };
  id: string;
  season: string;
  matchweek?: number | null;
  round?: string | null;
  date: string;
  timeBkk?: string | null;
  compGroup: CompGroup;
  competition: string;
  venue: "H" | "A" | "N";
  opponentSlug: string;
  opponentName: string;
  opponentNameTh?: string;
  opponentLogo?: string;
  gf: number | null;
  ga: number | null;
  result: ResultCode | null;
  xg?: number | null;
  xga?: number | null;
  possession?: number | null;
  shots?: number | null;
  shotsAgainst?: number | null;
  formation?: string | null;
  status: "played" | "scheduled" | "postponed";
  hasTactical?: boolean;
  hasDetail?: boolean;
}

export interface SquadPlayerRow {
  id: string;
  name: string;
  position: "GK" | "DF" | "MF" | "FW" | string;
  role?: string;
  nationality?: string;
  age: number | null;
  number?: number | null;
  appearances: number;
  starts?: number;
  minutes: number;
  goals: number;
  assists: number;
  xg?: number | null;
  xa?: number | null;
  goalsPer90?: number | null;
  assistsPer90?: number | null;
  xgPer90?: number | null;
  xaPer90?: number | null;
  shotsPer90?: number | null;
  keyPassesPer90?: number | null;
  tacklesPer90?: number | null;
  interceptionsPer90?: number | null;
  passPct?: number | null;
  yellowCards?: number;
  redCards?: number;
  rating?: number | null;
  weeklyWageEur?: number | null;
  annualWageEur?: number | null;
  contractUntil?: string | null;
  wageSource?: string;
}

export interface ManagerEra {
  id?: string;
  name: string;
  nationality?: string;
  from: string;
  to: string | null;
  isCurrent: boolean;
  seasons?: string[];
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd?: number;
  pts: number;
  ppg: number;
  winPct: number;
  trophies?: string[];
  rolling10Ppg?: Array<{
    matchIndex: number;
    date: string;
    season?: string;
    ppg: number;
    opponent?: string;
  }>;
}

export interface ClubAttackMetrics {
  season: string;
  gf: number;
  gfPer90: number;
  xg?: number | null;
  xgPer90?: number | null;
  xgDiff?: number | null;
  shotsPer90?: number | null;
  sotPer90?: number | null;
  shotAccuracyPct?: number | null;
  conversionPct?: number | null;
  bigChances?: number | null;
  possession?: number | null;
  passPct?: number | null;
  progressivePassesPer90?: number | null;
  touchesInBoxPer90?: number | null;
}

export interface ClubDefenseMetrics {
  season: string;
  ga: number;
  gaPer90: number;
  xga?: number | null;
  xgaPer90?: number | null;
  xgaDiff?: number | null;
  cleanSheets: number;
  cleanSheetPct: number;
  shotsAgainstPer90?: number | null;
  sotAgainstPer90?: number | null;
  savePct?: number | null;
  ppda?: number | null;
  tacklesPer90?: number | null;
  interceptionsPer90?: number | null;
  aerialWonPct?: number | null;
}

export interface ClubMiscMetrics {
  season: string;
  yellowCards: number;
  redCards: number;
  foulsPer90?: number | null;
  fouledPer90?: number | null;
  cornersPer90?: number | null;
  offsidesPer90?: number | null;
  penaltiesWon?: number | null;
  penaltiesConceded?: number | null;
  avgAttendance?: number | null;
  homePpg?: number | null;
  awayPpg?: number | null;
}

export interface ClubDossierData {
  club: ClubInfo;
  latestSeason: string;
  availableSeasons: string[];
  summaryKpis?: LeagueKpiSummary[];
  seasons: ClubSeasonRow[];
  matches: ClubMatchRow[];
  attack: Record<string, ClubAttackMetrics> | ClubAttackMetrics[];
  defense: Record<string, ClubDefenseMetrics> | ClubDefenseMetrics[];
  misc: Record<string, ClubMiscMetrics> | ClubMiscMetrics[];
  squad: Record<string, SquadPlayerRow[]> | SquadPlayerRow[];
  wages?: {
    season: string;
    totalAnnualEur: number;
    totalWeeklyEur: number;
    avgAnnualEur: number;
    rank?: number | null;
    source?: string;
    players: SquadPlayerRow[];
  };
  managers: ManagerEra[];
  h2hSummary?: Array<{
    opponentSlug: string;
    opponentName: string;
    opponentNameTh?: string;
    opponentLogo?: string;
    mp: number;
    w: number;
    d: number;
    l: number;
    gf: number;
    ga: number;
    ppg: number;
  }>;
}

export interface MatchLineupPlayer {
  name: string;
  number?: number | null;
  position: string;
  x?: number;
  y?: number;
  rating?: number | null;
  goals?: number;
  assists?: number;
  yellowCard?: boolean;
  redCard?: boolean;
  subbedInMin?: number | null;
  subbedOutMin?: number | null;
}

export interface MatchStatComparison {
  key: string;
  labelEn: string;
  labelTh: string;
  home: number | null;
  away: number | null;
  format?: "int" | "decimal" | "percent";
}

export interface MatchShotEvent {
  minute: number;
  team: "home" | "away";
  player: string;
  x: number;
  y: number;
  xg: number | null;
  outcome: "goal" | "saved" | "missed" | "blocked" | "post";
  ownGoal?: boolean;
  bodyPart?: string;
  situation?: string;
}

interface PassNetworkPlayer {
  id: string;
  name: string;
  number?: number;
  passes: number;
}

export interface PassNetworkNode extends PassNetworkPlayer {
  x: number;
  y: number;
}

export interface PassNetworkEdge {
  from: string;
  to: string;
  count: number;
}

export interface PassDistributionTeam {
  nodes: Array<PassNetworkPlayer & { number: number }>;
  edges: PassNetworkEdge[];
  unpairedPasses: number;
}

export interface TacticalDefensiveTeam {
  total: number;
  tackles: number;
  interceptions: number;
  clearances: number;
  recoveries: number;
  highTurnovers: number;
  ppda: number;
  avgDefLine: number;
  zones: number[];
}

export interface TacticalTerritoryTeam {
  defThirdPct: number;
  midThirdPct: number;
  finalThirdPct: number;
  leftFlankPct: number;
  centerPct: number;
  rightFlankPct: number;
  zones: number[];
}

export interface TacticalTeamPair {
  home: number;
  away: number;
}

export interface MatchTacticalData {
  available?: boolean;
  source?: "whoscored" | "fotmob" | "whoscored+fotmob" | "model" | string | null;
  passNetwork?: {
    layout?: "pitch";
    home: { nodes: PassNetworkNode[]; edges: PassNetworkEdge[] };
    away: { nodes: PassNetworkNode[]; edges: PassNetworkEdge[] };
  } | {
    layout: "distribution";
    source?: "opta";
    sourceUrl: string;
    home: PassDistributionTeam;
    away: PassDistributionTeam;
  } | null;
  shots?: MatchShotEvent[] | null;
  xgFlow?: Array<{
    minute: number;
    homeXg: number;
    awayXg: number;
  }> | null;
  momentum?: Array<{
    minute: number;
    value: number;
  }> | null;
  defensiveActions?: {
    home: TacticalDefensiveTeam;
    away: TacticalDefensiveTeam;
  } | null;
  territory?: {
    home: TacticalTerritoryTeam;
    away: TacticalTerritoryTeam;
  } | null;
  fieldTilt?: TacticalTeamPair | null;
  passAcc?: TacticalTeamPair | null;
  boxTouches?: TacticalTeamPair | null;
  duelsWon?: TacticalTeamPair | null;
  dribbles?: TacticalTeamPair | null;
}

export interface MatchDetailData {
  id: string;
  /** Built from the schedule alone: score and date, no report. */
  basic?: boolean;
  round?: string | null;
  season: string;
  matchweek: number | null;
  totalMatchweeks?: number | null;
  date: string;
  timeBkk?: string | null;
  compGroup: CompGroup;
  competition: string;
  venue?: string | null;
  attendance?: number | null;
  referee?: string | null;
  behindClosedDoors?: boolean;
  sources?: { opta?: string; uefaMatchCentre?: string; fotmob?: string; fbref?: string; attendanceContext?: string };
  status: "played" | "scheduled" | "postponed" | "live";
  home: {
    slug: string;
    name: string;
    nameTh?: string;
    shortName?: string;
    logo?: string;
    color?: string;
    goals: number | null;
    xg?: number | null;
    external?: boolean;
    formation?: string | null;
    manager?: string | null;
    lineup?: MatchLineupPlayer[];
    bench?: MatchLineupPlayer[];
  };
  away: {
    slug: string;
    name: string;
    nameTh?: string;
    shortName?: string;
    logo?: string;
    color?: string;
    goals: number | null;
    xg?: number | null;
    external?: boolean;
    formation?: string | null;
    manager?: string | null;
    lineup?: MatchLineupPlayer[];
    bench?: MatchLineupPlayer[];
  };
  events?: Array<{
    minute: number;
    extraMinute?: number | null;
    team: "home" | "away";
    type: "goal" | "own_goal" | "penalty" | "penalty_saved" | "yellow" | "red" | "sub";
    player: string;
    assistOrSub?: string | null;
  }>;
  stats: MatchStatComparison[];
  h2h?: {
    total: number;
    homeWins: number;
    draws: number;
    awayWins: number;
    recent: Array<{
      date: string;
      season: string;
      homeSlug: string;
      awaySlug: string;
      homeGoals: number;
      awayGoals: number;
    }>;
  } | null;
  players?: Array<{
    team: "home" | "away";
    name: string;
    number?: number | null;
    position: string;
    minutes: number;
    goals: number;
    assists: number;
    pk?: number | null;
    pkAtt?: number | null;
    shots?: number | null;
    sot?: number | null;
    yellowCards?: number | null;
    redCards?: number | null;
    fouls?: number | null;
    fouled?: number | null;
    offsides?: number | null;
    crosses?: number | null;
    tacklesWon?: number | null;
    tackles?: number | null;
    interceptions?: number | null;
    ownGoals?: number | null;
    pkWon?: number | null;
    pkCon?: number | null;
    xg?: number | null;
    xa?: number | null;
    keyPasses?: number | null;
    passes?: number | null;
    passPct?: number | null;
    rating?: number | null;
  }>;
  tactical?: MatchTacticalData | null;
  provenance?: Record<string, string | null>;
}

export interface StorylineItem {
  id: string;
  category: string;
  titleEn: string;
  titleTh: string;
  summaryEn: string;
  summaryTh: string;
  captionTh: string;
  clubSlugs?: string[];
  metricLabel?: string;
  metricValue?: string;
}

export interface InsightsData {
  season: string;
  coverageFrom: string;
  latestMatchweek: number;
  updatedAt?: string;
  weeklyBriefing: {
    headlineEn: string;
    headlineTh: string;
    matchweek: number;
    bulletsEn: string[];
    bulletsTh: string[];
    highlights?: LeagueKpiSummary[];
  };
  powerQuadrant: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    attack: number;
    defense: number;
    ppg: number;
    pts: number;
  }>;
  rankHeatmap: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    ranks: Array<{ mw: number; rank: number }>;
  }>;
  startVsHistory: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    currentPts: number;
    historicalAvgPts: number;
    delta: number;
    bestPts?: number;
    worstPts?: number;
  }>;
  managerTracker: Array<{
    clubSlug: string;
    clubName: string;
    clubNameTh?: string;
    clubLogo?: string;
    manager: string;
    mp: number;
    ppg: number;
    winPct: number;
    tenureDays?: number;
    from: string;
  }>;
  pointsRace: {
    matchweeks: number[];
    series: Array<{
      slug: string;
      name: string;
      nameTh?: string;
      color: string;
      points: number[];
    }>;
  };
  xgLuck: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    gf: number;
    xg: number | null;
    attackLuck: number | null;
    ga: number;
    xga: number | null;
    defenseLuck: number | null;
    pts: number;
    xpts: number | null;
    ptsLuck: number | null;
  }>;
  goalTiming: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    buckets: {
      "0-15": number;
      "16-30": number;
      "31-45": number;
      "46-60": number;
      "61-75": number;
      "76-90+": number;
    };
  }>;
  clutchIndex: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    lateGoals: number;
    pointsFromBehind: number;
    pointsDroppedFromAhead: number;
    clutchScore: number;
  }>;
  formAndStreaks: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    form: ResultCode[];
    last5Pts: number;
    last5Ppg: number;
    currentStreak: string;
    unbeatenRun: number;
    winStreak: number;
  }>;
  homeAwaySplits: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    homePpg: number;
    awayPpg: number;
    diff: number;
    homePts: number;
    awayPts: number;
  }>;
  projections: Array<{
    slug: string;
    name: string;
    nameTh?: string;
    logo?: string;
    color?: string;
    currentPts: number;
    projectedPts: number;
    titlePct: number;
    uclPct: number;
    relegationPct: number;
  }>;
  playerLeaders: {
    scorers: Array<{
      playerId: string;
      name: string;
      clubSlug: string;
      clubName: string;
      clubLogo?: string;
      value: number;
      per90?: number | null;
      minutes?: number;
    }>;
    assists: Array<{
      playerId: string;
      name: string;
      clubSlug: string;
      clubName: string;
      clubLogo?: string;
      value: number;
      per90?: number | null;
      minutes?: number;
    }>;
    xg?: Array<{
      playerId: string;
      name: string;
      clubSlug: string;
      clubName: string;
      clubLogo?: string;
      value: number;
      per90?: number | null;
      minutes?: number;
    }>;
  };
  storylines: StorylineItem[];
}

export interface EuropeClubCampaign {
  season: string;
  competition: "UCL" | "UEL" | "UECL" | "Super Cup" | string;
  competitionTh?: string;
  clubSlug: string;
  clubName: string;
  clubNameTh?: string;
  clubLogo?: string;
  color?: string;
  stage: string;
  stageTh?: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts?: number;
  ppg: number;
  status?: "active" | "eliminated" | "winner" | "runner_up";
}

export interface EuropeTrophyRow {
  season: string;
  competition: string;
  competitionTh?: string;
  winnerSlug: string;
  winnerName: string;
  winnerNameTh?: string;
  winnerLogo?: string;
  opponent: string;
  score: string;
  venue?: string;
  isRunnerUp?: boolean;
}

export interface EuropeData {
  season: string;
  coverageFrom: string;
  updatedAt?: string;
  kpis: LeagueKpiSummary[];
  currentCampaigns: EuropeClubCampaign[];
  historicalCampaigns?: EuropeClubCampaign[];
  trophiesAndFinals: EuropeTrophyRow[];
  coefficientTrend?: Array<{
    season: string;
    spainPoints: number;
    rank: number;
    clubsCount: number;
  }>;
  matches?: RoundMatchSummary[];
}

export interface PlayerCompareRow {
  id: string;
  name: string;
  clubSlug: string;
  clubName: string;
  clubNameTh?: string;
  clubLogo?: string;
  clubColor?: string;
  position: "GK" | "DF" | "MF" | "FW" | string;
  role: string;
  roleTh?: string;
  age: number | null;
  nationality?: string;
  minutes: number;
  appearances: number;
  goals: number;
  assists: number;
  xg?: number | null;
  xa?: number | null;
  per90: {
    goals: number;
    assists: number;
    xg: number | null;
    xa: number | null;
    /** Shot, pass and defensive rates are null when the source has no such data. */
    shots: number | null;
    sot?: number | null;
    keyPasses: number | null;
    progressivePasses: number | null;
    progressiveCarries: number | null;
    tackles: number | null;
    interceptions: number | null;
    passPct: number | null;
  };
  percentiles: {
    scoring: number;
    creativity: number;
    progression: number;
    shooting: number;
    defending: number;
    passing: number;
  };
  weeklyWageEur?: number | null;
  annualWageEur?: number | null;
}

export interface FeaturedPlayerMatchup {
  id: string;
  titleEn: string;
  titleTh: string;
  subtitleEn?: string;
  subtitleTh?: string;
  playerIds: string[];
}

export interface PlayersCompareData {
  season: string;
  updatedAt?: string;
  featuredMatchups: FeaturedPlayerMatchup[];
  players: PlayerCompareRow[];
}

export interface ClubComparePreset {
  id: string;
  labelEn: string;
  labelTh: string;
  slugs: string[];
}

export interface ClubCompareEntry {
  slug: string;
  name: string;
  nameTh?: string;
  shortName?: string;
  logo?: string;
  color?: string;
  rank: number;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  xg?: number | null;
  xga?: number | null;
  xgd?: number | null;
  possession?: number | null;
  shotsPer90?: number | null;
  cleanSheetPct?: number | null;
  homePpg?: number | null;
  awayPpg?: number | null;
  annualWageBillEur?: number | null;
  eurPerPoint?: number | null;
  seasonHistory?: Array<{
    season: string;
    rank: number | null;
    pts: number;
    ppg: number;
  }>;
}

export interface ClubsCompareData {
  season: string;
  updatedAt?: string;
  presets: ClubComparePreset[];
  clubs: ClubCompareEntry[];
}

export interface FeedbackRecord {
  id: number;
  category: "bug" | "suggestion" | "other";
  message: string;
  email: string | null;
  hasScreenshot?: boolean;
  screenshotDataUrl: string | null;
  pagePath: string;
  lang: string;
  status: "open" | "resolved" | "archived";
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOverviewData {
  ok: boolean;
  dbBound: boolean;
  stats: {
    views7d: number;
    views30d: number;
    sessions7d: number;
    sessions30d: number;
    topPages: Array<{ path: string; views: number }>;
    dailyTrend: Array<{ day: string; views: number }>;
  };
  countsByStatus: {
    open: number;
    resolved: number;
    archived: number;
  };
  feedback: FeedbackRecord[];
}
