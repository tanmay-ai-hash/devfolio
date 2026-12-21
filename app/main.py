import re
from contextlib import asynccontextmanager
from copy import deepcopy
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy.orm import Session

from . import models
from .auth import COOKIE, DAYS, NeedsLogin, current_user, hash_password, make_token, optional_user, verify_password
from .config import settings
from .database import Base, SessionLocal, engine, get_db
from .schemas import PortfolioContent, PreviewRequest, SaveRequest
from .services.exporter import build_zip
from .services.renderer import list_templates, render_site
from .services.resume_parser import parse_resume

APP_DIR = Path(__file__).parent
# CSS contains "{#", which Jinja would read as a comment, so comments use {## ##} here
pages = Jinja2Templates(directory=APP_DIR / "templates", comment_start_string="{##", comment_end_string="##}")


DEMO_PORTFOLIOS = [
    ("Tanmay's main portfolio", PortfolioContent(
        name="Tanmay Sahoo", headline="Designs that move people.",
        intro="Product designer and developer. CS student, class of 2027.",
        email="tanmay@example.com", skills=["Python", "Figma", "React", "Motion"],
        projects=[
            {"title": "Campus Navigator", "description": "A mobile app that guides freshers around campus.", "link": ""},
            {"title": "Study Buddy", "description": "Matches students into study groups by subject.", "link": ""},
            {"title": "Eco Tracker", "description": "Tracks a hostel's weekly energy use.", "link": ""},
        ],
        education=[
            {"institution": "Example Institute of Technology", "degree": "B.Tech, Computer Science", "years": "2023 - 2027"},
            {"institution": "Example Public School", "degree": "Class XII, Science", "years": "2021 - 2023"},
        ])),
    ("Hackathon showcase", PortfolioContent(
        name="Tanmay Sahoo", headline="Built in 24 hours.",
        intro="Three hackathons, three shipped prototypes, zero sleep.",
        email="tanmay@example.com", skills=["Python", "FastAPI", "Flutter", "Pitching"], accent="#d9ff3f",
        projects=[
            {"title": "Ration Radar", "description": "Live stock tracking for local ration shops. Won 1st place.", "link": ""},
            {"title": "SafeWalk", "description": "Shares your route with trusted friends at night.", "link": ""},
        ],
        education=[{"institution": "Example Institute of Technology", "degree": "B.Tech, Computer Science", "years": "2023 - 2027"}])),
    ("Internship application", PortfolioContent(
        name="Tanmay Sahoo", headline="Backend developer in the making.",
        intro="Looking for a summer internship in backend or data engineering.",
        email="tanmay@example.com", skills=["Python", "SQL", "FastAPI", "Docker", "Git"], accent="#7f7bff",
        projects=[
            {"title": "Library API", "description": "REST API with login, search and overdue reminders.", "link": ""},
            {"title": "Marks Analyser", "description": "Turns exam PDFs into class-level charts.", "link": ""},
        ],
        education=[{"institution": "Example Institute of Technology", "degree": "B.Tech, Computer Science", "years": "2023 - 2027"}])),
]


def seed():
    """Create tables, register template folders, and make sure the demo user has 3 portfolios.
    Safe to run on every start: it only adds what is missing."""
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        for t in list_templates():
            if not db.query(models.Template).filter_by(slug=t["slug"]).first():
                db.add(models.Template(slug=t["slug"], name=t["name"], description=t.get("description", "")))
        db.flush()
        user = db.query(models.User).filter_by(email="demo@example.com").first()
        if not user:
            user = models.User(email="demo@example.com", full_name="Demo Student", password_hash=hash_password("demo1234"))
            db.add(user)
            db.flush()
        tpl = db.query(models.Template).order_by(models.Template.id).first()
        old = db.query(models.Portfolio).filter_by(user_id=user.id, title="My portfolio").first()
        if old:  # the single portfolio from older versions: upgrade it to the first demo one
            old.title, old.content = DEMO_PORTFOLIOS[0][0], DEMO_PORTFOLIOS[0][1].model_dump()
        # Renamed from Livefolio / Aarav: update old demo rows in place, keep any edits the user made
        for p in db.query(models.Portfolio).filter_by(user_id=user.id):
            if p.title == "Aarav's main portfolio":
                p.title = DEMO_PORTFOLIOS[0][0]
            c = dict(p.content or {})
            if c.get("name") == "Aarav Mehta":
                c["name"] = "Tanmay Sahoo"
            if c.get("email") == "aarav@example.com":
                c["email"] = "tanmay@example.com"
            if c != (p.content or {}):
                p.content = c
        db.flush()
        have = {p.title for p in db.query(models.Portfolio).filter_by(user_id=user.id)} | ({DEMO_PORTFOLIOS[0][0]} if old else set())
        for title, content in DEMO_PORTFOLIOS:
            if title not in have:
                db.add(models.Portfolio(user_id=user.id, template_id=tpl.id, title=title, content=content.model_dump()))
                have.add(title)
        db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.generated_dir.mkdir(exist_ok=True)
    settings.uploads_dir.mkdir(exist_ok=True)
    settings.images_dir.mkdir(parents=True, exist_ok=True)
    if settings.secret_key == "dev-only-secret":
        print("WARNING: using the default SECRET_KEY. Copy .env.example to .env and set a long random SECRET_KEY "
              "before showing this to anyone else.")
    seed()
    yield


app = FastAPI(title="DevFolio", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=APP_DIR / "static"), name="static")


@app.exception_handler(StarletteHTTPException)
async def friendly_errors(request: Request, exc: StarletteHTTPException):
    """API calls get JSON. Pages get a readable error page instead of raw text."""
    if request.url.path.startswith(("/api", "/media")):
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)
    msg = "We couldn't find that page." if exc.status_code == 404 else str(exc.detail)
    return pages.TemplateResponse(request, "error.html", {"code": exc.status_code, "message": msg},
                                  status_code=exc.status_code)


@app.exception_handler(NeedsLogin)
async def needs_login(request: Request, exc: NeedsLogin):
    if request.url.path.startswith("/api"):
        return JSONResponse({"detail": "Please log in"}, status_code=401)
    return RedirectResponse("/login", status_code=303)


def get_portfolio(db: Session, pid: int, user: models.User) -> models.Portfolio:
    """Load a portfolio, but only if it belongs to the logged-in user."""
    p = db.get(models.Portfolio, pid)
    if not p or p.user_id != user.id:
        raise HTTPException(404, "Portfolio not found")
    return p


def start_session(user: models.User, to: str = "/dashboard") -> RedirectResponse:
    resp = RedirectResponse(to, status_code=303)
    resp.set_cookie(COOKIE, make_token(user.id), httponly=True, samesite="lax", max_age=DAYS * 86400)
    return resp


def new_portfolio(db: Session, user: models.User) -> models.Portfolio:
    tpl = db.query(models.Template).filter_by(is_active=True).order_by(models.Template.id).first()
    content = PortfolioContent(name=user.full_name, email=user.email).model_dump()
    p = models.Portfolio(user_id=user.id, template_id=tpl.id, title=f"{user.full_name}'s portfolio", content=content)
    db.add(p)
    db.commit()
    return p


# ---------- public pages ----------
@app.get("/", response_class=HTMLResponse)
def home(request: Request, user=Depends(optional_user)):
    return pages.TemplateResponse(request, "landing.html", {"user": user})


@app.get("/signup", response_class=HTMLResponse)
def signup_page(request: Request, user=Depends(optional_user)):
    if user:
        return RedirectResponse("/dashboard", status_code=303)
    return pages.TemplateResponse(request, "signup.html", {"error": "", "form": {}})


@app.post("/signup", response_class=HTMLResponse)
def signup(request: Request, full_name: str = Form(""), email: str = Form(""), password: str = Form(""),
           db: Session = Depends(get_db)):
    full_name, email = full_name.strip(), email.strip().lower()
    error = ""
    if not full_name:
        error = "Please enter your name."
    elif "@" not in email or "." not in email:
        error = "Please enter a valid email address."
    elif len(password) < 8:
        error = "Password must be at least 8 characters."
    elif len(password.encode()) > 72:
        error = "Password must be 72 characters or fewer."
    elif db.query(models.User).filter_by(email=email).first():
        error = "That email already has an account. Try logging in."
    if error:
        return pages.TemplateResponse(request, "signup.html", {"error": error, "form": {"full_name": full_name, "email": email}},
                                      status_code=400)
    user = models.User(email=email, full_name=full_name, password_hash=hash_password(password))
    db.add(user)
    db.commit()
    new_portfolio(db, user)
    return start_session(user)


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request, user=Depends(optional_user)):
    if user:
        return RedirectResponse("/dashboard", status_code=303)
    return pages.TemplateResponse(request, "login.html", {"error": "", "email": ""})


@app.post("/login", response_class=HTMLResponse)
def login(request: Request, email: str = Form(""), password: str = Form(""), db: Session = Depends(get_db)):
    email = email.strip().lower()
    user = db.query(models.User).filter_by(email=email).first()
    if not user or not verify_password(password, user.password_hash):
        return pages.TemplateResponse(request, "login.html", {"error": "Wrong email or password.", "email": email},
                                      status_code=400)
    return start_session(user)


@app.get("/logout")
def logout():
    resp = RedirectResponse("/", status_code=303)
    resp.delete_cookie(COOKIE)
    return resp


# ---------- logged-in pages ----------
@app.get("/dashboard", response_class=HTMLResponse)
def dashboard(request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    items = db.query(models.Portfolio).filter_by(user_id=user.id).order_by(models.Portfolio.updated_at.desc()).all()
    return pages.TemplateResponse(request, "dashboard.html", {"user": user, "portfolios": items})


@app.post("/portfolios")
def create_portfolio(user=Depends(current_user), db: Session = Depends(get_db)):
    p = new_portfolio(db, user)
    return RedirectResponse(f"/editor/{p.id}", status_code=303)


@app.post("/portfolios/{pid}/rename")
def rename_portfolio(pid: int, title: str = Form(""), user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    title = " ".join(title.split())[:120]
    if title:
        p.title = title
        db.commit()
    return RedirectResponse("/dashboard", status_code=303)


@app.post("/portfolios/{pid}/duplicate")
def duplicate_portfolio(pid: int, user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    copy = models.Portfolio(user_id=user.id, template_id=p.template_id, title=f"{p.title} (copy)"[:120],
                            content=deepcopy(p.content), theme=deepcopy(p.theme))
    db.add(copy)
    db.commit()
    return RedirectResponse("/dashboard", status_code=303)


@app.post("/portfolios/{pid}/delete")
def delete_portfolio(pid: int, user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    for g in db.query(models.GeneratedSite).filter_by(portfolio_id=p.id):
        Path(g.zip_path).unlink(missing_ok=True)
        db.delete(g)
    db.delete(p)
    db.commit()
    return RedirectResponse("/dashboard", status_code=303)


@app.get("/editor/{pid}", response_class=HTMLResponse)
def editor(pid: int, request: Request, user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    return pages.TemplateResponse(request, "editor.html", {
        "portfolio": p, "content": PortfolioContent.model_validate(p.content).model_dump(), "current": p.template.slug, "templates": list_templates(),
    })


# ---------- API ----------
@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/templates")
def templates():
    return list_templates()


@app.post("/api/preview", response_class=HTMLResponse)
def preview(req: PreviewRequest):
    """The editor calls this on every change; the HTML goes into the preview iframe."""
    try:
        return render_site(req.template, req.content.model_dump(), inline_assets=True)
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/portfolio/{pid}")
def read_portfolio(pid: int, user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    return {"id": p.id, "template": p.template.slug, "content": p.content}


@app.put("/api/portfolio/{pid}")
def save_portfolio(pid: int, req: SaveRequest, user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    tpl = db.query(models.Template).filter_by(slug=req.template).first()
    if not tpl:
        raise HTTPException(400, "Unknown template")
    p.template_id = tpl.id
    p.content = req.content.model_dump()
    db.commit()
    return {"saved": True}


@app.get("/api/portfolio/{pid}/export")
def export(pid: int, user=Depends(current_user), db: Session = Depends(get_db)):
    p = get_portfolio(db, pid, user)
    data = build_zip(p.template.slug, p.content)
    path = settings.generated_dir / f"portfolio-{p.id}.zip"
    path.write_bytes(data)
    db.add(models.GeneratedSite(portfolio_id=p.id, zip_path=str(path)))
    db.commit()
    return Response(data, media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="portfolio-{p.id}.zip"'})


@app.post("/api/resume")
async def upload_resume(file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(400, "Please upload a PDF")
    dest = settings.uploads_dir / f"{uuid4().hex}.pdf"
    dest.write_bytes(await file.read())
    try:
        parsed = parse_resume(dest)
    except Exception:
        dest.unlink(missing_ok=True)
        raise HTTPException(400, "We couldn't read that PDF. Is it a scanned image or password-protected?")
    db.add(models.Resume(user_id=user.id, file_path=str(dest), original_name=file.filename, parsed_data=parsed))
    db.commit()
    return parsed


# ---------- project photos ----------
IMAGE_TYPES = {  # file signature -> extension
    b"\x89PNG\r\n\x1a\n": "png", b"\xff\xd8\xff": "jpg", b"GIF87a": "gif", b"GIF89a": "gif",
}
MAX_IMAGE = 3 * 1024 * 1024
MEDIA_RE = re.compile(r"^[a-f0-9]{32}\.(png|jpg|gif|webp)$")


def image_extension(data: bytes) -> str | None:
    for sig, ext in IMAGE_TYPES.items():
        if data.startswith(sig):
            return ext
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


@app.post("/api/upload-image")
async def upload_image(file: UploadFile = File(...), user=Depends(current_user)):
    data = await file.read(MAX_IMAGE + 1)
    if len(data) > MAX_IMAGE:
        raise HTTPException(400, "Image is too big (3 MB maximum)")
    ext = image_extension(data)  # check the real file contents, not just the name
    if not ext:
        raise HTTPException(400, "Please upload a PNG, JPG, GIF or WebP image")
    name = f"{uuid4().hex}.{ext}"
    (settings.images_dir / name).write_bytes(data)
    return {"filename": name}


@app.get("/media/{name}")
def media(name: str):
    if not MEDIA_RE.match(name) or not (settings.images_dir / name).is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(settings.images_dir / name)
