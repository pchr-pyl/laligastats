# -*- coding: utf-8 -*-
"""Fetch real club crest SVGs from Wikimedia Commons via Wikipedia articles.

Replaces the generated heraldic placeholder SVGs in public/logos/ with the
official crests. For each club we try a list of English Wikipedia article
titles, collect candidate SVG files (infobox image first, then other crest/
logo files mentioned in the article lead), score them, download each until
one passes validation (roughly square aspect ratio, sane file size).

Usage:
  python scripts/fetch_crests.py [--slug barcelona] [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import PUBLIC_LOGOS_DIR, load_clubs

UA = {"User-Agent": "laligastats-crest-fetcher/1.0 (https://laligastats.pages.dev)"}
API = "https://en.wikipedia.org/w/api.php"
MAX_BYTES = 900_000
MIN_ASPECT, MAX_ASPECT = 0.5, 2.2

# slug -> candidate English Wikipedia article titles (first hit wins)
TITLE_CANDIDATES: dict[str, list[str]] = {
    "athletic-club": ["Athletic Bilbao", "Athletic Club"],
    "atletico-madrid": ["Atlético Madrid"],
    "barcelona": ["FC Barcelona"],
    "celta-vigo": ["Celta Vigo"],
    "alaves": ["Deportivo Alavés"],
    "deportivo-la-coruna": ["Deportivo La Coruña", "Deportivo de La Coruña", "RC Deportivo"],
    "elche": ["Elche CF"],
    "espanyol": ["RCD Espanyol", "Espanyol"],
    "getafe": ["Getafe CF"],
    "levante": ["Levante UD"],
    "malaga": ["Málaga CF", "Málaga"],
    "osasuna": ["CA Osasuna", "Osasuna"],
    "racing-santander": ["Racing Santander"],
    "rayo-vallecano": "Rayo Vallecano",
    "real-betis": ["Real Betis"],
    "real-madrid": ["Real Madrid CF", "Real Madrid"],
    "real-sociedad": ["Real Sociedad"],
    "sevilla": ["Sevilla FC"],
    "valencia": ["Valencia CF", "Valencia"],
    "villarreal": ["Villarreal CF", "Villarreal"],
    "girona": ["Girona FC"],
    "mallorca": ["RCD Mallorca", "Mallorca"],
    "real-oviedo": ["Real Oviedo", "Oviedo"],
    "las-palmas": ["UD Las Palmas", "Las Palmas"],
    "leganes": "CD Leganés",
    "real-valladolid": ["Real Valladolid CF", "Real Valladolid"],
    "granada": ["Granada CF"],
    "cadiz": ["Cádiz CF", "Cádiz"],
    "almeria": ["UD Almería", "Almería"],
    "eibar": ["SD Eibar", "Eibar"],
    "huesca": ["SD Huesca", "Huesca"],
    "sporting-gijon": ["Sporting Gijón", "Sporting de Gijón"],
    "cordoba": ["Córdoba CF", "Córdoba"],
}
# fix accidental strings
for k in ("rayo-vallecano", "leganes"):
    TITLE_CANDIDATES[k] = [TITLE_CANDIDATES[k]]

LALIGA_TITLES = ["La Liga", "Primera División"]

_BAD_WORDS = ("kit", "shirt", "home", "away", "third", "keeper", "gk", "goalkeeper", "stadium", "ground", "ball", "sponsor", "season", "20", "19")


def _score_filename(name: str) -> int:
    n = name.lower()
    score = 0
    if "crest" in n:
        score += 5
    if "logo" in n:
        score += 3
    if "badge" in n or "escudo" in n or "escut" in n:
        score += 2
    if any(b in n for b in _BAD_WORDS):
        score -= 6
    return score


def _get_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as exc:
        print(f"    ! fetch failed {url[:90]}: {exc}")
        return None


def _wikitext(title: str) -> str | None:
    params = urllib.parse.urlencode(
        {
            "action": "parse",
            "page": title,
            "prop": "wikitext",
            "format": "json",
            "formatversion": "2",
            "redirects": "1",
        }
    )
    d = _get_json(f"{API}?{params}")
    if not d or "parse" not in d:
        return None
    wt = d["parse"].get("wikitext")
    return wt if isinstance(wt, str) else (wt or {}).get("*")


def _candidate_files(wt: str) -> list[str]:
    """Return deduped SVG file titles, best-scored first."""
    seen: dict[str, int] = {}

    def add(name: str, bonus: int = 0) -> None:
        name = re.sub(r"\[\[|\]\]", "", name).split("|")[0].split("!")[0].strip()
        if not name.lower().endswith(".svg"):
            return
        name = name.replace("_", " ")
        seen[name] = max(seen.get(name, -99), _score_filename(name) + bonus)

    # infobox image first (big bonus)
    m = re.search(r"^\|\s*(?:image|logo|logo1|badge|logo2|logo3)\s*=\s*([^\n|]+)", wt, re.M | re.I)
    if m:
        add(m.group(1), bonus=10)
    # other File:/Image: svg mentions in the lead section
    lead = wt[:12000]
    for mm in re.finditer(r"\[\[(?:File|Image):([^\]|}]+?\.svg)", lead, re.I):
        add(mm.group(1))

    return [n for n, _ in sorted(seen.items(), key=lambda kv: -kv[1])]


def _file_url(filename: str) -> str | None:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": f"File:{filename}",
            "prop": "imageinfo",
            "iiprop": "url|mime|size",
            "format": "json",
            "formatversion": "2",
        }
    )
    d = _get_json(f"{API}?{params}")
    if not d:
        return None
    pages = (d.get("query") or {}).get("pages") or []
    if not pages:
        return None
    ii = (pages[0].get("imageinfo") or [{}])[0]
    url = ii.get("url")
    mime = ii.get("mime", "")
    size = ii.get("size", 0) or 0
    if url and (mime == "image/svg+xml" or url.lower().endswith(".svg")) and size <= MAX_BYTES:
        return url
    return None


def _svg_aspect(content: bytes) -> float | None:
    head = content[:4000].decode("utf-8", errors="replace")
    m = re.search(r'viewBox="[\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)"', head)
    if m:
        w, h = float(m.group(1)), float(m.group(2))
        return w / h if h else None
    m = re.search(r'<svg[^>]*\bwidth="([\d.]+)(?:px)?"[^>]*\bheight="([\d.]+)(?:px)?"', head)
    if m:
        w, h = float(m.group(1)), float(m.group(2))
        return w / h if h else None
    m = re.search(r'<svg[^>]*\bheight="([\d.]+)(?:px)?"[^>]*\bwidth="([\d.]+)(?:px)?"', head)
    if m:
        h, w = float(m.group(1)), float(m.group(2))
        return w / h if h else None
    return None


def _download(url: str) -> bytes | None:
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read()
    except Exception as exc:
        print(f"    ! download failed {url[:100]}: {exc}")
        return None


def fetch_crest(titles: list[str], dest: Path, dry_run: bool) -> tuple[str | None, str]:
    tried = 0
    for title in titles:
        wt = _wikitext(title)
        if not wt:
            print(f"  - {title}: no wikitext")
            continue
        for fname in _candidate_files(wt)[:6]:
            tried += 1
            url = _file_url(fname)
            if not url:
                continue
            if dry_run:
                print(f"  + {title}: {fname} -> {url[:100]}")
                return title, url
            data = _download(url)
            if not data or len(data) > MAX_BYTES:
                continue
            aspect = _svg_aspect(data)
            if aspect is not None and not (MIN_ASPECT <= aspect <= MAX_ASPECT):
                print(f"    ~ reject {fname} aspect={aspect:.2f}")
                continue
            dest.write_bytes(data)
            print(f"  + {title}: {fname} (aspect={aspect and round(aspect,2)})")
            return title, url
    return None, f"no match after {tried} candidates"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", default=None)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    PUBLIC_LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    clubs = load_clubs()
    targets = [(c["slug"], TITLE_CANDIDATES.get(c["slug"], [c["name"]])) for c in clubs]
    if args.slug:
        targets = [t for t in targets if t[0] == args.slug]

    ok = fail = 0
    failures: list[str] = []
    for slug, titles in targets:
        dest = PUBLIC_LOGOS_DIR / f"{slug}.svg"
        title, info = fetch_crest(titles, dest, args.dry_run)
        if title:
            ok += 1
        else:
            fail += 1
            failures.append(f"{slug} ({info})")
        time.sleep(0.3)

    dest = PUBLIC_LOGOS_DIR / "laliga.svg"
    title, info = fetch_crest(LALIGA_TITLES, dest, args.dry_run)
    if title:
        ok += 1
    else:
        fail += 1
        failures.append(f"laliga ({info})")

    print(f"\n=== crests: ok={ok} fail={fail} ===")
    for f_ in failures:
        print("  FAIL", f_)


if __name__ == "__main__":
    main()
