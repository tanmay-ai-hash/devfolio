"""Passwords (bcrypt) and the login cookie (a signed token)."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from . import models
from .config import settings
from .database import get_db

COOKIE = "access_token"
ALGO = "HS256"
DAYS = 7
MAX_PASSWORD_BYTES = 72  # bcrypt ignores anything longer


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8", "replace"), bcrypt.gensalt()).decode()


_DUMMY_HASH = hash_password("no-such-account")


def verify_password(password: str, hashed: str | None) -> bool:
    """Takes the same time whether or not the account exists."""
    raw = password.encode("utf-8", "replace")
    ok = bcrypt.checkpw(raw[:MAX_PASSWORD_BYTES], (hashed or _DUMMY_HASH).encode())
    return ok and hashed is not None and len(raw) <= MAX_PASSWORD_BYTES


def is_https(request: Request) -> bool:
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    return request.url.scheme == "https" or forwarded == "https"


def start_session(request: Request, response: Response, user: models.User) -> None:
    exp = datetime.now(timezone.utc) + timedelta(days=DAYS)
    token = jwt.encode({"sub": str(user.id), "v": user.session_version, "exp": exp}, settings.secret_key, algorithm=ALGO)
    response.set_cookie(COOKIE, token, max_age=DAYS * 86400, httponly=True, samesite="lax", secure=is_https(request))


def end_session(request: Request, response: Response) -> None:
    response.delete_cookie(COOKIE, httponly=True, samesite="lax", secure=is_https(request))


def current_user(request: Request, db: Session = Depends(get_db)) -> models.User:
    try:
        claims = jwt.decode(request.cookies.get(COOKIE, ""), settings.secret_key, algorithms=[ALGO])
        user = db.get(models.User, int(claims["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        user = None
    if not user or claims.get("v") != user.session_version:
        raise HTTPException(401, "Please log in")
    return user
