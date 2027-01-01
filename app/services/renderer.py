"""Turns a template folder + the user's content into a finished HTML page.

A design is a folder in site_templates/: layout.html, style.css, motion.js and schema.json.
This file works out everything the designs share (colours, fonts, section order, menu) and hands it over ready to print;
site_templates/_shared/ holds the common head, the option styles and the common script."""
import json
import re
from urllib.parse import quote

from jinja2 import Environment, FileSystemLoader, select_autoescape

from ..config import settings
from ..schemas import SECTIONS, PortfolioContent, Style

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]*$")
SHARED = "_shared"

# key: (CSS family, fallback, source, what to ask that source for, heaviest weight)
FONTS = {
    "archivo": ("Archivo", "sans-serif", "google", "Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900", 900),
    "bricolage": ("Bricolage Grotesque", "sans-serif", "google", "Bricolage+Grotesque:opsz,wght@12..96,400..800", 800),
    "general-sans": ("General Sans", "sans-serif", "fontshare", "general-sans@400,500,600,700", 700),
    "switzer": ("Switzer", "sans-serif", "fontshare", "switzer@400,500,600,700,800,900", 900),
    "satoshi": ("Satoshi", "sans-serif", "fontshare", "satoshi@400,500,700,900", 900),
    "cabinet-grotesk": ("Cabinet Grotesk", "sans-serif", "fontshare", "cabinet-grotesk@400,500,700,800,900", 900),
    "inter-tight": ("Inter Tight", "sans-serif", "google", "Inter+Tight:wght@400..900", 900),
    "familjen": ("Familjen Grotesk", "sans-serif", "google", "Familjen+Grotesk:wght@400..700", 700),
    "space-grotesk": ("Space Grotesk", "sans-serif", "google", "Space+Grotesk:wght@400..700", 700),
    "manrope": ("Manrope", "sans-serif", "google", "Manrope:wght@400..800", 800),
    "clash-display": ("Clash Display", "sans-serif", "fontshare", "clash-display@400,500,600,700", 700),
    "big-shoulders": ("Big Shoulders Display", "sans-serif", "google", "Big+Shoulders+Display:wght@400..900", 900),
    "syne": ("Syne", "sans-serif", "google", "Syne:wght@400..800", 800),
    "unbounded": ("Unbounded", "sans-serif", "google", "Unbounded:wght@400..900", 900),
    "doto": ("Doto", "monospace", "google", "Doto:wght@400..900", 900),
    "boska": ("Boska", "serif", "fontshare", "boska@400,500,700,900", 900),
    "zodiak": ("Zodiak", "serif", "fontshare", "zodiak@400,700,800,900", 900),
    "fraunces": ("Fraunces", "serif", "google", "Fraunces:opsz,wght@9..144,400..900", 900),
    "instrument-serif": ("Instrument Serif", "serif", "google", "Instrument+Serif:ital@0;1", 400),
    "playfair": ("Playfair Display", "serif", "google", "Playfair+Display:wght@400..900", 900),
    "newsreader": ("Newsreader", "serif", "google", "Newsreader:opsz,wght@6..72,400..800", 800),
    "jetbrains-mono": ("JetBrains Mono", "monospace", "google", "JetBrains+Mono:wght@400..800", 800),
    "dm-mono": ("DM Mono", "monospace", "google", "DM+Mono:wght@400;500", 500),
    "space-mono": ("Space Mono", "monospace", "google", "Space+Mono:wght@400;700", 700),
}
SPACING = {"compact": 0.6, "regular": 1, "airy": 1.45}
WEIGHTS = {"regular": 400, "bold": 700, "black": 900}


# ---------- colour ----------
def _rgb(colour: str) -> tuple[int, ...]:
    return tuple(int(colour[i:i + 2], 16) for i in (1, 3, 5))


def mix(a: str, b: str, share: float) -> str:
    """`share` of b in a."""
    return "#" + "".join(f"{round(x + (y - x) * share):02x}" for x, y in zip(_rgb(a), _rgb(b)))


def luminance(colour: str) -> float:
    parts = [v / 255 for v in _rgb(colour)]
    r, g, b = [v / 12.92 if v <= 0.04 else ((v + 0.055) / 1.055) ** 2.4 for v in parts]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: str, b: str) -> float:
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def readable(colour: str, on: str, least: float = 4.5) -> str:
    """Push a colour towards black or white until it can be read on the background."""
    end = "#000000" if luminance(on) > 0.18 else "#ffffff"
    for step in range(21):
        tried = mix(colour, end, step / 20)
        if contrast(tried, on) >= least:
            return tried
    return end


def palette(look: dict, accent: str, style: dict) -> dict:
    """The page's colours. A chosen background decides between the light and dark version, so text stays readable."""
    light = luminance(style["background"]) > 0.18 if style["background"] else style["mode"] == "light"
    base = look["light" if light else "dark"]
    bg, fg = style["background"] or base["bg"], style["text"] or base["fg"]
    own = not style["background"] and not style["text"]
    lit = accent if light else mix(accent, "#ffffff", look.get("lit", 0) / 100)
    return {
        "light": light, "bg": bg, "fg": fg, "accent": accent,
        "panel": base["panel"] if own else mix(bg, fg, 0.05),
        "soft": base["soft"] if own else readable(mix(fg, bg, 0.36), bg),
        "lit": readable(lit, bg),
        "on": "#0b0b0b" if luminance(accent) > 0.18 else "#ffffff",
    }


# ---------- fonts ----------
def stack(key: str) -> str:
    family, fallback, *_ = FONTS[key]
    return f'"{family}",{"ui-monospace," if fallback == "monospace" else "system-ui," if fallback == "sans-serif" else "Georgia,"}{fallback}'


def font_links(keys: list[str]) -> list[str]:
    wanted = [FONTS[k] for k in dict.fromkeys(keys)]
    google = "&".join("family=" + f[3] for f in wanted if f[2] == "google")
    share = "&".join("f[]=" + f[3] for f in wanted if f[2] == "fontshare")
    return ([f"https://fonts.googleapis.com/css2?{google}&display=swap"] if google else []) + \
           ([f"https://api.fontshare.com/v2/css?{share}&display=swap"] if share else [])


# ---------- sections ----------
def _filled(row: dict) -> bool:
    return any(v.strip() if isinstance(v, str) else v for v in row.values())


def _entry(title="", sub="", years="", text="", link="") -> dict:
    return {"title": title or sub, "sub": sub if title else "", "years": years, "text": text, "link": link}


def _order(wanted: list[str], custom: list[str]) -> list[str]:
    """The user's order, with every key they did not mention put back in its usual place."""
    known = [*SECTIONS[:-1], *custom, SECTIONS[-1]]
    out = [k for k in wanted if k in known]
    for i, key in enumerate(known):
        if key in out:
            continue
        if key.startswith("custom:") and "contact" in out:
            out.insert(out.index("contact"), key)
        elif key == "contact":
            out.append(key)
        else:
            out.insert(out.index(known[i - 1]) + 1 if i else 0, key)
    return out


def _sections(c: dict, meta: dict) -> list[dict]:
    style = c["style"]
    hidden = set(style["hidden_sections"]) | {k for k in ("projects", "education", "skills") if not c[f"show_{k}"]}
    custom = {f"custom:{s['id']}": s for s in c["custom_sections"]}
    entries = {
        "experience": [_entry(x["role"], x["place"], x["years"], x["description"]) for x in c["experience"]],
        "education": [_entry(x["institution"], x["degree"], x["years"]) for x in c["education"]],
        "achievements": [_entry(x["title"], "", x["years"], x["detail"], x["link"]) for x in c["achievements"]],
        **{k: [_entry(x["title"], x["subtitle"], "", x["text"], x["link"]) for x in s["items"] if _filled(x)] for k, s in custom.items()},
    }
    has = {
        "about": c["about"].strip() or (c["photo"] and style["photo_place"] != "hero"),
        "projects": c["projects"], "skills": c["skills"],
        "contact": c["email"] or c["phone"] or c["location"] or c["links"],
        **entries,
    }
    out = []
    for key in _order(style["section_order"], list(custom)):
        if key in hidden or not has[key]:
            continue
        chosen = style["section_titles"].get(key, "").strip()
        title = chosen or (custom[key]["title"].strip() or "More" if key in custom else meta["titles"][key])
        label = chosen or (title if key in custom else meta["labels"][key])
        out.append({
            "key": key, "id": key.replace(":", "-"), "custom": key in custom, "renamed": bool(chosen),
            "title": title, "label": label if len(label) <= 18 else label[:17].rstrip() + "\u2026",
            "entries": entries.get(key, []),
        })
    return out


def _menu(sections: list[dict]) -> list[dict]:
    """Up to four links in page order; `extra` ones step aside on small screens. Contact is the button."""
    rank = {"projects": 0, "about": 1, "experience": 2, "skills": 4, "education": 5, "achievements": 5}
    links = [s for s in sections if s["key"] != "contact"]
    picked = sorted(links, key=lambda s: rank.get(s["key"], 3))[:4]
    keep = [s["key"] for s in picked]
    return [{**s, "extra": s["key"] not in keep[:2]} for s in links if s["key"] in keep]


# ---------- templates ----------
env = Environment(
    loader=FileSystemLoader(settings.site_templates_dir),
    autoescape=select_autoescape(["html"]),  # user text can never inject HTML
    trim_blocks=True, lstrip_blocks=True,
)


def _two_lines(text: str) -> str:
    """Short titles put their last word on its own line (the style sheet keeps the line break)."""
    words = text.split()
    return " ".join(words[:-1]) + "\n" + words[-1] if 2 <= len(words) <= 3 else text


env.filters["two_lines"] = _two_lines
env.filters["tel"] = lambda text: re.sub(r"[^0-9+]", "", text)
env.filters["pretty"] = lambda url: re.sub(r"^(https?://(www\.)?|mailto:|tel:)|/$", "", url, flags=re.I)


def _meta(slug: str) -> dict:
    return json.loads((settings.site_templates_dir / slug / "schema.json").read_text(encoding="utf-8"))


def list_templates() -> list[dict]:
    """Every folder in site_templates/ that has a schema.json is a template."""
    # Show the designs in a fixed, friendly order. New templates go after these, alphabetically.
    order = {"velocity": 0, "vinyl": 1, "orbit": 2, "signal": 3, "reel": 4, "blueprint": 5}
    folders = [f for f in settings.site_templates_dir.iterdir() if f.is_dir() and (f / "schema.json").exists()]
    return [{"slug": f.name, **_meta(f.name)} for f in sorted(folders, key=lambda f: (order.get(f.name, 99), f.name))]


def template_dir(slug: str):
    if not isinstance(slug, str) or not SLUG_RE.match(slug) or not (settings.site_templates_dir / slug / "layout.html").exists():
        raise ValueError(f"Unknown template: {slug}")
    return settings.site_templates_dir / slug


def read_assets(slug: str) -> tuple[str, str]:
    """The design's whole CSS and JS: its own files plus the shared ones."""
    folder, shared = template_dir(slug), settings.site_templates_dir / SHARED
    css = (shared / "options.css").read_text(encoding="utf-8") + "\n" + (folder / "style.css").read_text(encoding="utf-8")
    js = (shared / "site.js").read_text(encoding="utf-8") + "\n" + (folder / "motion.js").read_text(encoding="utf-8")
    return css, js


def _tokens(look: dict, style: dict, colours: dict) -> tuple[str, list[str]]:
    """The CSS variables this person's choices set, and the fonts to load."""
    heading = look["heading"] if style["heading_font"] == "design" else style["heading_font"]
    body = look["body"] if style["body_font"] == "design" else style["body_font"]
    tokens = {k: colours[k] for k in ("accent", "on", "lit", "bg", "fg", "soft", "panel")}
    tokens |= {"h-font": stack(heading), "b-font": stack(body), "hs": style["heading_scale"], "ts": style["text_scale"],
               "sp": SPACING[style["spacing"]], "shade": "#00000038" if colours["light"] else "#000000"}
    heaviest = FONTS[heading][4]
    if style["heading_weight"] != "design":
        tokens["hw"] = min(WEIGHTS[style["heading_weight"]], heaviest)
    elif style["heading_font"] != "design":
        tokens["hw"] = min(look["weight"], heaviest)   # never a faked bold
    if style["heading_case"] != "design":
        tokens["hc"] = {"normal": "none", "upper": "uppercase"}[style["heading_case"]]
    css = ":root{" + ";".join(f"--{k}:{v}" for k, v in tokens.items()) + "}"
    return css, font_links([heading, body, *look.get("also", [])])


def render_site(slug: str, content: dict, inline_assets: bool) -> str:
    """inline_assets=True puts CSS/JS inside the page (for the live preview iframe).
    inline_assets=False links to assets/ files (for the downloadable zip)."""
    template_dir(slug)
    meta = _meta(slug)
    # Clean and fill in defaults, so content saved by older versions still has every field
    c = PortfolioContent.model_validate(content).model_dump()
    c["name"] = c["name"].strip() or "Portfolio"
    c["headline"] = c["headline"].strip() or c["name"]
    c["skills"] = [s.strip() for s in c["skills"] if s.strip()]
    c["links"] = [x for x in c["links"] if x["url"]]
    for key in ("projects", "experience", "education", "achievements"):   # blank rows are kept when saved, not shown
        c[key] = [row for row in c[key] if _filled(row)]
    for p in c["projects"]:
        p["title"] = p["title"].strip() or "Untitled"
        p["tags"] = [t for t in p["tags"] if t.strip()]

    style = c["style"]
    colours = palette(meta["look"], c["accent"], style)
    tokens, fonts = _tokens(meta["look"], style, colours)
    sections = _sections(c, meta)
    shown = {s["key"]: s for s in sections}
    initials = "".join(w[0] for w in c["name"].split())[:3]
    icon = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='{c['accent']}'/>"
            f"<text x='32' y='45' font-family='sans-serif' font-size='36' font-weight='800' text-anchor='middle' fill='{colours['on']}'>"
            f"{initials[:1] if initials[:1].isalnum() else ''}</text></svg>")
    css, js = read_assets(slug)
    counts = [(len(c[k]) if k in shown else 0, one, one + "s") for k, one in (("projects", "project"), ("skills", "skill"), ("experience", "role"))]
    return env.get_template(f"{slug}/layout.html").render(
        c=c, st=style, slug=slug, inline=inline_assets, css=css, js=js,
        img_base="/media/" if inline_assets else "assets/img/",
        light=colours["light"], bg=colours["bg"], tokens=tokens, fonts=fonts, icon="data:image/svg+xml," + quote(icon),
        sections=sections, shown=shown, menu=_menu(sections), initials=initials,
        start=shown.get("projects") or next((s for s in sections if s["key"] != "contact"), None),
        stats=[(n, one if n == 1 else many) for n, one, many in counts if n],
        cta=style["nav_cta"].strip() or meta["labels"]["contact"],
        about_photo=c["photo"] if style["photo_place"] != "hero" else "",
        hero_photo=c["photo"] if style["photo_place"] != "about" else "",
    )


def style_defaults() -> dict:
    return Style().model_dump()
