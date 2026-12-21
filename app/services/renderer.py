"""Turns a template folder + the user's content into a finished HTML page."""
import json
import re

from jinja2 import Environment, FileSystemLoader, select_autoescape

from ..config import settings
from ..schemas import PortfolioContent

SLUG_RE = re.compile(r"^[a-z0-9_-]+$")

env = Environment(
    loader=FileSystemLoader(settings.site_templates_dir),
    autoescape=select_autoescape(["html"]),  # user text can never inject HTML
)


def list_templates() -> list[dict]:
    """Every folder in site_templates/ that has a schema.json is a template."""
    out = []
    # Show the designs in a fixed, friendly order. New templates go after these, alphabetically.
    order = {"velocity": 0, "grain": 1, "orbit": 2, "signal": 3}
    for folder in sorted(settings.site_templates_dir.iterdir(), key=lambda f: (order.get(f.name, 99), f.name)):
        meta = folder / "schema.json"
        if folder.is_dir() and meta.exists():
            out.append({"slug": folder.name, **json.loads(meta.read_text(encoding="utf-8"))})
    return out


def template_dir(slug: str):
    if not SLUG_RE.match(slug) or not (settings.site_templates_dir / slug / "layout.html").exists():
        raise ValueError(f"Unknown template: {slug}")
    return settings.site_templates_dir / slug


def render_site(slug: str, content: dict, inline_assets: bool) -> str:
    """inline_assets=True puts CSS/JS inside the page (for the live preview iframe).
    inline_assets=False links to assets/ files (for the downloadable zip)."""
    folder = template_dir(slug)
    # Fill in defaults, so content saved by older versions still has every field
    content = PortfolioContent.model_validate(content).model_dump()
    css = (folder / "style.css").read_text(encoding="utf-8")
    js = (folder / "motion.js").read_text(encoding="utf-8")
    tpl = env.get_template(f"{slug}/layout.html")
    return tpl.render(c=content, inline=inline_assets, css=css, js=js,
                      img_base="/media/" if inline_assets else "assets/img/")
