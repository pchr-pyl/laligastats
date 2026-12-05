# -*- coding: utf-8 -*-
"""Canonical configuration and helpers for the La Liga Stats data pipeline."""
from __future__ import annotations

import json
import os
import re
import tempfile
import time
import unicodedata
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
RAW_HTML_DIR = DATA_DIR / "raw_html"
BUILT_DIR = DATA_DIR / "built"
PUBLIC_DIR = ROOT_DIR / "public"
PUBLIC_DATA_DIR = PUBLIC_DIR / "data"
PUBLIC_LOGOS_DIR = PUBLIC_DIR / "logos"

COVERAGE_FROM = "2014-2015"
LATEST_SEASON = "2026-2027"
ALL_SEASONS = [
    "2014-2015",
    "2015-2016",
    "2016-2017",
    "2017-2018",
    "2018-2019",
    "2019-2020",
    "2020-2021",
    "2021-2022",
    "2022-2023",
    "2023-2024",
    "2024-2025",
    "2025-2026",
    "2026-2027",
]
HISTORICAL_SEASONS = [s for s in ALL_SEASONS if s != LATEST_SEASON]
LEAGUE_NAME = "La Liga"
LEAGUE_NAME_TH = "ลาลีกา สเปน"

FBREF_BASE = "https://fbref.com"
FBREF_LEAGUE_COMP_ID = "12"
FBREF_LEAGUE_URL_TMPL = (
    "https://fbref.com/en/comps/12/{season}/{season}-La-Liga-Stats"
)
FBREF_SCHEDULE_URL_TMPL = (
    "https://fbref.com/en/comps/12/{season}/schedule/{season}-La-Liga-Scores-and-Fixtures"
)
FBREF_KEEPERADV_URL_TMPL = (
    "https://fbref.com/en/comps/12/{season}/keepersadv/{season}-La-Liga-Stats"
)
FBREF_PASSING_URL_TMPL = (
    "https://fbref.com/en/comps/12/{season}/passing/{season}-La-Liga-Stats"
)
FBREF_DEFENSE_URL_TMPL = (
    "https://fbref.com/en/comps/12/{season}/defense/{season}-La-Liga-Stats"
)
FBREF_POSSESSION_URL_TMPL = (
    "https://fbref.com/en/comps/12/{season}/possession/{season}-La-Liga-Stats"
)

OPENFOOTBALL_URL_TMPL = (
    "https://raw.githubusercontent.com/openfootball/football.json/master/{short}/es.1.json"
)
THESPORTSDB_API_BASE = "https://www.thesportsdb.com/api/v1/json/123"
THESPORTSDB_LEAGUE_ID = "4335"  # Spanish La Liga

COMP_ORDER = ["all", "laliga", "copa_del_rey", "supercopa", "europe"]

COMP_MAP: dict[str, dict[str, Any]] = {
    "12": {
        "group": "laliga",
        "name": "La Liga",
        "nameTh": "ลาลีกา",
        "short": "La Liga",
        "fbrefCompId": "12",
    },
    "c569": {
        "group": "copa_del_rey",
        "name": "Copa del Rey",
        "nameTh": "โกปา เดล เรย์",
        "short": "Copa del Rey",
        "fbrefCompId": "c569",
    },
    "c646": {
        "group": "supercopa",
        "name": "Supercopa de España",
        "nameTh": "ซูเปร์โกปา เด เอสปันญา",
        "short": "Supercopa",
        "fbrefCompId": "c646",
    },
    "c8": {
        "group": "europe",
        "name": "UEFA Champions League",
        "nameTh": "ยูฟ่า แชมเปียนส์ ลีก",
        "short": "UCL",
        "fbrefCompId": "c8",
    },
    "c19": {
        "group": "europe",
        "name": "UEFA Europa League",
        "nameTh": "ยูฟ่า ยูโรปา ลีก",
        "short": "UEL",
        "fbrefCompId": "c19",
    },
    "c882": {
        "group": "europe",
        "name": "UEFA Conference League",
        "nameTh": "ยูฟ่า คอนเฟอเรนซ์ ลีก",
        "short": "UECL",
        "fbrefCompId": "c882",
    },
    "c122": {
        "group": "europe",
        "name": "UEFA Super Cup",
        "nameTh": "ยูฟ่า ซูเปอร์คัพ",
        "short": "Super Cup",
        "fbrefCompId": "c122",
    },
    "c719": {
        "group": "europe",
        "name": "FIFA Club World Cup",
        "nameTh": "ฟีฟ่า คลับ เวิลด์ คัพ",
        "short": "CWC",
        "fbrefCompId": "c719",
    },
}

# Explicit alias table mapping normalized Spanish/English club tokens to canonical slugs
CLUB_ALIASES: dict[str, str] = {
    "athletic": "athletic-club",
    "athletic club": "athletic-club",
    "athletic club bilbao": "athletic-club",
    "athletic club de bilbao": "athletic-club",
    "athletic bilbao": "athletic-club",
    "bilbao": "athletic-club",
    "atletico": "atletico-madrid",
    "atletico madrid": "atletico-madrid",
    "atletico de madrid": "atletico-madrid",
    "club atletico de madrid": "atletico-madrid",
    "club atletico madrid": "atletico-madrid",
    "atl madrid": "atletico-madrid",
    "barcelona": "barcelona",
    "barca": "barcelona",
    "fc barcelona": "barcelona",
    "celta": "celta-vigo",
    "rc celta": "celta-vigo",
    "celta vigo": "celta-vigo",
    "celta de vigo": "celta-vigo",
    "rc celta de vigo": "celta-vigo",
    "alaves": "alaves",
    "deportivo alaves": "alaves",
    "deportivo": "deportivo-la-coruna",
    "rc deportivo": "deportivo-la-coruna",
    "rc deportivo la coruna": "deportivo-la-coruna",
    "rc deportivo de la coruna": "deportivo-la-coruna",
    "deportivo la coruna": "deportivo-la-coruna",
    "deportivo de la coruna": "deportivo-la-coruna",
    "deportivo a coruna": "deportivo-la-coruna",
    "dep a coruna": "deportivo-la-coruna",
    "dep la coruna": "deportivo-la-coruna",
    "la coruna": "deportivo-la-coruna",
    "a coruna": "deportivo-la-coruna",
    "elche": "elche",
    "elche cf": "elche",
    "espanyol": "espanyol",
    "rcd espanyol": "espanyol",
    "rcd espanyol de barcelona": "espanyol",
    "espanyol barcelona": "espanyol",
    "getafe": "getafe",
    "getafe cf": "getafe",
    "levante": "levante",
    "levante ud": "levante",
    "malaga": "malaga",
    "malaga cf": "malaga",
    "osasuna": "osasuna",
    "ca osasuna": "osasuna",
    "racing": "racing-santander",
    "real racing": "racing-santander",
    "real racing club": "racing-santander",
    "racing club": "racing-santander",
    "racing sant": "racing-santander",
    "racing santander": "racing-santander",
    "racing de santander": "racing-santander",
    "santander": "racing-santander",
    "rayo": "rayo-vallecano",
    "rayo vallecano": "rayo-vallecano",
    "rayo vallecano de madrid": "rayo-vallecano",
    "betis": "real-betis",
    "real betis": "real-betis",
    "real betis balompie": "real-betis",
    "betis balompie": "real-betis",
    "real madrid": "real-madrid",
    "real madrid cf": "real-madrid",
    "madrid": "real-madrid",
    "sociedad": "real-sociedad",
    "real sociedad": "real-sociedad",
    "real sociedad de futbol": "real-sociedad",
    "sevilla": "sevilla",
    "sevilla fc": "sevilla",
    "valencia": "valencia",
    "valencia cf": "valencia",
    "villarreal": "villarreal",
    "villarreal cf": "villarreal",
    "girona": "girona",
    "girona fc": "girona",
    "mallorca": "mallorca",
    "rcd mallorca": "mallorca",
    "oviedo": "real-oviedo",
    "real oviedo": "real-oviedo",
    "las palmas": "las-palmas",
    "ud las palmas": "las-palmas",
    "leganes": "leganes",
    "cd leganes": "leganes",
    "valladolid": "real-valladolid",
    "real valladolid": "real-valladolid",
    "real valladolid cf": "real-valladolid",
    "granada": "granada",
    "granada cf": "granada",
    "cadiz": "cadiz",
    "cadiz cf": "cadiz",
    "almeria": "almeria",
    "ud almeria": "almeria",
    "eibar": "eibar",
    "sd eibar": "eibar",
    "huesca": "huesca",
    "sd huesca": "huesca",
    "sporting": "sporting-gijon",
    "real sporting": "sporting-gijon",
    "real sporting de gijon": "sporting-gijon",
    "sporting gijon": "sporting-gijon",
    "sporting de gijon": "sporting-gijon",
    "gijon": "sporting-gijon",
    "cordoba": "cordoba",
    "cordoba cf": "cordoba",
}

_STRIP_PHRASES = [
    r"\bde futbol\b",
    r"\bde barcelona\b",
    r"\bde madrid\b",
    r"\bde santander\b",
    r"\bbalompie\b",
    r"\bsad\b",
]
_STRIP_TOKENS = {
    "cf", "cd", "ud", "rcd", "ca", "sd", "rc", "fc", "club", "deportivo", "real", "de",
}


def strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text or "")
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def norm_name(raw: str) -> str:
    """Spanish-aware club name normalizer returning canonical club slug when known."""
    if not raw:
        return ""
    cleaned = strip_accents(raw).lower()
    cleaned = re.sub(r"[.\-_/,'\"]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    if cleaned in CLUB_ALIASES:
        return CLUB_ALIASES[cleaned]

    # Strip Spanish legal/regional suffixes first (keep Atlético / Madrid distinction safe)
    reduced = cleaned
    for pat in _STRIP_PHRASES:
        reduced = re.sub(pat, " ", reduced)
    reduced = re.sub(r"\s+", " ", reduced).strip()
    if reduced in CLUB_ALIASES:
        return CLUB_ALIASES[reduced]

    tokens = [tok for tok in reduced.split() if tok not in _STRIP_TOKENS]
    joined = " ".join(tokens).strip()
    if joined in CLUB_ALIASES:
        return CLUB_ALIASES[joined]

    # Check if 'atletico' stripped leaves madrid -> must stay atletico-madrid
    if "atletico" in cleaned and "madrid" in cleaned:
        return "atletico-madrid"
    if "real" in cleaned and "madrid" in cleaned:
        return "real-madrid"
    if "coruna" in cleaned:
        return "deportivo-la-coruna"
    if "santander" in cleaned or "racing" in cleaned:
        return "racing-santander"
    if "alaves" in cleaned:
        return "alaves"

    return joined.replace(" ", "-") if joined else cleaned.replace(" ", "-")


def round2(val: Any) -> Any:
    """Strict 2-decimal precision helper; integers remain ints, None remains None."""
    if val is None or isinstance(val, bool):
        return val
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        if val != val:  # NaN
            return None
        r = round(val, 2)
        return 0.0 if r == -0.0 else r
    return val


def sanitize_numbers(obj: Any) -> Any:
    """Recursively enforce 2-decimal precision on all floats in a JSON-serializable structure."""
    if isinstance(obj, dict):
        return {k: sanitize_numbers(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [sanitize_numbers(v) for v in obj]
    if isinstance(obj, float):
        return round2(obj)
    return obj


def season_short(season: str) -> str:
    """Convert '2026-2027' -> '2026-27'."""
    parts = season.split("-")
    if len(parts) == 2 and len(parts[1]) == 4:
        return f"{parts[0]}-{parts[1][2:]}"
    return season


def load_clubs() -> list[dict[str, Any]]:
    path = DATA_DIR / "clubs.json"
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return data["clubs"]


def load_clubs_by_slug() -> dict[str, dict[str, Any]]:
    return {c["slug"]: c for c in load_clubs()}


def load_clubs_by_fbref_id() -> dict[str, dict[str, Any]]:
    return {c["fbrefId"]: c for c in load_clubs() if c.get("fbrefId")}


def load_managers() -> dict[str, list[dict[str, Any]]]:
    path = DATA_DIR / "managers.json"
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    return data.get("managers", {})


def write_json(path: Path, payload: Any, *, indent: int | None = 2) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    cleaned = sanitize_numbers(payload)
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, suffix=".tmp", delete=False
    ) as f:
        temp_path = Path(f.name)
        try:
            json.dump(cleaned, f, ensure_ascii=False, indent=indent)
            f.close()
            for attempt in range(4):
                try:
                    temp_path.replace(path)
                    break
                except OSError as exc:
                    # Windows file watchers can briefly lock generated datasets.
                    if os.name != "nt" or exc.winerror not in (5, 32, 33) or attempt == 3:
                        raise
                    time.sleep(0.15 * (attempt + 1))
        finally:
            f.close()
            temp_path.unlink(missing_ok=True)


def get_coverage_from() -> str:
    """Read coverageFrom dynamically from public/data/manifest.json if present, else config."""
    manifest_path = PUBLIC_DATA_DIR / "manifest.json"
    if manifest_path.exists():
        try:
            with open(manifest_path, encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("coverageFrom"):
                return str(data["coverageFrom"])
        except Exception:
            pass
    return COVERAGE_FROM


def load_dotenv_local() -> None:
    """Load key=value pairs from workspace `.env.local` into os.environ (without overwriting existing env vars)."""
    env_path = ROOT_DIR / ".env.local"
    if not env_path.exists():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except Exception:
        pass


def env_flag(name: str) -> str:
    if name not in os.environ:
        load_dotenv_local()
    return os.environ.get(name, "").strip()
