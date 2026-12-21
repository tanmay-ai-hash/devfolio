"""Builds the downloadable zip: index.html + assets/, ready to host anywhere."""
import io
import re
import zipfile

from ..config import settings
from .renderer import render_site, template_dir

# Names given to uploaded photos. Anything else (such as "../../.env") must never reach the zip.
IMAGE_NAME = re.compile(r"[a-f0-9]{32}\.(png|jpg|gif|webp)")

README = """# My portfolio

Made with DevFolio. To put it online:

- GitHub Pages: create a repo, upload these files, then Settings > Pages > Deploy from branch.
- Netlify: drag this folder onto app.netlify.com/drop.
- Any server: copy the folder into your web root.

Open index.html in a browser to view it locally.
"""


def build_zip(slug: str, content: dict) -> bytes:
    folder = template_dir(slug)
    html = render_site(slug, content, inline_assets=False)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("index.html", html)
        z.write(folder / "style.css", "assets/style.css")
        z.write(folder / "motion.js", "assets/motion.js")
        for p in content.get("projects", []):
            name = p.get("image", "")
            if IMAGE_NAME.fullmatch(name) and (settings.images_dir / name).is_file():
                z.write(settings.images_dir / name, f"assets/img/{name}")
        z.writestr("README.md", README)
    return buf.getvalue()
