from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base

# supabase/schema.sql makes the same tables on Postgres: change both together


def now():
    return datetime.now(timezone.utc)


# AUTOINCREMENT (Postgres never reuses ids anyway): an id is never handed out twice, so an old login cookie or link can't reach a newer row
NEVER_REUSE = {"sqlite_autoincrement": True}


class User(Base):
    __tablename__ = "users"
    __table_args__ = NEVER_REUSE
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    session_version: Mapped[int] = mapped_column(Integer, default=0)  # bumped to sign out other devices
    recovery_hash: Mapped[str] = mapped_column(String(64), default="")  # the code for a forgotten password
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Site(Base):
    __tablename__ = "sites"
    __table_args__ = NEVER_REUSE
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    template: Mapped[str] = mapped_column(String(50))  # folder name in site_templates/
    content: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class Image(Base):
    """Who uploaded which photo, so deleting an account removes its files."""
    __tablename__ = "images"
    name: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    size: Mapped[int] = mapped_column(Integer)


class Attempt(Base):
    """One recent login, signup or reset attempt, counted by app/ratelimit.py."""
    __tablename__ = "attempts"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), index=True)  # a hash of who and what
    at: Mapped[float] = mapped_column(Float, index=True)  # seconds since 1970
