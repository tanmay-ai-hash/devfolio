"""A limit on repeated attempts, kept in the database so every running copy of the app counts together.

These functions commit, so call them when the session has no unsaved changes."""
import hashlib
import math
import os
import time

from fastapi import HTTPException, Request
from sqlalchemy import delete, func, insert, select
from sqlalchemy.orm import Session

from .models import Attempt

WINDOW = 15 * 60
UNTRACKED = {"synchronize_session": False}  # attempts are never loaded as objects


def client_ip(request: Request) -> str:
    if os.environ.get("VERCEL"):  # Vercel sets this header itself, replacing anything the visitor sent
        return request.headers.get("x-real-ip") or "unknown"
    return request.client.host if request.client else "unknown"


def _digest(key: str) -> str:
    """Keys hold emails and addresses, so only their hash is stored."""
    return hashlib.sha256(key.encode("utf-8", "replace")).hexdigest()


def _lock(db: Session, keys: list[str]) -> None:
    """Makes other requests about the same keys wait until this transaction ends."""
    if db.get_bind().dialect.name == "postgresql":
        # always in the same order, so two requests can't wait for each other
        numbers = sorted(int(key[:15], 16) for key in keys)
        db.execute(select(*[func.pg_advisory_xact_lock(n) for n in numbers]))
    # SQLite has one writer at a time: the DELETE each caller starts with is the lock


def hit(db: Session, *limits: tuple[str, int]) -> None:
    """Counts one attempt against every (key, most allowed in the window), or refuses with 429.
    Checked and counted under a lock, so a burst of parallel requests can't slip past."""
    limits = [(_digest(key), most) for key, most in limits]
    keys = [key for key, _ in limits]
    _lock(db, keys)
    now = time.time()
    db.execute(delete(Attempt).where(Attempt.key.in_(keys), Attempt.at < now - WINDOW), execution_options=UNTRACKED)
    counted = select(Attempt.key, func.count(), func.min(Attempt.at)).where(Attempt.key.in_(keys)).group_by(Attempt.key)
    used = {key: (count, oldest) for key, count, oldest in db.execute(counted)}
    for key, most in limits:
        count, oldest = used.get(key, (0, now))
        if count >= most:
            db.rollback()
            minutes = max(1, math.ceil((WINDOW - (now - oldest)) / 60))
            raise HTTPException(429, f"Too many attempts. Try again in {minutes} minutes.",
                                headers={"Retry-After": str(minutes * 60)})
    db.execute(insert(Attempt).values([{"key": key, "at": now} for key in keys]))
    # Clears out a few old rows of other keys too, skipping any that another request is busy with
    old = select(Attempt.id).where(Attempt.at < now - WINDOW).limit(100).with_for_update(skip_locked=True)
    db.execute(delete(Attempt).where(Attempt.id.in_(old)), execution_options=UNTRACKED)
    db.commit()


def forget(db: Session, key: str) -> None:
    """Takes back one attempt that turned out to be fine."""
    key = _digest(key)
    _lock(db, [key])
    newest = select(func.max(Attempt.id)).where(Attempt.key == key).scalar_subquery()
    db.execute(delete(Attempt).where(Attempt.id == newest), execution_options=UNTRACKED)
    db.commit()


def clear(db: Session, *keys: str) -> None:
    keys = [_digest(key) for key in keys]
    _lock(db, keys)
    db.execute(delete(Attempt).where(Attempt.key.in_(keys)), execution_options=UNTRACKED)
    db.commit()
