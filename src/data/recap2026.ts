// Auto-generated and verified by scripts/build_recap2026.py
// Calendar-year window: 1 Jan 2026 – 31 Dec 2026 (Europe/Madrid local match dates), La Liga only.

export interface RecapPlayerRow {
  rank: number;
  player: string;
  clubSlug: string;
  clubName: string;
  clubNameTh: string;
  color: string;
  value: number;
  goals?: number;
  assists?: number;
}

export interface RecapSplitRecord {
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
  cs: number;
  ppg: number;
}

export interface RecapClubRow {
  rank: number;
  slug: string;
  name: string;
  nameTh: string;
  shortName: string;
  color: string;
  span: 'full' | '2025-2026' | '2026-2027';
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  cs: number;
  home: RecapSplitRecord;
  away: RecapSplitRecord;
}

export interface RecapCarrierRow {
  rank: number;
  player: string;
  clubSlug: string;
  clubName: string;
  clubNameTh: string;
  color: string;
  ga: number;
  teamGoals: number;
  sharePct: number;
}

export interface RecapMatchHighlight {
  id: string;
  date: string;
  season: string;
  matchweek: number;
  homeSlug: string;
  homeName: string;
  homeNameTh: string;
  awaySlug: string;
  awayName: string;
  awayNameTh: string;
  homeGoals: number;
  awayGoals: number;
  totalGoals: number;
  margin: number;
  hasDetail: boolean;
}

export interface RecapSource {
  id: string;
  labelEn: string;
  labelTh: string;
  url: string;
}

export const RECAP_2026 = {
  "window": {
    "firstMatchDate": "2026-01-02",
    "lastMatchDate": "2026-12-21",
    "matches2526": 209,
    "matches2627": 172,
    "totalMatches": 381,
    "totalGoals": 1111,
    "goalsPerMatch": 2.92,
    "totalClubs": 23,
    "fullYearClubs": 17,
    "partYearClubs": 6,
    "homeWins": 177,
    "draws": 93,
    "awayWins": 111,
    "homeWinPct": 46.46,
    "drawPct": 24.41,
    "awayWinPct": 29.13
  },
  "attackingKings": {
    "goals": [
      {
        "rank": 1,
        "player": "Raphinha",
        "clubSlug": "barcelona",
        "value": 30,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 2,
        "player": "Kylian Mbappé",
        "clubSlug": "real-madrid",
        "value": 24,
        "clubName": "Real Madrid",
        "clubNameTh": "เรอัล มาดริด",
        "color": "#D4A017"
      },
      {
        "rank": 3,
        "player": "Ante Budimir",
        "clubSlug": "osasuna",
        "value": 21,
        "clubName": "CA Osasuna",
        "clubNameTh": "โอซาซูนา",
        "color": "#D91E36"
      },
      {
        "rank": 3,
        "player": "Lamine Yamal",
        "clubSlug": "barcelona",
        "value": 21,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 5,
        "player": "Toni Martínez",
        "clubSlug": "alaves",
        "value": 18,
        "clubName": "Deportivo Alavés",
        "clubNameTh": "เดปอร์ติโบ อาลาเบส",
        "color": "#005CA9"
      }
    ],
    "assists": [
      {
        "rank": 1,
        "player": "Lamine Yamal",
        "clubSlug": "barcelona",
        "value": 15,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 2,
        "player": "Fermín López",
        "clubSlug": "barcelona",
        "value": 13,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 3,
        "player": "Arda Güler",
        "clubSlug": "real-madrid",
        "value": 12,
        "clubName": "Real Madrid",
        "clubNameTh": "เรอัล มาดริด",
        "color": "#D4A017"
      },
      {
        "rank": 4,
        "player": "Alberto Moleiro",
        "clubSlug": "villarreal",
        "value": 10,
        "clubName": "Villarreal",
        "clubNameTh": "บียาร์เรอัล",
        "color": "#E5B800"
      },
      {
        "rank": 4,
        "player": "Iñaki Williams",
        "clubSlug": "athletic-club",
        "value": 10,
        "clubName": "Athletic Club",
        "clubNameTh": "อาธเลติก บิลเบา",
        "color": "#EE2523"
      }
    ],
    "ga": [
      {
        "rank": 1,
        "player": "Lamine Yamal",
        "clubSlug": "barcelona",
        "goals": 21,
        "assists": 15,
        "value": 36,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 2,
        "player": "Raphinha",
        "clubSlug": "barcelona",
        "goals": 30,
        "assists": 5,
        "value": 35,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 3,
        "player": "Kylian Mbappé",
        "clubSlug": "real-madrid",
        "goals": 24,
        "assists": 5,
        "value": 29,
        "clubName": "Real Madrid",
        "clubNameTh": "เรอัล มาดริด",
        "color": "#D4A017"
      },
      {
        "rank": 4,
        "player": "Fermín López",
        "clubSlug": "barcelona",
        "goals": 12,
        "assists": 13,
        "value": 25,
        "clubName": "Barcelona",
        "clubNameTh": "บาร์เซโลนา",
        "color": "#A50044"
      },
      {
        "rank": 5,
        "player": "Georges Mikautadze",
        "clubSlug": "villarreal",
        "goals": 18,
        "assists": 5,
        "value": 23,
        "clubName": "Villarreal",
        "clubNameTh": "บียาร์เรอัล",
        "color": "#E5B800"
      }
    ]
  },
  "calendarTable": [
    {
      "rank": 1,
      "slug": "barcelona",
      "name": "Barcelona",
      "nameTh": "บาร์เซโลนา",
      "shortName": "BAR",
      "color": "#A50044",
      "span": "full",
      "mp": 38,
      "w": 33,
      "d": 0,
      "l": 5,
      "gf": 115,
      "ga": 34,
      "gd": 81,
      "pts": 99,
      "ppg": 2.61,
      "cs": 15,
      "home": {
        "mp": 20,
        "w": 19,
        "d": 0,
        "l": 1,
        "gf": 65,
        "ga": 16,
        "pts": 57,
        "cs": 9,
        "ppg": 2.85
      },
      "away": {
        "mp": 18,
        "w": 14,
        "d": 0,
        "l": 4,
        "gf": 50,
        "ga": 18,
        "pts": 42,
        "cs": 6,
        "ppg": 2.33
      }
    },
    {
      "rank": 2,
      "slug": "real-madrid",
      "name": "Real Madrid",
      "nameTh": "เรอัล มาดริด",
      "shortName": "RMA",
      "color": "#D4A017",
      "span": "full",
      "mp": 38,
      "w": 28,
      "d": 3,
      "l": 7,
      "gf": 88,
      "ga": 33,
      "gd": 55,
      "pts": 87,
      "ppg": 2.29,
      "cs": 13,
      "home": {
        "mp": 19,
        "w": 16,
        "d": 1,
        "l": 2,
        "gf": 54,
        "ga": 17,
        "pts": 49,
        "cs": 5,
        "ppg": 2.58
      },
      "away": {
        "mp": 19,
        "w": 12,
        "d": 2,
        "l": 5,
        "gf": 34,
        "ga": 16,
        "pts": 38,
        "cs": 8,
        "ppg": 2.0
      }
    },
    {
      "rank": 3,
      "slug": "atletico-madrid",
      "name": "Atlético Madrid",
      "nameTh": "อัตเลติโก มาดริด",
      "shortName": "ATM",
      "color": "#CB3524",
      "span": "full",
      "mp": 38,
      "w": 22,
      "d": 4,
      "l": 12,
      "gf": 68,
      "ga": 50,
      "gd": 18,
      "pts": 70,
      "ppg": 1.84,
      "cs": 15,
      "home": {
        "mp": 18,
        "w": 11,
        "d": 2,
        "l": 5,
        "gf": 36,
        "ga": 23,
        "pts": 35,
        "cs": 7,
        "ppg": 1.94
      },
      "away": {
        "mp": 20,
        "w": 11,
        "d": 2,
        "l": 7,
        "gf": 32,
        "ga": 27,
        "pts": 35,
        "cs": 8,
        "ppg": 1.75
      }
    },
    {
      "rank": 4,
      "slug": "villarreal",
      "name": "Villarreal",
      "nameTh": "บียาร์เรอัล",
      "shortName": "VIL",
      "color": "#E5B800",
      "span": "full",
      "mp": 39,
      "w": 19,
      "d": 7,
      "l": 13,
      "gf": 70,
      "ga": 52,
      "gd": 18,
      "pts": 64,
      "ppg": 1.64,
      "cs": 4,
      "home": {
        "mp": 18,
        "w": 12,
        "d": 1,
        "l": 5,
        "gf": 41,
        "ga": 21,
        "pts": 37,
        "cs": 3,
        "ppg": 2.06
      },
      "away": {
        "mp": 21,
        "w": 7,
        "d": 6,
        "l": 8,
        "gf": 29,
        "ga": 31,
        "pts": 27,
        "cs": 1,
        "ppg": 1.29
      }
    },
    {
      "rank": 5,
      "slug": "real-betis",
      "name": "Real Betis",
      "nameTh": "เรอัล เบติส",
      "shortName": "BET",
      "color": "#00954C",
      "span": "full",
      "mp": 38,
      "w": 17,
      "d": 12,
      "l": 9,
      "gf": 59,
      "ga": 54,
      "gd": 5,
      "pts": 63,
      "ppg": 1.66,
      "cs": 10,
      "home": {
        "mp": 18,
        "w": 10,
        "d": 6,
        "l": 2,
        "gf": 29,
        "ga": 18,
        "pts": 36,
        "cs": 6,
        "ppg": 2.0
      },
      "away": {
        "mp": 20,
        "w": 7,
        "d": 6,
        "l": 7,
        "gf": 30,
        "ga": 36,
        "pts": 27,
        "cs": 4,
        "ppg": 1.35
      }
    },
    {
      "rank": 6,
      "slug": "real-sociedad",
      "name": "Real Sociedad",
      "nameTh": "เรอัล โซเซียดาด",
      "shortName": "RSO",
      "color": "#0067B1",
      "span": "full",
      "mp": 39,
      "w": 15,
      "d": 9,
      "l": 15,
      "gf": 66,
      "ga": 73,
      "gd": -7,
      "pts": 54,
      "ppg": 1.38,
      "cs": 5,
      "home": {
        "mp": 20,
        "w": 10,
        "d": 5,
        "l": 5,
        "gf": 37,
        "ga": 33,
        "pts": 35,
        "cs": 4,
        "ppg": 1.75
      },
      "away": {
        "mp": 19,
        "w": 5,
        "d": 4,
        "l": 10,
        "gf": 29,
        "ga": 40,
        "pts": 19,
        "cs": 1,
        "ppg": 1.0
      }
    },
    {
      "rank": 7,
      "slug": "rayo-vallecano",
      "name": "Rayo Vallecano",
      "nameTh": "ราโย บาเยกาโน",
      "shortName": "RAY",
      "color": "#E53027",
      "span": "full",
      "mp": 38,
      "w": 14,
      "d": 11,
      "l": 13,
      "gf": 49,
      "ga": 56,
      "gd": -7,
      "pts": 53,
      "ppg": 1.39,
      "cs": 8,
      "home": {
        "mp": 21,
        "w": 11,
        "d": 6,
        "l": 4,
        "gf": 34,
        "ga": 27,
        "pts": 39,
        "cs": 6,
        "ppg": 1.86
      },
      "away": {
        "mp": 17,
        "w": 3,
        "d": 5,
        "l": 9,
        "gf": 15,
        "ga": 29,
        "pts": 14,
        "cs": 2,
        "ppg": 0.82
      }
    },
    {
      "rank": 8,
      "slug": "sevilla",
      "name": "Sevilla",
      "nameTh": "เซบียา",
      "shortName": "SEV",
      "color": "#D8121A",
      "span": "full",
      "mp": 38,
      "w": 14,
      "d": 10,
      "l": 14,
      "gf": 54,
      "ga": 57,
      "gd": -3,
      "pts": 52,
      "ppg": 1.37,
      "cs": 8,
      "home": {
        "mp": 20,
        "w": 9,
        "d": 5,
        "l": 6,
        "gf": 28,
        "ga": 22,
        "pts": 32,
        "cs": 5,
        "ppg": 1.6
      },
      "away": {
        "mp": 18,
        "w": 5,
        "d": 5,
        "l": 8,
        "gf": 26,
        "ga": 35,
        "pts": 20,
        "cs": 3,
        "ppg": 1.11
      }
    },
    {
      "rank": 9,
      "slug": "valencia",
      "name": "Valencia",
      "nameTh": "บาเลนเซีย",
      "shortName": "VAL",
      "color": "#EE5D1A",
      "span": "full",
      "mp": 38,
      "w": 14,
      "d": 8,
      "l": 16,
      "gf": 45,
      "ga": 54,
      "gd": -9,
      "pts": 50,
      "ppg": 1.32,
      "cs": 11,
      "home": {
        "mp": 19,
        "w": 5,
        "d": 5,
        "l": 9,
        "gf": 20,
        "ga": 32,
        "pts": 20,
        "cs": 3,
        "ppg": 1.05
      },
      "away": {
        "mp": 19,
        "w": 9,
        "d": 3,
        "l": 7,
        "gf": 25,
        "ga": 22,
        "pts": 30,
        "cs": 8,
        "ppg": 1.58
      }
    },
    {
      "rank": 10,
      "slug": "athletic-club",
      "name": "Athletic Club",
      "nameTh": "อาธเลติก บิลเบา",
      "shortName": "ATH",
      "color": "#EE2523",
      "span": "full",
      "mp": 37,
      "w": 13,
      "d": 10,
      "l": 14,
      "gf": 55,
      "ga": 52,
      "gd": 3,
      "pts": 49,
      "ppg": 1.32,
      "cs": 7,
      "home": {
        "mp": 18,
        "w": 8,
        "d": 5,
        "l": 5,
        "gf": 26,
        "ga": 18,
        "pts": 29,
        "cs": 4,
        "ppg": 1.61
      },
      "away": {
        "mp": 19,
        "w": 5,
        "d": 5,
        "l": 9,
        "gf": 29,
        "ga": 34,
        "pts": 20,
        "cs": 3,
        "ppg": 1.05
      }
    },
    {
      "rank": 11,
      "slug": "alaves",
      "name": "Deportivo Alavés",
      "nameTh": "เดปอร์ติโบ อาลาเบส",
      "shortName": "ALA",
      "color": "#005CA9",
      "span": "full",
      "mp": 38,
      "w": 12,
      "d": 13,
      "l": 13,
      "gf": 57,
      "ga": 60,
      "gd": -3,
      "pts": 49,
      "ppg": 1.29,
      "cs": 7,
      "home": {
        "mp": 19,
        "w": 8,
        "d": 6,
        "l": 5,
        "gf": 32,
        "ga": 25,
        "pts": 30,
        "cs": 4,
        "ppg": 1.58
      },
      "away": {
        "mp": 19,
        "w": 4,
        "d": 7,
        "l": 8,
        "gf": 25,
        "ga": 35,
        "pts": 19,
        "cs": 3,
        "ppg": 1.0
      }
    },
    {
      "rank": 12,
      "slug": "getafe",
      "name": "Getafe",
      "nameTh": "เคตาเฟ",
      "shortName": "GET",
      "color": "#005999",
      "span": "full",
      "mp": 38,
      "w": 13,
      "d": 8,
      "l": 17,
      "gf": 28,
      "ga": 42,
      "gd": -14,
      "pts": 47,
      "ppg": 1.24,
      "cs": 12,
      "home": {
        "mp": 20,
        "w": 9,
        "d": 4,
        "l": 7,
        "gf": 20,
        "ga": 20,
        "pts": 31,
        "cs": 7,
        "ppg": 1.55
      },
      "away": {
        "mp": 18,
        "w": 4,
        "d": 4,
        "l": 10,
        "gf": 8,
        "ga": 22,
        "pts": 16,
        "cs": 5,
        "ppg": 0.89
      }
    },
    {
      "rank": 13,
      "slug": "celta-vigo",
      "name": "Celta Vigo",
      "nameTh": "เซลตา บีโก",
      "shortName": "CEL",
      "color": "#5CA8DB",
      "span": "full",
      "mp": 38,
      "w": 11,
      "d": 12,
      "l": 15,
      "gf": 47,
      "ga": 50,
      "gd": -3,
      "pts": 45,
      "ppg": 1.18,
      "cs": 12,
      "home": {
        "mp": 19,
        "w": 7,
        "d": 3,
        "l": 9,
        "gf": 30,
        "ga": 26,
        "pts": 24,
        "cs": 6,
        "ppg": 1.26
      },
      "away": {
        "mp": 19,
        "w": 4,
        "d": 9,
        "l": 6,
        "gf": 17,
        "ga": 24,
        "pts": 21,
        "cs": 6,
        "ppg": 1.11
      }
    },
    {
      "rank": 14,
      "slug": "levante",
      "name": "Levante",
      "nameTh": "เลบันเต",
      "shortName": "LEV",
      "color": "#004B8D",
      "span": "full",
      "mp": 39,
      "w": 11,
      "d": 12,
      "l": 16,
      "gf": 52,
      "ga": 63,
      "gd": -11,
      "pts": 45,
      "ppg": 1.15,
      "cs": 10,
      "home": {
        "mp": 20,
        "w": 9,
        "d": 6,
        "l": 5,
        "gf": 37,
        "ga": 30,
        "pts": 33,
        "cs": 5,
        "ppg": 1.65
      },
      "away": {
        "mp": 19,
        "w": 2,
        "d": 6,
        "l": 11,
        "gf": 15,
        "ga": 33,
        "pts": 12,
        "cs": 5,
        "ppg": 0.63
      }
    },
    {
      "rank": 15,
      "slug": "osasuna",
      "name": "CA Osasuna",
      "nameTh": "โอซาซูนา",
      "shortName": "OSA",
      "color": "#D91E36",
      "span": "full",
      "mp": 38,
      "w": 11,
      "d": 10,
      "l": 17,
      "gf": 44,
      "ga": 62,
      "gd": -18,
      "pts": 43,
      "ppg": 1.13,
      "cs": 7,
      "home": {
        "mp": 20,
        "w": 8,
        "d": 7,
        "l": 5,
        "gf": 26,
        "ga": 23,
        "pts": 31,
        "cs": 6,
        "ppg": 1.55
      },
      "away": {
        "mp": 18,
        "w": 3,
        "d": 3,
        "l": 12,
        "gf": 18,
        "ga": 39,
        "pts": 12,
        "cs": 1,
        "ppg": 0.67
      }
    },
    {
      "rank": 16,
      "slug": "espanyol",
      "name": "Espanyol",
      "nameTh": "เอสปันญอล",
      "shortName": "ESP",
      "color": "#007FC8",
      "span": "full",
      "mp": 38,
      "w": 7,
      "d": 13,
      "l": 18,
      "gf": 40,
      "ga": 55,
      "gd": -15,
      "pts": 34,
      "ppg": 0.89,
      "cs": 10,
      "home": {
        "mp": 18,
        "w": 2,
        "d": 8,
        "l": 8,
        "gf": 15,
        "ga": 22,
        "pts": 14,
        "cs": 5,
        "ppg": 0.78
      },
      "away": {
        "mp": 20,
        "w": 5,
        "d": 5,
        "l": 10,
        "gf": 25,
        "ga": 33,
        "pts": 20,
        "cs": 5,
        "ppg": 1.0
      }
    },
    {
      "rank": 17,
      "slug": "elche",
      "name": "Elche",
      "nameTh": "เอลเช",
      "shortName": "ELC",
      "color": "#009444",
      "span": "full",
      "mp": 38,
      "w": 7,
      "d": 12,
      "l": 19,
      "gf": 43,
      "ga": 65,
      "gd": -22,
      "pts": 33,
      "ppg": 0.87,
      "cs": 7,
      "home": {
        "mp": 18,
        "w": 4,
        "d": 6,
        "l": 8,
        "gf": 20,
        "ga": 31,
        "pts": 18,
        "cs": 5,
        "ppg": 1.0
      },
      "away": {
        "mp": 20,
        "w": 3,
        "d": 6,
        "l": 11,
        "gf": 23,
        "ga": 34,
        "pts": 15,
        "cs": 2,
        "ppg": 0.75
      }
    },
    {
      "rank": 18,
      "slug": "girona",
      "name": "Girona",
      "nameTh": "คิโรนา",
      "shortName": "GIR",
      "color": "#CD2534",
      "span": "2025-2026",
      "mp": 21,
      "w": 6,
      "d": 8,
      "l": 7,
      "gf": 24,
      "ga": 22,
      "gd": 2,
      "pts": 26,
      "ppg": 1.24,
      "cs": 4,
      "home": {
        "mp": 10,
        "w": 4,
        "d": 3,
        "l": 3,
        "gf": 13,
        "ga": 10,
        "pts": 15,
        "cs": 3,
        "ppg": 1.5
      },
      "away": {
        "mp": 11,
        "w": 2,
        "d": 5,
        "l": 4,
        "gf": 11,
        "ga": 12,
        "pts": 11,
        "cs": 1,
        "ppg": 1.0
      }
    },
    {
      "rank": 19,
      "slug": "mallorca",
      "name": "Mallorca",
      "nameTh": "มายอร์กา",
      "shortName": "MLL",
      "color": "#E20613",
      "span": "2025-2026",
      "mp": 21,
      "w": 7,
      "d": 3,
      "l": 11,
      "gf": 28,
      "ga": 33,
      "gd": -5,
      "pts": 24,
      "ppg": 1.14,
      "cs": 3,
      "home": {
        "mp": 11,
        "w": 6,
        "d": 2,
        "l": 3,
        "gf": 21,
        "ga": 12,
        "pts": 20,
        "cs": 2,
        "ppg": 1.82
      },
      "away": {
        "mp": 10,
        "w": 1,
        "d": 1,
        "l": 8,
        "gf": 7,
        "ga": 21,
        "pts": 4,
        "cs": 1,
        "ppg": 0.4
      }
    },
    {
      "rank": 20,
      "slug": "racing-santander",
      "name": "Racing Santander",
      "nameTh": "ราซิง ซานตันเดร์",
      "shortName": "RAC",
      "color": "#00853F",
      "span": "2026-2027",
      "mp": 17,
      "w": 6,
      "d": 3,
      "l": 8,
      "gf": 25,
      "ga": 40,
      "gd": -15,
      "pts": 21,
      "ppg": 1.24,
      "cs": 0,
      "home": {
        "mp": 8,
        "w": 4,
        "d": 2,
        "l": 2,
        "gf": 15,
        "ga": 15,
        "pts": 14,
        "cs": 0,
        "ppg": 1.75
      },
      "away": {
        "mp": 9,
        "w": 2,
        "d": 1,
        "l": 6,
        "gf": 10,
        "ga": 25,
        "pts": 7,
        "cs": 0,
        "ppg": 0.78
      }
    },
    {
      "rank": 21,
      "slug": "deportivo-la-coruna",
      "name": "Deportivo La Coruña",
      "nameTh": "เดปอร์ติโบ ลา กอรุนญา",
      "shortName": "DEP",
      "color": "#0057B8",
      "span": "2026-2027",
      "mp": 17,
      "w": 4,
      "d": 7,
      "l": 6,
      "gf": 20,
      "ga": 27,
      "gd": -7,
      "pts": 19,
      "ppg": 1.12,
      "cs": 1,
      "home": {
        "mp": 9,
        "w": 2,
        "d": 4,
        "l": 3,
        "gf": 10,
        "ga": 15,
        "pts": 10,
        "cs": 0,
        "ppg": 1.11
      },
      "away": {
        "mp": 8,
        "w": 2,
        "d": 3,
        "l": 3,
        "gf": 10,
        "ga": 12,
        "pts": 9,
        "cs": 1,
        "ppg": 1.13
      }
    },
    {
      "rank": 22,
      "slug": "real-oviedo",
      "name": "Real Oviedo",
      "nameTh": "เรอัล โอเบียโด",
      "shortName": "OVI",
      "color": "#004F9F",
      "span": "2025-2026",
      "mp": 21,
      "w": 4,
      "d": 6,
      "l": 11,
      "gf": 19,
      "ga": 34,
      "gd": -15,
      "pts": 18,
      "ppg": 0.86,
      "cs": 5,
      "home": {
        "mp": 10,
        "w": 3,
        "d": 3,
        "l": 4,
        "gf": 7,
        "ga": 8,
        "pts": 12,
        "cs": 4,
        "ppg": 1.2
      },
      "away": {
        "mp": 11,
        "w": 1,
        "d": 3,
        "l": 7,
        "gf": 12,
        "ga": 26,
        "pts": 6,
        "cs": 1,
        "ppg": 0.55
      }
    },
    {
      "rank": 23,
      "slug": "malaga",
      "name": "Málaga",
      "nameTh": "มาลากา",
      "shortName": "MAL",
      "color": "#009ADE",
      "span": "2026-2027",
      "mp": 17,
      "w": 0,
      "d": 5,
      "l": 12,
      "gf": 15,
      "ga": 43,
      "gd": -28,
      "pts": 5,
      "ppg": 0.29,
      "cs": 1,
      "home": {
        "mp": 8,
        "w": 0,
        "d": 3,
        "l": 5,
        "gf": 9,
        "ga": 22,
        "pts": 3,
        "cs": 1,
        "ppg": 0.38
      },
      "away": {
        "mp": 9,
        "w": 0,
        "d": 2,
        "l": 7,
        "gf": 6,
        "ga": 21,
        "pts": 2,
        "cs": 0,
        "ppg": 0.22
      }
    }
  ],
  "teamCarriers": [
    {
      "rank": 1,
      "player": "Vedat Muriqi",
      "clubSlug": "mallorca",
      "ga": 15,
      "teamGoals": 28,
      "sharePct": 53.57,
      "clubName": "Mallorca",
      "clubNameTh": "มายอร์กา",
      "color": "#E20613"
    },
    {
      "rank": 2,
      "player": "Yassir Zabiri",
      "clubSlug": "racing-santander",
      "ga": 13,
      "teamGoals": 25,
      "sharePct": 52.0,
      "clubName": "Racing Santander",
      "clubNameTh": "ราซิง ซานตันเดร์",
      "color": "#00853F"
    },
    {
      "rank": 3,
      "player": "Ante Budimir",
      "clubSlug": "osasuna",
      "ga": 21,
      "teamGoals": 44,
      "sharePct": 47.73,
      "clubName": "CA Osasuna",
      "clubNameTh": "โอซาซูนา",
      "color": "#D91E36"
    },
    {
      "rank": 4,
      "player": "Toni Martínez",
      "clubSlug": "alaves",
      "ga": 20,
      "teamGoals": 57,
      "sharePct": 35.09,
      "clubName": "Deportivo Alavés",
      "clubNameTh": "เดปอร์ติโบ อาลาเบส",
      "color": "#005CA9"
    },
    {
      "rank": 5,
      "player": "Roberto Férnandez",
      "clubSlug": "espanyol",
      "ga": 14,
      "teamGoals": 40,
      "sharePct": 35.0,
      "clubName": "Espanyol",
      "clubNameTh": "เอสปันญอล",
      "color": "#007FC8"
    }
  ],
  "highlights": {
    "bestAttack": {
      "slug": "barcelona",
      "name": "Barcelona",
      "nameTh": "บาร์เซโลนา",
      "color": "#A50044",
      "gf": 115,
      "mp": 38,
      "perMatch": 3.03
    },
    "bestDefense": {
      "slug": "real-madrid",
      "name": "Real Madrid",
      "nameTh": "เรอัล มาดริด",
      "color": "#D4A017",
      "ga": 33,
      "mp": 38,
      "perMatch": 0.87
    },
    "mostCleanSheets": {
      "cleanSheets": 15,
      "clubs": [
        {
          "slug": "barcelona",
          "name": "Barcelona",
          "nameTh": "บาร์เซโลนา",
          "color": "#A50044",
          "mp": 38,
          "pct": 39.47
        },
        {
          "slug": "atletico-madrid",
          "name": "Atlético Madrid",
          "nameTh": "อัตเลติโก มาดริด",
          "color": "#CB3524",
          "mp": 38,
          "pct": 39.47
        }
      ]
    },
    "bestHome": {
      "slug": "barcelona",
      "name": "Barcelona",
      "nameTh": "บาร์เซโลนา",
      "color": "#A50044",
      "mp": 20,
      "w": 19,
      "d": 0,
      "l": 1,
      "gf": 65,
      "ga": 16,
      "pts": 57,
      "cs": 9,
      "ppg": 2.85
    },
    "bestAway": {
      "slug": "barcelona",
      "name": "Barcelona",
      "nameTh": "บาร์เซโลนา",
      "color": "#A50044",
      "mp": 18,
      "w": 14,
      "d": 0,
      "l": 4,
      "gf": 50,
      "ga": 18,
      "pts": 42,
      "cs": 6,
      "ppg": 2.33
    },
    "longestWinStreak": {
      "slug": "barcelona",
      "name": "Barcelona",
      "nameTh": "บาร์เซโลนา",
      "color": "#A50044",
      "length": 11,
      "fromDate": "2026-02-22",
      "toDate": "2026-05-10",
      "zeroDrawsMp": 38
    },
    "roadAnomaly": {
      "slug": "valencia",
      "name": "Valencia",
      "nameTh": "บาเลนเซีย",
      "color": "#EE5D1A",
      "awayPts": 30,
      "awayRecord": "9-3-7",
      "homePts": 20,
      "homeRecord": "5-5-9"
    },
    "highestScoringMatches": [
      {
        "id": "d528e8fe",
        "date": "2026-12-06",
        "season": "2026-2027",
        "matchweek": 15,
        "homeSlug": "atletico-madrid",
        "homeName": "Atlético Madrid",
        "homeNameTh": "อัตเลติโก มาดริด",
        "awaySlug": "real-betis",
        "awayName": "Real Betis",
        "awayNameTh": "เรอัล เบติส",
        "homeGoals": 5,
        "awayGoals": 6,
        "totalGoals": 11,
        "margin": 1,
        "hasDetail": true
      },
      {
        "id": "b162601b",
        "date": "2026-09-16",
        "season": "2026-2027",
        "matchweek": 6,
        "homeSlug": "barcelona",
        "homeName": "Barcelona",
        "homeNameTh": "บาร์เซโลนา",
        "awaySlug": "racing-santander",
        "awayName": "Racing Santander",
        "awayNameTh": "ราซิง ซานตันเดร์",
        "homeGoals": 7,
        "awayGoals": 2,
        "totalGoals": 9,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "6342e9de",
        "date": "2026-10-31",
        "season": "2026-2027",
        "matchweek": 11,
        "homeSlug": "barcelona",
        "homeName": "Barcelona",
        "homeNameTh": "บาร์เซโลนา",
        "awaySlug": "alaves",
        "awayName": "Deportivo Alavés",
        "awayNameTh": "เดปอร์ติโบ อาลาเบส",
        "homeGoals": 6,
        "awayGoals": 1,
        "totalGoals": 7,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "10a8e8bc",
        "date": "2026-12-07",
        "season": "2026-2027",
        "matchweek": 15,
        "homeSlug": "sevilla",
        "homeName": "Sevilla",
        "homeNameTh": "เซบียา",
        "awaySlug": "malaga",
        "awayName": "Málaga",
        "awayNameTh": "มาลากา",
        "homeGoals": 6,
        "awayGoals": 1,
        "totalGoals": 7,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "20252026-mw28-bar-sev-277",
        "date": "2026-03-15",
        "season": "2025-2026",
        "matchweek": 28,
        "homeSlug": "barcelona",
        "homeName": "Barcelona",
        "homeNameTh": "บาร์เซโลนา",
        "awaySlug": "sevilla",
        "awayName": "Sevilla",
        "awayNameTh": "เซบียา",
        "homeGoals": 5,
        "awayGoals": 2,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": false
      },
      {
        "id": "1947fd8d",
        "date": "2026-08-29",
        "season": "2026-2027",
        "matchweek": 3,
        "homeSlug": "levante",
        "homeName": "Levante",
        "homeNameTh": "เลบันเต",
        "awaySlug": "real-betis",
        "awayName": "Real Betis",
        "awayNameTh": "เรอัล เบติส",
        "homeGoals": 5,
        "awayGoals": 2,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": true
      },
      {
        "id": "d5facc1a",
        "date": "2026-08-31",
        "season": "2026-2027",
        "matchweek": 3,
        "homeSlug": "barcelona",
        "homeName": "Barcelona",
        "homeNameTh": "บาร์เซโลนา",
        "awaySlug": "rayo-vallecano",
        "awayName": "Rayo Vallecano",
        "awayNameTh": "ราโย บาเยกาโน",
        "homeGoals": 5,
        "awayGoals": 2,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": true
      },
      {
        "id": "88a5423d",
        "date": "2026-09-06",
        "season": "2026-2027",
        "matchweek": 4,
        "homeSlug": "alaves",
        "homeName": "Deportivo Alavés",
        "homeNameTh": "เดปอร์ติโบ อาลาเบส",
        "awaySlug": "osasuna",
        "awayName": "CA Osasuna",
        "awayNameTh": "โอซาซูนา",
        "homeGoals": 5,
        "awayGoals": 2,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": true
      },
      {
        "id": "3b1bd6af",
        "date": "2026-10-11",
        "season": "2026-2027",
        "matchweek": 8,
        "homeSlug": "real-betis",
        "homeName": "Real Betis",
        "homeNameTh": "เรอัล เบติส",
        "awaySlug": "osasuna",
        "awayName": "CA Osasuna",
        "awayNameTh": "โอซาซูนา",
        "homeGoals": 5,
        "awayGoals": 2,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": true
      },
      {
        "id": "44e65664",
        "date": "2026-10-17",
        "season": "2026-2027",
        "matchweek": 9,
        "homeSlug": "real-betis",
        "homeName": "Real Betis",
        "homeNameTh": "เรอัล เบติส",
        "awaySlug": "barcelona",
        "awayName": "Barcelona",
        "awayNameTh": "บาร์เซโลนา",
        "homeGoals": 2,
        "awayGoals": 5,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": true
      },
      {
        "id": "271ecfd9",
        "date": "2026-10-18",
        "season": "2026-2027",
        "matchweek": 9,
        "homeSlug": "malaga",
        "homeName": "Málaga",
        "homeNameTh": "มาลากา",
        "awaySlug": "real-sociedad",
        "awayName": "Real Sociedad",
        "awayNameTh": "เรอัล โซเซียดาด",
        "homeGoals": 2,
        "awayGoals": 5,
        "totalGoals": 7,
        "margin": 3,
        "hasDetail": true
      },
      {
        "id": "20252026-mw29-cel-ala-288",
        "date": "2026-03-22",
        "season": "2025-2026",
        "matchweek": 29,
        "homeSlug": "celta-vigo",
        "homeName": "Celta Vigo",
        "homeNameTh": "เซลตา บีโก",
        "awaySlug": "alaves",
        "awayName": "Deportivo Alavés",
        "awayNameTh": "เดปอร์ติโบ อาลาเบส",
        "homeGoals": 3,
        "awayGoals": 4,
        "totalGoals": 7,
        "margin": 1,
        "hasDetail": false
      },
      {
        "id": "20252026-mw37-rea-val-366",
        "date": "2026-05-17",
        "season": "2025-2026",
        "matchweek": 37,
        "homeSlug": "real-sociedad",
        "homeName": "Real Sociedad",
        "homeNameTh": "เรอัล โซเซียดาด",
        "awaySlug": "valencia",
        "awayName": "Valencia",
        "awayNameTh": "บาเลนเซีย",
        "homeGoals": 3,
        "awayGoals": 4,
        "totalGoals": 7,
        "margin": 1,
        "hasDetail": false
      },
      {
        "id": "941d5ffa",
        "date": "2026-11-28",
        "season": "2026-2027",
        "matchweek": 14,
        "homeSlug": "malaga",
        "homeName": "Málaga",
        "homeNameTh": "มาลากา",
        "awaySlug": "athletic-club",
        "awayName": "Athletic Club",
        "awayNameTh": "อาธเลติก บิลเบา",
        "homeGoals": 3,
        "awayGoals": 4,
        "totalGoals": 7,
        "margin": 1,
        "hasDetail": true
      }
    ],
    "biggestWins": [
      {
        "id": "20262027-mw16-mal-bar-156",
        "date": "2026-12-12",
        "season": "2026-2027",
        "matchweek": 16,
        "homeSlug": "malaga",
        "homeName": "Málaga",
        "homeNameTh": "มาลากา",
        "awaySlug": "barcelona",
        "awayName": "Barcelona",
        "awayNameTh": "บาร์เซโลนา",
        "homeGoals": 0,
        "awayGoals": 6,
        "totalGoals": 6,
        "margin": 6,
        "hasDetail": true
      },
      {
        "id": "b162601b",
        "date": "2026-09-16",
        "season": "2026-2027",
        "matchweek": 6,
        "homeSlug": "barcelona",
        "homeName": "Barcelona",
        "homeNameTh": "บาร์เซโลนา",
        "awaySlug": "racing-santander",
        "awayName": "Racing Santander",
        "awayNameTh": "ราซิง ซานตันเดร์",
        "homeGoals": 7,
        "awayGoals": 2,
        "totalGoals": 9,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "6342e9de",
        "date": "2026-10-31",
        "season": "2026-2027",
        "matchweek": 11,
        "homeSlug": "barcelona",
        "homeName": "Barcelona",
        "homeNameTh": "บาร์เซโลนา",
        "awaySlug": "alaves",
        "awayName": "Deportivo Alavés",
        "awayNameTh": "เดปอร์ติโบ อาลาเบส",
        "homeGoals": 6,
        "awayGoals": 1,
        "totalGoals": 7,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "10a8e8bc",
        "date": "2026-12-07",
        "season": "2026-2027",
        "matchweek": 15,
        "homeSlug": "sevilla",
        "homeName": "Sevilla",
        "homeNameTh": "เซบียา",
        "awaySlug": "malaga",
        "awayName": "Málaga",
        "awayNameTh": "มาลากา",
        "homeGoals": 6,
        "awayGoals": 1,
        "totalGoals": 7,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "00d43aed",
        "date": "2026-08-23",
        "season": "2026-2027",
        "matchweek": 2,
        "homeSlug": "elche",
        "homeName": "Elche",
        "homeNameTh": "เอลเช",
        "awaySlug": "barcelona",
        "awayName": "Barcelona",
        "awayNameTh": "บาร์เซโลนา",
        "homeGoals": 0,
        "awayGoals": 5,
        "totalGoals": 5,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "3edc91ee",
        "date": "2026-09-06",
        "season": "2026-2027",
        "matchweek": 4,
        "homeSlug": "valencia",
        "homeName": "Valencia",
        "homeNameTh": "บาเลนเซีย",
        "awaySlug": "barcelona",
        "awayName": "Barcelona",
        "awayNameTh": "บาร์เซโลนา",
        "homeGoals": 0,
        "awayGoals": 5,
        "totalGoals": 5,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "f38b6333",
        "date": "2026-09-19",
        "season": "2026-2027",
        "matchweek": 7,
        "homeSlug": "celta-vigo",
        "homeName": "Celta Vigo",
        "homeNameTh": "เซลตา บีโก",
        "awaySlug": "racing-santander",
        "awayName": "Racing Santander",
        "awayNameTh": "ราซิง ซานตันเดร์",
        "homeGoals": 5,
        "awayGoals": 0,
        "totalGoals": 5,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "9092ee96",
        "date": "2026-12-09",
        "season": "2026-2027",
        "matchweek": 8,
        "homeSlug": "rayo-vallecano",
        "homeName": "Rayo Vallecano",
        "homeNameTh": "ราโย บาเยกาโน",
        "awaySlug": "athletic-club",
        "awayName": "Athletic Club",
        "awayNameTh": "อาธเลติก บิลเบา",
        "homeGoals": 0,
        "awayGoals": 5,
        "totalGoals": 5,
        "margin": 5,
        "hasDetail": true
      },
      {
        "id": "20262027-mw16-rma-osa-161",
        "date": "2026-12-13",
        "season": "2026-2027",
        "matchweek": 16,
        "homeSlug": "real-madrid",
        "homeName": "Real Madrid",
        "homeNameTh": "เรอัล มาดริด",
        "awaySlug": "osasuna",
        "awayName": "CA Osasuna",
        "awayNameTh": "โอซาซูนา",
        "homeGoals": 5,
        "awayGoals": 0,
        "totalGoals": 5,
        "margin": 5,
        "hasDetail": true
      }
    ]
  },
  "sources": [
    {
      "id": "statmuse-goals",
      "labelEn": "StatMuse — La Liga 2026 Calendar-Year Goals",
      "labelTh": "StatMuse — ดาวซัลโวลาลีกาปีปฏิทิน 2026",
      "url": "https://www.statmuse.com/fc/ask/most-goals-in-calendar-year-2026?l=laliga"
    },
    {
      "id": "statmuse-assists",
      "labelEn": "StatMuse — La Liga 2026 Calendar-Year Assists",
      "labelTh": "StatMuse — แอสซิสต์ลาลีกาปีปฏิทิน 2026",
      "url": "https://www.statmuse.com/fc/ask?l=laliga&q=most+assists+since+1%2F1%2F2026"
    },
    {
      "id": "statmuse-ga",
      "labelEn": "StatMuse — La Liga 2026 Calendar-Year G+A",
      "labelTh": "StatMuse — ประตู+แอสซิสต์ลาลีกาปีปฏิทิน 2026",
      "url": "https://www.statmuse.com/fc/ask/most-goals-and-assists-calendar-year-2026?l=laliga"
    },
    {
      "id": "eurostandings",
      "labelEn": "EuroStandings — La Liga 2026 Calendar-Year Table",
      "labelTh": "EuroStandings — ตารางคะแนนลาลีกาปีปฏิทิน 2026",
      "url": "https://www.eurostandings.com/la-liga/table/calendar-year/2026"
    },
    {
      "id": "si",
      "labelEn": "Sports Illustrated — La Liga 2026 Calendar-Year Standings & Scorers",
      "labelTh": "Sports Illustrated — สรุปตารางและดาวซัลโวลาลีกาปี 2026",
      "url": "https://www.si.com/soccer/la-liga-2026-calendar-year-standings-barcelona-smash-real-madrid"
    },
    {
      "id": "cadena-ser",
      "labelEn": "Cadena SER — El 2026 de LaLiga en cifras",
      "labelTh": "Cadena SER — ตัวเลขลาลีกาปี 2026",
      "url": "https://cadenaser.com/nacional/2026/12/27/el-2026-de-laliga-en-cifras-los-99-puntos-del-barca-el-real-madrid-menos-goleado-y-un-valencia-que-gana-mas-a-domicilio-cadena-ser/"
    },
    {
      "id": "sofascore",
      "labelEn": "SofaScore — 2026 LaLiga Team of the Year",
      "labelTh": "SofaScore — ทีมยอดเยี่ยมลาลีกาปี 2026",
      "url": "https://www.sofascore.com/news/real-madrid-and-barcelona-dominate-the-2026-laliga-team-of-the-year"
    }
  ]
} as const;
