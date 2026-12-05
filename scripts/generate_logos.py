# -*- coding: utf-8 -*-
"""Generate crisp, bespoke heraldic vector crest SVGs for all La Liga clubs + laliga.svg.

Also supports optional TheSportsDB badge caching if downloaded, while guaranteeing
100% local SVG availability in public/logos/ with zero missing assets.
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import PUBLIC_LOGOS_DIR, load_clubs

# Per-club heraldic style: (pattern, primary, secondary, accent, has_crown)
CLUB_STYLE: dict[str, tuple[str, str, str, str, bool]] = {
    "barcelona": ("stripes", "#A50044", "#004D98", "#EDBB00", False),
    "real-madrid": ("sash", "#FFFFFF", "#F4F6FA", "#D4A017", True),
    "atletico-madrid": ("stripes_canton", "#CB3524", "#FFFFFF", "#1B3A7B", False),
    "real-betis": ("stripes", "#00954C", "#FFFFFF", "#D4A017", True),
    "sevilla": ("halved", "#D8121A", "#FFFFFF", "#C89B3C", False),
    "real-sociedad": ("stripes", "#0067B1", "#FFFFFF", "#D4A017", True),
    "alaves": ("stripes", "#005CA9", "#FFFFFF", "#1B3A7B", False),
    "racing-santander": ("sash", "#FFFFFF", "#00853F", "#18181B", False),
    "athletic-club": ("stripes", "#EE2523", "#FFFFFF", "#18181B", False),
    "villarreal": ("solid_band", "#FFE033", "#005187", "#C8102E", False),
    "espanyol": ("stripes", "#007FC8", "#FFFFFF", "#D4A017", True),
    "osasuna": ("solid_band", "#D91E36", "#0A2240", "#D4A017", True),
    "deportivo-la-coruna": ("stripes", "#0057B8", "#FFFFFF", "#D4A017", True),
    "rayo-vallecano": ("sash", "#FFFFFF", "#E53027", "#18181B", False),
    "celta-vigo": ("cross", "#7CC1EE", "#FFFFFF", "#C8102E", True),
    "valencia": ("solid_band", "#FFFFFF", "#EE5D1A", "#18181B", False),
    "getafe": ("solid_band", "#005999", "#003D6B", "#D4A017", False),
    "levante": ("stripes", "#004B8D", "#A50034", "#D4A017", False),
    "elche": ("hoop", "#FFFFFF", "#009444", "#D4A017", False),
    "malaga": ("stripes", "#009ADE", "#FFFFFF", "#004C8C", False),
    "girona": ("stripes", "#CD2534", "#FFFFFF", "#1B3A7B", False),
    "mallorca": ("solid_band", "#E20613", "#18181B", "#D4A017", True),
    "real-oviedo": ("solid_band", "#004F9F", "#003670", "#D4A017", True),
    "las-palmas": ("halved", "#FFD200", "#005AA7", "#18181B", False),
    "leganes": ("stripes", "#005BAC", "#FFFFFF", "#00853F", False),
    "real-valladolid": ("stripes", "#6D2077", "#FFFFFF", "#D4A017", True),
    "granada": ("hoop", "#C8102E", "#FFFFFF", "#003B73", False),
    "cadiz": ("solid_band", "#F7CA00", "#004A98", "#18181B", False),
    "almeria": ("stripes", "#D71920", "#FFFFFF", "#18181B", False),
    "eibar": ("stripes", "#8E1C36", "#004D98", "#D4A017", False),
    "huesca": ("stripes", "#1E3A6D", "#A50034", "#D4A017", False),
    "sporting-gijon": ("stripes", "#CF142B", "#FFFFFF", "#D4A017", True),
    "cordoba": ("stripes", "#008542", "#FFFFFF", "#D4A017", False),
}

SHIELD_PATH = "M32 6 L54 13 V33 C54 46.5 44.5 55.2 32 59 C19.5 55.2 10 46.5 10 33 V13 Z"


def _luminance(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    if len(h) != 6:
        return 0.5
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    return 0.299 * r + 0.587 * g + 0.114 * b


def render_laliga_svg() -> str:
    return """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="La Liga">
  <defs>
    <linearGradient id="llGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF5A52"/>
      <stop offset="100%" stop-color="#D9261E"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#llGrad)"/>
  <path d="M18 18 H26 V39 H37 V46 H18 Z" fill="#FFFFFF"/>
  <path d="M35 18 H43 V39 H50 V46 H35 Z" fill="#FFFFFF" opacity="0.92"/>
  <circle cx="46" cy="21" r="3.5" fill="#FFE066"/>
</svg>
"""


def render_club_svg(club: dict[str, Any]) -> str:
    slug = club["slug"]
    short = club["shortName"]
    name = club["name"]
    pattern, c1, c2, accent, has_crown = CLUB_STYLE.get(
        slug, ("solid_band", club.get("color", "#FF4B44"), "#FFFFFF", "#18181B", False)
    )
    clip_id = f"clip-{slug}"

    inner = ""
    if pattern == "stripes":
        inner = (
            f'<rect x="8" y="6" width="48" height="54" fill="{c2}"/>'
            f'<rect x="11" y="6" width="7" height="54" fill="{c1}"/>'
            f'<rect x="23" y="6" width="7" height="54" fill="{c1}"/>'
            f'<rect x="35" y="6" width="7" height="54" fill="{c1}"/>'
            f'<rect x="47" y="6" width="7" height="54" fill="{c1}"/>'
        )
    elif pattern == "stripes_canton":
        inner = (
            f'<rect x="8" y="6" width="48" height="54" fill="{c2}"/>'
            f'<rect x="12" y="6" width="7" height="54" fill="{c1}"/>'
            f'<rect x="26" y="6" width="7" height="54" fill="{c1}"/>'
            f'<rect x="40" y="6" width="7" height="54" fill="{c1}"/>'
            f'<polygon points="8,6 34,6 8,34" fill="{accent}"/>'
        )
    elif pattern == "sash":
        inner = (
            f'<rect x="8" y="6" width="48" height="54" fill="{c1}"/>'
            f'<polygon points="8,46 46,6 56,6 56,16 18,58 8,58" fill="{c2}"/>'
        )
    elif pattern == "halved":
        inner = (
            f'<rect x="8" y="6" width="24" height="54" fill="{c1}"/>'
            f'<rect x="32" y="6" width="24" height="54" fill="{c2}"/>'
        )
    elif pattern == "hoop":
        inner = (
            f'<rect x="8" y="6" width="48" height="54" fill="{c1}"/>'
            f'<rect x="8" y="23" width="48" height="16" fill="{c2}"/>'
        )
    elif pattern == "cross":
        inner = (
            f'<rect x="8" y="6" width="48" height="54" fill="{c1}"/>'
            f'<rect x="28" y="6" width="8" height="54" fill="{accent}" opacity="0.88"/>'
            f'<rect x="8" y="26" width="48" height="8" fill="{accent}" opacity="0.88"/>'
        )
    else:  # solid_band
        inner = (
            f'<rect x="8" y="6" width="48" height="54" fill="{c1}"/>'
            f'<rect x="8" y="6" width="48" height="14" fill="{c2}"/>'
        )

    # Central readable badge pill for short monogram
    pill_bg = "#141418" if _luminance(c1) > 0.65 and _luminance(c2) > 0.65 else "#141418"
    if slug == "real-madrid":
        pill_bg = "#0F294A"
    elif slug in ("barcelona", "levante"):
        pill_bg = "#0A1F44"
    elif slug == "villarreal":
        pill_bg = "#00467F"
    elif slug == "real-betis":
        pill_bg = "#006A35"
    elif slug == "atletico-madrid":
        pill_bg = "#162E63"

    crown_svg = ""
    if has_crown:
        crown_svg = (
            '<path d="M23 11 L26 4 L32 8.5 L38 4 L41 11 Z" '
            'fill="#F2C230" stroke="#9E7400" stroke-width="1.2" stroke-linejoin="round"/>'
        )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="{name}">
  <defs>
    <clipPath id="{clip_id}">
      <path d="{SHIELD_PATH}"/>
    </clipPath>
  </defs>
  <g clip-path="url(#{clip_id})">
    {inner}
    <rect x="13" y="23" width="38" height="19" rx="5" fill="{pill_bg}" fill-opacity="0.90"/>
    <text x="32" y="36.5" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="12.5" letter-spacing="0.6" fill="#FFFFFF">{short}</text>
  </g>
  <path d="{SHIELD_PATH}" fill="none" stroke="{accent}" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="{SHIELD_PATH}" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="0.9" stroke-linejoin="round"/>
  {crown_svg}
</svg>
"""


def _is_generated_placeholder(path: Path) -> bool:
    """Our generated heraldic SVGs use `clip-path=\"url(#clip-...\"`; real
    crest SVGs fetched by fetch_crests.py don't, so they are preserved."""
    try:
        content = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return False
    if "url(#clip-" in content:
        return True
    # Generated laliga.svg has no clip path; identify by its fixed 64x64 shield markup
    return 'aria-label="La Liga"' in content and 'viewBox="0 0 64 64"' in content


def generate_all_logos() -> int:
    PUBLIC_LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    laliga_path = PUBLIC_LOGOS_DIR / "laliga.svg"
    if not laliga_path.exists() or _is_generated_placeholder(laliga_path):
        laliga_path.write_text(render_laliga_svg(), encoding="utf-8")
    clubs = load_clubs()
    n = 1
    for club in clubs:
        out_path = PUBLIC_LOGOS_DIR / f"{club['slug']}.svg"
        if out_path.exists() and not _is_generated_placeholder(out_path):
            continue
        out_path.write_text(render_club_svg(club), encoding="utf-8")
        n += 1
    return n


if __name__ == "__main__":
    n = generate_all_logos()
    print(f"[generate_logos] generated {n} SVG files in {PUBLIC_LOGOS_DIR}")
