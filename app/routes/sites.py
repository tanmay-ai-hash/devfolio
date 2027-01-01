import json
import re
from copy import deepcopy
from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session

from .. import models
from ..auth import current_user
from ..database import get_db
from ..schemas import PortfolioContent, clean_text
from ..services.exporter import build_zip
from ..services.renderer import list_templates, render_site
from ..storage import chunks

router = APIRouter(prefix="/api")
MAX_SITES = 100
MAX_CONTENT = 500_000  # bytes of JSON


class NewSite(BaseModel):
    title: str | None = None
    template: str | None = None
    content: dict | None = None


class Preview(BaseModel):
    template: str = "velocity"
    content: dict = {}


def check_template(slug: str) -> str:
    if slug not in {t["slug"] for t in list_templates()}:
        raise HTTPException(400, "Unknown design.")
    return slug


def clean_content(content: dict) -> dict:
    try:
        data = PortfolioContent.model_validate(content).model_dump()
    except ValidationError as e:
        where = ".".join(str(p) for p in e.errors()[0]["loc"])
        raise HTTPException(400, f"The site content has a value we can't use: {where}.")
    try:
        size = len(json.dumps(data, ensure_ascii=False).encode())
    except UnicodeEncodeError:
        raise HTTPException(400, "The site content has characters we can't save.")
    if size > MAX_CONTENT:
        raise HTTPException(413, "This site has too much text to save.")
    return data


def clean_title(title: str) -> str:
    return " ".join(clean_text(title, 1000).split())[:120]


def iso(value) -> str:
    value = value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)  # SQLite drops the zone
    return value.isoformat().replace("+00:00", "Z")


def full(site: models.Site) -> dict:
    return {"id": site.id, "title": site.title, "template": site.template,
            "content": clean_content(site.content),  # older saves gain any new fields
            "created_at": iso(site.created_at), "updated_at": iso(site.updated_at)}


def own_site(site_id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)) -> models.Site:
    site = db.get(models.Site, site_id) if 0 < site_id < 2**31 else None  # Postgres errors past its integer column
    if not site or site.user_id != user.id:
        raise HTTPException(404, "Site not found")
    return site


def add_site(db: Session, user: models.User, **fields) -> models.Site:
    if db.query(models.Site).filter_by(user_id=user.id).count() >= MAX_SITES:
        raise HTTPException(400, f"You have {MAX_SITES} sites. Delete one to make another.")
    site = models.Site(user_id=user.id, **fields)
    db.add(site)
    db.commit()
    return site


@router.get("/templates")
def templates():
    return list_templates()


@router.get("/sites")
def list_sites(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.query(models.Site).filter_by(user_id=user.id).order_by(models.Site.updated_at.desc(), models.Site.id.desc())
    return [{"id": s.id, "title": s.title, "template": s.template, "name": (s.content or {}).get("name", ""),
             "accent": (s.content or {}).get("accent", ""), "created_at": iso(s.created_at),
             "updated_at": iso(s.updated_at)} for s in rows]


@router.post("/sites", status_code=201)
def create_site(body: NewSite, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    templates = list_templates()
    slug = check_template(body.template or templates[0]["slug"])
    defaults = next(t for t in templates if t["slug"] == slug).get("defaults") or {}
    given = body.content or {}
    # The design's own accent and style, then the account's name and email, then whatever was sent
    content = {key: deepcopy(defaults[key]) for key in ("accent", "style") if key in defaults}
    content.update({"name": user.full_name, "email": user.email, **given})
    if isinstance(given.get("style"), dict) and isinstance(defaults.get("style"), dict):
        content["style"] = {**defaults["style"], **given["style"]}
    title = clean_title(body.title or "") or clean_title(f"{user.full_name}'s portfolio")
    return full(add_site(db, user, title=title, template=slug, content=clean_content(content)))


@router.get("/sites/{site_id}")
def read_site(site: models.Site = Depends(own_site)):
    return full(site)


@router.put("/sites/{site_id}")
def save_site(body: NewSite, site: models.Site = Depends(own_site), db: Session = Depends(get_db)):
    title = None if body.title is None else clean_title(body.title)
    if title == "":
        raise HTTPException(400, "Please give the site a title.")
    slug = None if body.template is None else check_template(body.template)
    content = None if body.content is None else clean_content(body.content)
    if title:
        site.title = title
    if slug:
        site.template = slug
    if content is not None:
        site.content = content
    db.commit()
    return full(site)


@router.post("/sites/{site_id}/duplicate", status_code=201)
def duplicate_site(site: models.Site = Depends(own_site), user: models.User = Depends(current_user),
                   db: Session = Depends(get_db)):
    title = f"{site.title[:113]} (copy)"
    return full(add_site(db, user, title=title, template=site.template, content=deepcopy(site.content)))


@router.delete("/sites/{site_id}", status_code=204)
def delete_site(site: models.Site = Depends(own_site), db: Session = Depends(get_db)):
    db.delete(site)
    db.commit()
    return Response(status_code=204)


@router.get("/sites/{site_id}/export")
def export_site(site: models.Site = Depends(own_site)):
    try:
        data = build_zip(site.template, site.content)
    except ValueError:
        raise HTTPException(400, "This site's design is no longer available. Pick another one.")
    name = re.sub(r"[^a-z0-9]+", "-", site.title.lower()).strip("-")[:60] or f"portfolio-{site.id}"
    # Streamed, because Vercel refuses a whole answer above 4.5 MB
    return StreamingResponse(chunks(data), media_type="application/zip",
                             headers={"Content-Disposition": f'attachment; filename="{name}.zip"'})


@router.post("/preview", response_class=HTMLResponse)
def preview(body: Preview, user: models.User = Depends(current_user)):
    slug = check_template(body.template)
    return HTMLResponse(render_site(slug, clean_content(body.content), inline_assets=True))
