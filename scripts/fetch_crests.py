# -*- coding: utf-8 -*-
"""Fetch real club crest SVGs from Wikimedia Commons via Wikipedia articles.

Replaces the generated heraldic placeholder SVGs in public/logos/ with the
official crests. For each club we try a list of English Wikipedia article
titles, extract the infobox `| image = ...svg`, resolve the file's original
upload.wikimedia.org URL via the imageinfo API, and download it.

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
    "rayo-vallecano": ["Rayo Vallecano"],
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
    "leganes": ["CD Leganés", "Leganés"],
    "real-valladolid": ["Real Valladolid CF", "Real Valladolid"],
    "granada": ["Granada CF"],
    "cadiz": ["Cádiz CF", "Cádiz"],
    "almeria": ["UD Almería", "Almería"],
    "eibar": ["SD Eibar", "Eibar"],
    "huesca": ["SD Huesca", "Huesca"],
    "sporting-gijon": ["Sporting Gijón", "Sporting de Gijón"],
    "cordoba": ["Córdoba CF", "Córdoba"],
}

LALIGA_TITLES = ["La Liga", "Primera División"]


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


def _infobox_image(wt: str) -> str | None:
    # | image = Foo.svg  (or |logo, |logo1, |badge in some infoboxes)
    m = re.search(r"^\|\s*(?:image|logo|logo1|badge|logo2)\s*=\s*([^\n|]+)", wt, re.M | re.I)
    if not m:
        return None
    val = m.group(1).strip()
    # strip [[ ]] and sizing
    val = re.sub(r"\[\[|\]\]", "", val)
    val = val.split("|")[0].split("!")[0].strip()
    if not val.lower().endswith((".svg", ".png")):
        return None
    return val


def _file_url(filename: str) -> str | None:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": f"File:{filename}",
            "prop": "imageinfo",
            "iiprop": "url|mime",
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
    if url and (mime == "image/svg+xml" or url.lower().endswith(".svg")):
        return url
    return None


def _download(url: str, dest: Path) -> bool:
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f:
            f.write(r.read())
        return True
    except Exception as exc:
        print(f"    ! download failed {url[:100]}: {exc}")
        return False


def fetch_crest(titles: list[str], dest: Path, dry_run: bool) -> tuple[str | None, str]:
    for title in titles:
        wt = _wikitext(title)
        if not wt:
            print(f"  - {title}: no wikitext")
            continue
        img = _infobox_image(wt)
        if not img:
            print(f"  - {title}: no infobox svg image")
            continue
        url = _file_url(img)
        if not url:
            print(f"  - {title}: image '{img}' not svg on commons")
            continue
        if dry_run:
            print(f"  + {title}: {img} -> {url[:110]}")
            return title, url
        if _download(url, dest):
            print(f"  + {title}: {img}")
            return title, url
        return None, "download failed"
    return None, "no match"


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

    # League logo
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
