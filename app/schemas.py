"""The content of a portfolio. Everything here cleans instead of refusing: a half-typed colour or link
falls back to a safe value, so the live preview never breaks and old saved content always loads."""
import math
import re
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, Field, model_validator

ACCENT = "#ff5a36"
SECTIONS = ("about", "projects", "skills", "experience", "education", "achievements", "contact")
IMAGE_NAME = re.compile(r"[a-f0-9]{32}\.(?:png|jpg|gif|webp)")
FONT_KEYS = (
    "archivo", "bricolage", "general-sans", "switzer", "satoshi", "cabinet-grotesk", "inter-tight", "familjen",
    "space-grotesk", "manrope", "clash-display", "big-shoulders", "syne", "unbounded", "doto", "boska", "zodiak",
    "fraunces", "instrument-serif", "playfair", "newsreader", "jetbrains-mono", "dm-mono", "space-mono",
)

_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u2028\u2029\ud800-\udfff]")
_BARE = re.compile(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#].*)?", re.I)
_CSS_BAD = re.compile(r"[<\\]|@import|@charset|@namespace|url\(|image-set\(|image\(|src\(|expression\(", re.I)


def clean_text(value: Any, limit: int) -> str:
    if value is None or isinstance(value, (bool, dict, list)):
        return ""
    return _CONTROL.sub("", str(value))[:limit]


def clean_colour(value: Any) -> str:
    """'#rrggbb' in lower case, or '' when it is not a colour."""
    text = str(value).strip().lower() if isinstance(value, str) else ""
    if re.fullmatch(r"#[0-9a-f]{3}", text):
        text = "#" + "".join(ch * 2 for ch in text[1:])
    return text if re.fullmatch(r"#[0-9a-f]{6}", text) else ""


def clean_link(value: Any) -> str:
    """http, https, mailto and tel pass; a bare domain gets https; everything else becomes ''."""
    text = re.sub(r"[\s\x00-\x1f]+", "%20", clean_text(value, 2000).strip())
    if re.match(r"https?://[^/?#]", text, re.I) or re.match(r"(mailto|tel):[^%]", text, re.I):
        return text
    if re.fullmatch(r"[^@:/?#%]+@[a-z0-9.-]+\.[a-z]{2,}", text, re.I):
        return "mailto:" + text
    return "https://" + text if _BARE.fullmatch(text) else ""


def clean_image(value: Any) -> str:
    return value if isinstance(value, str) and IMAGE_NAME.fullmatch(value) else ""


def clean_css(value: Any) -> str:
    """Nothing that closes the style tag or fetches from elsewhere. Repeats, as a removal can join two halves."""
    text, before = clean_text(value, 4000), None
    while text != before:
        before, text = text, _CSS_BAD.sub("", text)
    return text


def clean_id(value: Any) -> str:
    return re.sub(r"[^a-z0-9_]+", "-", clean_text(value, 200).lower()).strip("-")[:40].strip("-")


def clean_key(value: Any) -> str:
    """A section key: one of SECTIONS or 'custom:<id>'."""
    text = clean_text(value, 240)
    if text in SECTIONS:
        return text
    cid = clean_id(text[7:]) if text.startswith("custom:") else ""
    return f"custom:{cid}" if cid else ""


def _keys(value: Any) -> list[str]:
    keys = [clean_key(v) for v in value] if isinstance(value, (list, tuple)) else []
    return list(dict.fromkeys(k for k in keys if k))[:40]


def _titles(value: Any) -> dict[str, str]:
    if not isinstance(value, dict):
        return {}
    pairs = ((clean_key(k), clean_text(v, 80)) for k, v in list(value.items())[:40])
    return {k: v for k, v in pairs if k and v.strip()}


def _rows(limit: int):
    """Keep the objects of a list, up to a limit."""
    def check(value: Any) -> list:
        rows = value if isinstance(value, (list, tuple)) else []
        return [r for r in rows if isinstance(r, (dict, BaseModel))][:limit]
    return BeforeValidator(check)


def _words(limit: int, length: int):
    def check(value: Any) -> list[str]:
        rows = value if isinstance(value, (list, tuple)) else []
        return [clean_text(r, length) for r in rows][:limit]
    return BeforeValidator(check)


def _text(limit: int):
    return Annotated[str, BeforeValidator(lambda v: clean_text(v, limit))]


def _choice(*allowed: str):
    return Annotated[str, BeforeValidator(lambda v: v if isinstance(v, str) and v in allowed else allowed[0])]


def _number(low: float, high: float):
    def check(value: Any) -> float:
        try:
            number = float(value)
        except (TypeError, ValueError, OverflowError):
            return 1.0
        return min(high, max(low, round(number, 3))) if math.isfinite(number) else 1.0
    return Annotated[float, BeforeValidator(check)]


def _switch(value: Any) -> bool:
    if isinstance(value, str):
        return value.strip().lower() not in ("false", "0", "no", "off")
    return True if value is None else bool(value)


Short, Long = _text(200), _text(2000)
Link = Annotated[str, BeforeValidator(clean_link)]
Image = Annotated[str, BeforeValidator(clean_image)]
Colour = Annotated[str, BeforeValidator(clean_colour)]
Switch = Annotated[bool, BeforeValidator(_switch)]
Font = _choice("design", *FONT_KEYS)


class SiteLink(BaseModel):
    label: Short = ""
    url: Link = ""


class Project(BaseModel):
    title: Short = ""
    description: Long = ""
    link: Link = ""
    image: Image = ""   # file name of an uploaded photo (see /api/upload-image)
    tags: Annotated[list[str], _words(12, 60)] = Field(default_factory=list)


class Education(BaseModel):
    institution: Short = ""
    degree: Short = ""
    years: Short = ""


class Experience(BaseModel):
    role: Short = ""
    place: Short = ""
    years: Short = ""
    description: Long = ""


class Achievement(BaseModel):
    title: Short = ""
    detail: Long = ""
    years: Short = ""
    link: Link = ""


class CustomItem(BaseModel):
    title: Short = ""
    subtitle: Short = ""
    text: Long = ""
    link: Link = ""


class CustomSection(BaseModel):
    id: Annotated[str, BeforeValidator(clean_id)] = ""
    title: _text(80) = ""
    items: Annotated[list[CustomItem], _rows(40)] = Field(default_factory=list)


class Style(BaseModel):
    """How the site looks. Labels and ranges are described in site_templates/OPTIONS.md."""
    mode: _choice("design", "dark", "light") = "design"
    background: Colour = ""
    text: Colour = ""
    heading_font: Font = "design"
    body_font: Font = "design"
    heading_scale: _number(0.7, 1.35) = 1.0
    text_scale: _number(0.85, 1.25) = 1.0
    heading_weight: _choice("design", "regular", "bold", "black") = "design"
    heading_case: _choice("design", "normal", "upper") = "design"
    radius: _choice("design", "sharp", "soft", "round") = "design"
    spacing: _choice("regular", "compact", "airy") = "regular"
    motion: _choice("full", "calm", "off") = "full"
    effects: _choice("full", "subtle", "off") = "full"
    hero_align: _choice("design", "left", "center") = "design"
    project_layout: _choice("design", "grid", "list") = "design"
    photo_place: _choice("about", "hero", "both") = "about"
    photo_shape: _choice("design", "circle", "square", "portrait") = "design"
    section_order: Annotated[list[str], BeforeValidator(_keys)] = Field(default_factory=list)
    hidden_sections: Annotated[list[str], BeforeValidator(_keys)] = Field(default_factory=list)
    section_titles: Annotated[dict[str, str], BeforeValidator(_titles)] = Field(default_factory=dict)
    show_nav: Switch = True
    nav_cta: _text(40) = ""
    hero_button: _text(40) = ""
    footer_text: Short = ""
    show_credit: Switch = True
    page_title: _text(120) = ""
    page_description: _text(300) = ""
    custom_css: Annotated[str, BeforeValidator(clean_css)] = ""


class PortfolioContent(BaseModel):
    """Everything the builder can change. Templates read these fields."""
    name: _text(120) = "Your Name"
    headline: _text(240) = "I build things people remember."
    intro: _text(600) = ""
    about: _text(4000) = ""
    email: Short = ""
    phone: Short = ""
    location: Short = ""
    photo: Image = ""
    links: Annotated[list[SiteLink], _rows(12)] = Field(default_factory=list)
    skills: Annotated[list[str], _words(60, 80)] = Field(default_factory=list)
    projects: Annotated[list[Project], _rows(40)] = Field(default_factory=list)
    experience: Annotated[list[Experience], _rows(30)] = Field(default_factory=list)
    education: Annotated[list[Education], _rows(20)] = Field(default_factory=list)
    achievements: Annotated[list[Achievement], _rows(40)] = Field(default_factory=list)
    custom_sections: Annotated[list[CustomSection], _rows(12)] = Field(default_factory=list)
    accent: Annotated[str, BeforeValidator(lambda v: clean_colour(v) or ACCENT)] = ACCENT
    style: Annotated[Style, BeforeValidator(lambda v: v if isinstance(v, (dict, Style)) else {})] = Field(default_factory=Style)
    # Older content hides sections with these. New content uses style.hidden_sections.
    show_projects: Switch = True
    show_education: Switch = True
    show_skills: Switch = True

    @model_validator(mode="after")
    def _unique_ids(self):
        used: set[str] = set()
        for i, section in enumerate(self.custom_sections, 1):
            base = section.id or clean_id(section.title) or f"section-{i}"
            new, n = base, 2
            while new in used:
                new, n = f"{base[:36]}-{n}", n + 1
            used.add(new)
            section.id = new
        return self


class PreviewRequest(BaseModel):
    template: str = "velocity"
    content: PortfolioContent = Field(default_factory=PortfolioContent)


class SaveRequest(PreviewRequest):
    pass
