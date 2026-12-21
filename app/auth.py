"""Sign up / log in helpers. The login is a signed token (JWT) kept in an httpOnly cookie."""
from datetime import datetime, timedelta, timezone

from fastapi import Depends, Request
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from . import models
from .config import settings
from .database import get_db

pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
COOKIE = "access_token"
ALGO = "HS256"
DAYS = 7


class NeedsLogin(Exception):
    """Raised when a page or API needs a logged-in user. main.py turns it into a redirect or a 401."""


def hash_password(password: str) -> str:
    return pwd.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return pwd.verify(password, hashed)


def make_token(user_id: int) -> str:
    exp = datetime.now(timezone.utc) + timedelta(days=DAYS)
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings.secret_key, algorithm=ALGO)


def user_from_request(request: Request, db: Session):
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    try:
        user_id = int(jwt.decode(token, settings.secret_key, algorithms=[ALGO])["sub"])
    except (JWTError, KeyError, ValueError):
        return None
    return db.get(models.User, user_id)


def optional_user(request: Request, db: Session = Depends(get_db)):
    return user_from_request(request, db)


def current_user(request: Request, db: Session = Depends(get_db)):
    user = user_from_request(request, db)
    if not user:
        raise NeedsLogin()
    return user
