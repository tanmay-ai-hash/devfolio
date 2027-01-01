"""Every design, with nothing in it, with everything in it, and with content that tries to do harm."""
import io
import json
import re
import zipfile
from html.parser import HTMLParser

import pytest

from app.config import settings
from app.schemas import FONT_KEYS, PortfolioContent, Style, clean_css, clean_link
from app.services.exporter import build_zip
from app.services.renderer import FONTS, contrast, list_templates, palette, render_site

SLUGS = ["velocity", "vinyl", "orbit", "signal", "reel", "blueprint"]
PHOTO, SHOT = "a" * 32 + ".png", "b" * 32 + ".jpg"
FULL = {
    "name": "Ada Example", "headline": "Headline here", "intro": "Intro here.", "about": "About here.\nSecond line.",
    "email": "ada@example.com", "phone": "+44 20 7946 0000", "location": "Somewhere", "photo": PHOTO,
    "links": [{"label": "Code", "url": "github.com/ada"}, {"label": "", "url": "https://www.example.com/"}],
    "skills": ["Python", "Chemistry"],
    "projects": [{"title": "Proj One", "description": "Desc one", "link": "https://one.example", "image": SHOT, "tags": ["TagA", "TagB"]},
                 {"title": "Proj Two", "description": "Desc two"}],
    "experience": [{"role": "Role One", "place": "Place One", "years": "2024", "description": "Did things"}],
    "education": [{"institution": "School One", "degree": "Degree One", "years": "2020"}],
    "achievements": [{"title": "Medal One", "detail": "Detail one", "years": "2023", "link": "https://medal.example"}],
    "custom_sections": [{"id": "talks", "title": "Talks given", "items": [{"title": "Talk One", "subtitle": "Sub one", "text": "Text one", "link": "talk.example"}]}],
    "accent": "#3366ff",
}
SHOWN = ["Ada Example", "Headline here", "Intro here.", "About here.", "Second line.", "mailto:ada@example.com", "tel:+442079460000",
         "Somewhere", "https://github.com/ada", "example.com", "Python", "Proj One", "Desc one", "https://one.example", "TagA", "Proj Two",
         "Role One", "Place One", "Did things", "School One", "Degree One", "Medal One", "Detail one", "https://medal.example",
         "Talks given", "Talk One", "Sub one", "Text one", "https://talk.example", "--accent:#3366ff", PHOTO, SHOT, "Made with Devfolio"]
VOID = {"meta", "link", "img", "input", "br", "hr"}


class Page(HTMLParser):
    """Checks that tags are balanced and collects what matters."""
    def __init__(self, html):
        super().__init__()
        self.stack, self.ids, self.links, self.sections, self.scripts, self.bad = [], [], [], [], 0, []
        self.feed(html)
        assert not self.stack, self.stack

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.bad += [k for k in a if k.startswith("on")]
        if "id" in a:
            self.ids.append(a["id"])
        if tag == "a":
            self.links.append(a.get("href", ""))
        if "data-section" in a:
            self.sections.append(a["data-section"])
        self.scripts += tag == "script"
        if tag not in VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        assert self.stack and self.stack[-1] == tag, f"</{tag}> closes {self.stack[-3:]} at {self.getpos()}"
        self.stack.pop()


def page(slug, content, inline=True):
    html = render_site(slug, content, inline_assets=inline)
    parsed = Page(html)
    assert len(parsed.ids) == len(set(parsed.ids)), "an id is used twice"
    for href in parsed.links:
        if href.startswith("#"):
            assert href[1:] in parsed.ids, f"{href} leads nowhere"
    return html, parsed


@pytest.mark.parametrize("slug", SLUGS)
def test_full_content_is_all_there(slug):
    html, p = page(slug, FULL)
    for text in SHOWN:
        assert text in html, text
    assert p.sections == ["about", "projects", "skills", "experience", "education", "achievements", "custom:talks", "contact"]


@pytest.mark.parametrize("slug", SLUGS)
def test_empty_content_leaves_no_empty_sections(slug):
    blank = {"projects": [{}], "skills": ["", " "], "experience": [{}], "achievements": [{}], "links": [{"label": "x", "url": "nope"}],
             "custom_sections": [{"id": "a", "title": "Empty", "items": [{}]}]}
    for content in ({}, {"name": "", "headline": ""}, blank):
        html, p = page(slug, content)
        assert p.sections == [] and "Empty" not in html


@pytest.mark.parametrize("slug", SLUGS)
@pytest.mark.parametrize("key", ["about", "projects", "skills", "experience", "education", "achievements", "contact", "custom:talks"])
def test_each_section_works_alone_and_can_be_hidden(slug, key):
    every = ["about", "projects", "skills", "experience", "education", "achievements", "contact", "custom:talks"]
    assert page(slug, {**FULL, "style": {"hidden_sections": [k for k in every if k != key]}})[1].sections == [key]
    assert key not in page(slug, {**FULL, "style": {"hidden_sections": [key]}})[1].sections


@pytest.mark.parametrize("slug", SLUGS)
def test_hostile_content_stays_text(slug):
    evil = '"><script>alert(1)</script><img src=x onerror=alert(1)>\'{{ 7*7 }}{% raw %}'
    row = {k: evil for k in ("title", "description", "detail", "text", "subtitle", "role", "place", "years", "institution", "degree")}
    content = {
        **{k: evil for k in ("name", "headline", "intro", "about", "email", "phone", "location", "photo", "accent")},
        "skills": [evil], "links": [{"label": evil, "url": "javascript:alert(1)"}, {"label": evil, "url": "https://x.example/" + evil}],
        "projects": [{**row, "link": "JaVaScRiPt:alert(1)", "image": "../../.env", "tags": [evil]}],
        "experience": [row], "education": [row], "achievements": [{**row, "link": "data:text/html,x"}],
        "custom_sections": [{"id": evil, "title": evil, "items": [{**row, "link": " java\nscript:alert(1)"}]}],
        "style": {**{k: evil for k in Style.model_fields}, "section_titles": {"about": evil, "projects": evil, evil: evil},
                  "section_order": [evil, "contact"], "custom_css": "</style><script>alert(1)</script>"},
    }
    html, p = page(slug, content)
    assert p.scripts == 1 and not p.bad and "49" not in html.split("<body")[1].split("<script>")[0]
    for href in p.links:
        assert href.startswith(("#", "https://", "mailto:", "tel:")), href
    assert "../../.env" not in html
    assert list(zipfile.ZipFile(io.BytesIO(build_zip(slug, content))).namelist()) == ["index.html", "assets/style.css", "assets/motion.js", "README.md"]


@pytest.mark.parametrize("slug", SLUGS)
def test_style_options_reach_the_page(slug):
    style = {"mode": "light", "heading_font": "boska", "body_font": "satoshi", "heading_scale": 1.2, "text_scale": 9, "radius": "sharp",
             "spacing": "airy", "motion": "off", "effects": "off", "hero_align": "center", "project_layout": "grid", "photo_shape": "circle",
             "photo_place": "hero", "heading_weight": "regular", "heading_case": "upper", "nav_cta": "Hire me", "hero_button": "Look here",
             "footer_text": "Foot line", "show_credit": False, "page_title": "Tab title", "page_description": "Found in search",
             "section_order": ["contact", "custom:talks"], "section_titles": {"projects": "Things made"}, "custom_css": "h1{color:red}"}
    html, p = page(slug, {**FULL, "style": style})
    for text in ('data-mode="light"', '--h-font:"Boska"', '--b-font:"Satoshi"', "--hs:1.2", "--ts:1.25", "--sp:1.45", "--hw:400", "--hc:uppercase",
                 'data-radius="sharp"', 'data-motion="off"', 'data-effects="off"', 'data-hero="center"', 'data-projects="grid"',
                 'data-photo="circle"', "Hire me", "Look here", "Foot line", "<title>Tab title</title>", "Found in search", "Things", "h1{color:red}"):
        assert text in html, text
    assert "Made with Devfolio" not in html.split("<body")[1]
    assert p.sections.index("contact") < p.sections.index("custom:talks") and len(p.sections) == 8
    assert html.count(f'src="/media/{PHOTO}"') == 1
    assert 'class="cta"' not in page(slug, {**FULL, "style": {"show_nav": False}})[0]


@pytest.mark.parametrize("slug", SLUGS)
def test_zip_is_a_whole_site(slug):
    settings.images_dir.mkdir(parents=True, exist_ok=True)
    (settings.images_dir / PHOTO).write_bytes(b"photo")
    (settings.images_dir / SHOT).unlink(missing_ok=True)   # a picture that has gone leaves no broken image
    z = zipfile.ZipFile(io.BytesIO(build_zip(slug, FULL)))
    html = z.read("index.html").decode()
    assert sorted(z.namelist()) == sorted(["index.html", "assets/style.css", "assets/motion.js", "README.md", f"assets/img/{PHOTO}"])
    assert SHOT not in html and "/media/" not in html
    for path in re.findall(r'(?:src|href)="(assets/[^"]+)"', html):
        assert path in z.namelist()
    assert "Netlify" in z.read("README.md").decode() and "GitHub Pages" in z.read("README.md").decode()
    hidden = {**FULL, "style": {"hidden_sections": ["about"]}}   # a hidden picture is not handed out
    assert f"assets/img/{PHOTO}" not in zipfile.ZipFile(io.BytesIO(build_zip(slug, hidden))).namelist()


@pytest.mark.parametrize("slug", SLUGS)
def test_colours_stay_readable(slug):
    look = next(t for t in list_templates() if t["slug"] == slug)["look"]
    for accent in ("#ff5a36", "#000080", "#ffff00", "#ffffff", "#000000"):
        for style in ({"mode": "design", "background": ""}, {"mode": "light", "background": ""}, {"mode": "design", "background": "#fff4e0"}, {"mode": "light", "background": "#101030"}):
            c = palette(look, accent, {"text": "", **style})
            assert contrast(c["lit"], c["bg"]) >= 4.5 and contrast(c["soft"], c["bg"]) >= 4.5 and contrast(c["fg"], c["bg"]) >= 7
            assert contrast(c["on"], accent) >= 4


def test_templates_describe_every_option():
    options = (settings.site_templates_dir / "OPTIONS.md").read_text(encoding="utf-8")
    templates = list_templates()
    assert [t["slug"] for t in templates] == SLUGS
    for t in templates:
        assert t["defaults"]["style"] == json.loads(Style().model_dump_json())
        assert set(t["titles"]) == set(t["labels"]) == {"about", "projects", "skills", "experience", "education", "achievements", "contact"}
    assert set(FONTS) == set(FONT_KEYS)
    for key in (*Style.model_fields, *FONT_KEYS):
        assert f"`{key}`" in options, key


def test_links():
    for given, wanted in {
        "github.com/me": "https://github.com/me", "http://a.b": "http://a.b", "mailto:a@b.co": "mailto:a@b.co", "tel:+1": "tel:+1",
        "me@site.com": "mailto:me@site.com", "javascript:alert(1)": "", "java\tscript:alert(1)": "", "//evil.com": "", "data:x": "",
        "vbscript:x": "", "https://": "", "file:///c:/": "", "git": "", " example.com ": "https://example.com", "": "",
    }.items():
        assert clean_link(given) == wanted, given


def test_custom_css_cannot_escape_or_load():
    for bad in ("</style>", "@import 'x';", "@im@importport 'x'", "a{b:url(x)}", "a{b:uurl(rl(x)}", "a{b:u\\72l(x)}", "a{b:IMAGE-SET('x' 1x)}", "a{b:src('x')}"):
        out = clean_css(bad).lower()
        assert not any(x in out for x in ("<", "\\", "@import", "url(", "image-set(", "src(")), out
    assert clean_css("main > h2{color:red}") == "main > h2{color:red}" and len(clean_css("a" * 9000)) == 4000


def test_wrong_types_never_fail():
    for junk in (None, 5, "x", [], {}, [1, None], {"a": 1}, float("nan"), True):
        PortfolioContent.model_validate({k: junk for k in PortfolioContent.model_fields})
        PortfolioContent.model_validate({"style": {k: junk for k in Style.model_fields}})
    same = PortfolioContent.model_validate({"custom_sections": [{"title": "Talks!"}, {"title": "Talks"}, {}]})
    assert [s.id for s in same.custom_sections] == ["talks", "talks-2", "section-3"]
    assert PortfolioContent.model_validate(same.model_dump()) == same
