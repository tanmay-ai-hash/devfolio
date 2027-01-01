"""One app: the JSON API, the uploaded photos and the static pages in web/."""
import mimetypes

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import models  # noqa: F401  (registers the tables)
from .config import settings
from .database import prepare
from .routes import auth, sites, uploads

# Some Windows machines map .js to text/plain, which stops ES modules loading
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("font/woff2", ".woff2")

prepare()

PAGES = {"/": "index.html", "/login": "portal/login.html", "/signup": "portal/login.html",
         "/dashboard": "portal/dashboard.html", "/builder": "builder/index.html",
         "/home": "portal/home.html", "/signout": "portal/signout.html",
         "/account": "portal/account.html", "/forgot": "portal/forgot.html"}
UPLOAD_PATHS = {"/api/resume": uploads.MAX_RESUME, "/api/upload-image": uploads.MAX_IMAGE}
MAX_BODY = 1024 * 1024  # everything that is not an upload


class LimitBody:
    """Stops oversized requests before they are read into memory or onto disk."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        upload = UPLOAD_PATHS.get(scope["path"])
        limit = upload + 64 * 1024 if upload else MAX_BODY  # room for the multipart wrapping
        message = f"The file is too big ({upload // uploads.MB} MB maximum)." if upload else "That request is too big."
        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > limit:
            return await JSONResponse({"detail": message}, status_code=413)(scope, receive, send)
        seen = 0

        async def counted():
            nonlocal seen
            chunk = await receive()
            seen += len(chunk.get("body", b""))
            if seen > limit:
                raise HTTPException(413, message)
            return chunk

        await self.app(scope, counted, send)


app = FastAPI(title="DevFolio", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(LimitBody)


@app.middleware("http")
async def same_origin_writes(request: Request, call_next):
    """Refuses changes sent by another site's page (the browser says where a request came from)."""
    if request.method not in ("GET", "HEAD", "OPTIONS") and \
            request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
        return JSONResponse({"detail": "That request came from another site."}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    # Private answers are never stored; pages and assets are re-checked, so a new deploy shows at once
    response.headers.setdefault("Cache-Control", "no-store" if request.url.path.startswith("/api") else "no-cache")
    return response


def error_page(status: int, title: str, heading: str) -> HTMLResponse:
    return HTMLResponse(f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark">
<title>{title} · Devfolio</title><link rel="stylesheet" href="/shared/theme.css"></head>
<body style="display:grid;place-content:center;justify-items:center;gap:28px;padding:24px;text-align:center">
<a class="wordmark" href="/">Devfolio</a><h1>{heading}</h1><a class="btn btn-primary" href="/">Back to the start</a>
</body></html>""", status_code=status)


def wants_page(request: Request) -> bool:
    return request.method in ("GET", "HEAD") and not request.url.path.startswith(("/api", "/media"))


@app.exception_handler(StarletteHTTPException)
async def errors(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404 and wants_page(request):
        return error_page(404, "Not found", "We couldn't find that page.")
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(Exception)  # the error itself is still logged
async def crashed(request: Request, exc: Exception):
    if wants_page(request):
        return error_page(500, "Something broke", "Something went wrong on our side.")
    return JSONResponse({"detail": "Something went wrong on our side. Please try again."}, status_code=500)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc: RequestValidationError):
    where = [str(p) for p in exc.errors()[0].get("loc", []) if p not in ("body", "path", "query")]
    field = f" ({'.'.join(where)})" if where else ""
    return JSONResponse({"detail": f"Something in that request was missing or not understood{field}."}, status_code=400)


@app.get("/health")
def health():
    return {"ok": True}


app.include_router(auth.router)
app.include_router(sites.router)
app.include_router(uploads.router)


def page(file: str):
    def serve():
        path = settings.web_dir / file
        if not path.is_file():
            raise HTTPException(404, "Not found")
        return FileResponse(path)
    return serve


for url, file in PAGES.items():
    app.add_api_route(url, page(file), methods=["GET", "HEAD"])

# Last, so it only answers what nothing above did
app.mount("/", StaticFiles(directory=settings.web_dir), name="web")
