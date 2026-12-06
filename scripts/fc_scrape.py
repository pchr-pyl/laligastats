# -*- coding: utf-8 -*-
"""Generic Firecrawl rawHtml scraper -> writes {"rawHtml": ...} JSON for tools/ingest.py.

Usage:
  python -X utf8 scripts/fc_scrape.py <url> <out.json> [--retries 3]
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from la_liga_config import env_flag, load_dotenv_local

FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v1/scrape"
UA = "LaLigaStatsPipeline/1.0 (+https://laligastats.pages.dev)"


def scrape(url: str, api_key: str, timeout: int = 90) -> str | None:
    payload = json.dumps({"url": url, "formats": ["rawHtml"], "maxAge": 0}).encode("utf-8")
    req = urllib.request.Request(
        FIRECRAWL_ENDPOINT,
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": UA,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as exc:
        print(f"[fc_scrape] HTTP {exc.code} for {url}")
        return None
    except Exception as exc:
        print(f"[fc_scrape] Error ({exc.__class__.__name__}) for {url}: {exc}")
        return None
    data = body.get("data") if isinstance(body, dict) else None
    html = data.get("rawHtml") if isinstance(data, dict) else None
    if not html and isinstance(body, dict):
        html = body.get("rawHtml")
    return str(html) if html else None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("out")
    ap.add_argument("--retries", type=int, default=3)
    ap.add_argument("--delay", type=float, default=8.0, help="seconds between retries")
    args = ap.parse_args()

    load_dotenv_local()
    api_key = env_flag("FIRECRAWL_API_KEY")
    if not api_key:
        raise SystemExit("FIRECRAWL_API_KEY not set")

    html = None
    for attempt in range(1, args.retries + 1):
        html = scrape(args.url, api_key)
        if html and len(html) > 15000:
            break
        print(f"[fc_scrape] attempt {attempt}/{args.retries} failed/empty, retrying in {args.delay}s")
        time.sleep(args.delay)
    if not html or len(html) <= 15000:
        raise SystemExit(f"[fc_scrape] no usable html for {args.url}")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"rawHtml": html}), encoding="utf-8")
    print(f"[fc_scrape] OK {len(html)} bytes -> {out}")


if __name__ == "__main__":
    main()
