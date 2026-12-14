"""Run after npm run build to compare the sitemap with exported HTML."""
import json
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

OUT = Path(__file__).resolve().parents[1] / "out"
ORIGIN = "https://laligastats.pages.dev"


class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.canonical = []
        self.og_urls = []
        self.noindex = False
        self.feed(file.read_text(encoding="utf-8").partition("</head>")[0])

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical.append(attrs["href"])
        if tag == "meta" and attrs.get("property") == "og:url":
            self.og_urls.append(attrs["content"])
        if tag == "meta" and attrs.get("name") == "robots":
            self.noindex |= "noindex" in attrs["content"].lower()


def check_export():
    robots = (OUT / "robots.txt").read_text(encoding="utf-8")
    assert f"Sitemap: {ORIGIN}/sitemap.xml" in robots
    xml = ElementTree.parse(OUT / "sitemap.xml")
    urls = [node.text for node in xml.findall(".//{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    assert urls and len(urls) == len(set(urls)), "Empty or duplicate sitemap entries"

    excluded = {"/admin/", "/404/"}
    for file in (OUT / "data/club").glob("*.json"):
        data = json.loads(file.read_text(encoding="utf-8"))
        if not data["managers"]:
            excluded.add(f"/{file.stem}/managers/")
        squad = data["squad"]
        players = any(squad.values()) if isinstance(squad, dict) else bool(squad)
        if not players and not (data.get("wages") or {}).get("players"):
            excluded.add(f"/{file.stem}/squad/")

    expected = set()
    for file in OUT.rglob("index.html"):
        route = "/" + file.relative_to(OUT).as_posix().removesuffix("index.html")
        page = Page(file)
        assert page.noindex == (route in excluded), route
        if not page.noindex:
            url = ORIGIN + route
            assert page.canonical == [url], (route, page.canonical)
            assert page.og_urls == [url], (route, page.og_urls)
            expected.add(url)
    assert Page(OUT / "admin/index.html").noindex
    assert Page(OUT / "404.html").noindex
    assert expected == set(urls), expected.symmetric_difference(urls)
    print(f"Verified {len(urls)} unique canonical URLs and robots exclusions.")


if __name__ == "__main__":
    check_export()
