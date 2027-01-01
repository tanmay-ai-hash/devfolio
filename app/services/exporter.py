"""Builds the downloadable zip: index.html + assets/, ready to host anywhere."""
import io
import zipfile

from .. import storage
from ..schemas import IMAGE_NAME, PortfolioContent
from .renderer import read_assets, render_site, template_dir

README = """# {name}

A complete website: plain HTML, CSS and JavaScript. Nothing to install or build.

Open `index.html` in a browser to see it.

## Put it online (free)

**Netlify, about 2 minutes**
1. Open https://app.netlify.com/drop
2. Drag this whole folder onto the page.
3. Your address appears. Sign up to keep it and to choose its name.

**GitHub Pages, about 5 minutes**
1. Create a public repository on https://github.com/new. Name it `yourname.github.io` for the shortest address.
2. Choose "uploading an existing file" and drag in everything inside this folder (not the folder itself). Commit.
3. Open Settings, Pages. Under "Branch" choose `main` and `/ (root)`, then Save.
4. Wait a minute and open the address shown there.

**Any other web server:** copy everything inside this folder into its public folder.

## What is inside

- `index.html`: all the words, plus your colours and sizes in the `<style>` near the top
- `assets/style.css`: the design
- `assets/motion.js`: the animation
- `assets/img/`: your pictures, if you added any

Fonts load from Google Fonts or Fontshare. Without internet the site still works, in a plainer font.
"""


def build_zip(slug: str, content: dict) -> bytes:
    template_dir(slug)
    clean = PortfolioContent.model_validate(content)
    # Only uploaded pictures that still exist may reach the zip
    names = {n for n in (clean.photo, *(p.image for p in clean.projects)) if IMAGE_NAME.fullmatch(n)}
    pictures = {n: data for n in names if (data := storage.read(n)) is not None}
    clean.photo = clean.photo if clean.photo in pictures else ""
    for p in clean.projects:
        p.image = p.image if p.image in pictures else ""
    html = render_site(slug, clean.model_dump(), inline_assets=False)
    css, js = read_assets(slug)
    title = " ".join(clean.name.split()).strip("# ") or "My portfolio"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("index.html", html)
        z.writestr("assets/style.css", css)
        z.writestr("assets/motion.js", js)
        for name, data in pictures.items():
            if f"assets/img/{name}" in html:  # a hidden picture is not handed out
                z.writestr(f"assets/img/{name}", data)
        z.writestr("README.md", README.replace("{name}", title))
    return buf.getvalue()
