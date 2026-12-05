# -*- coding: utf-8 -*-
"""Fetch club badge PNGs from TheSportsDB and wrap them in SVG files.

Used as a fallback for clubs whose Wikipedia crest is missing, too wide
(wordmark lockup), or too large. The badge PNG is embedded as a base64
<data> image inside a square viewBox SVG so existing /logos/<slug>.svg
references keep working.

Usage: python scripts/fetch_badges.py [--slug real-betis]
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import PUBLIC_LOGOS_DIR

UA = {"User-Agent": "Mozilla/5.0 (laligastats badge fetcher)"}
API = "https://www.thesportsdb.com/api/v1/json/123"

# slug -> TheSportsDB search term
SEARCH_TERMS = {
    "celta-vigo": "Celta Vigo",
    "getafe": "Getafe",
    "sevilla": "Sevilla",
    "real-betis": "Real Betis",
    "real-oviedo": "Real Oviedo",
    "las-palmas": "Las Palmas",
    "sporting-gijon": "Sporting de Gijon",
    "granada": "Granada",
}

MAX_PNG_BYTES = 2_000_000

# Direct badge URLs captured from TheSportsDB (avoids search API rate limits)
BADGE_URLS = {
    "celta-vigo": "https://r2.thesportsdb.com/images/media/team/badge/xfjtku1690436219.png",
    "getafe": "https://r2.thesportsdb.com/images/media/team/badge/eyh2891655594452.png",
    "sevilla": "https://r2.thesportsdb.com/images/media/team/badge/vpsqqx1473502977.png",
    "real-betis": "https://r2.thesportsdb.com/images/media/team/badge/2oqulv1663245386.png",
    "las-palmas": "https://r2.thesportsdb.com/images/media/team/badge/mmhyb11616443601.png",
    "real-oviedo": "https://r2.thesportsdb.com/images/media/team/badge/yuwqus1447590681.png",
    "sporting-gijon": "https://r2.thesportsdb.com/images/media/team/badge/xxrtqx1473503054.png",
    "granada": "https://r2.thesportsdb.com/images/media/team/badge/f9iss11677472689.png",
}


def _get_json(url: str) -> dict | None:
    for attempt in range(3):
        req = urllib.request.Request(url, headers=UA)
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < 2:
                time.sleep(10 * (attempt + 1))
                continue
            print(f"    ! api failed: {exc}")
            return None
        except Exception as exc:
            print(f"    ! api failed: {exc}")
            return None
    return None


def find_badge_url(term: str) -> str | None:
    d = _get_json(f"{API}/searchteams.php?t={urllib.parse.quote(term)}")
    teams = (d or {}).get("teams") or []
    if not teams:
        return None
    # prefer teams in a Spanish league
    teams.sort(key=lambda t: 0 if "Spanish" in (t.get("strLeague") or "") else 1)
    return teams[0].get("strBadge") or None


def wrap_svg(png: bytes) -> bytes | None:
    try:
        im = Image.open(io.BytesIO(png))
        im.load()
    except Exception as exc:
        print(f"    ! bad png: {exc}")
        return None
    w, h = im.size
    if w < 64 or h < 64:
        print(f"    ! png too small {w}x{h}")
        return None
    b64 = base64.b64encode(png).decode("ascii")
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n'
        f'<image width="{w}" height="{h}" xlink:href="data:image/png;base64,{b64}"/>\n'
        f"</svg>\n"
    ).encode("utf-8")


def fetch(slug: str, term: str, dest: Path) -> bool:
    url = BADGE_URLS.get(slug) or find_badge_url(term)
    if not url:
        print(f"  - {slug}: no badge for '{term}'")
        return False
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as r:
            png = r.read()
    except Exception as exc:
        print(f"    ! badge download failed {url}: {exc}")
        return False
    if len(png) > MAX_PNG_BYTES:
        print(f"    ! badge too big {len(png)}")
        return False
    svg = wrap_svg(png)
    if not svg:
        return False
    dest.write_bytes(svg)
    print(f"  + {slug}: {term} badge {len(png)}B png -> svg {len(svg)}B")
    return True


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", default=None)
    args = ap.parse_args()

    PUBLIC_LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    items = list(SEARCH_TERMS.items())
    if args.slug:
        items = [i for i in items if i[0] == args.slug]

    ok = fail = 0
    for slug, term in items:
        if fetch(slug, term, PUBLIC_LOGOS_DIR / f"{slug}.svg"):
            ok += 1
        else:
            fail += 1
        time.sleep(1.2)
    print(f"=== badges: ok={ok} fail={fail} ===")


if __name__ == "__main__":
    main()
