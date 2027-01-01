"""Copying a local data folder into the online database. The tests' own database and photo folder are the target."""
import hashlib
import json
import sqlite3

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, update

from app import storage
from app.auth import hash_password
from app.database import engine
from app.main import app
from app.models import Image, Site, User
from scripts.migrate_to_supabase import Stop, migrate

PHOTO, LOOSE, UNUSED, LOST = (c * 32 + ".png" for c in "bcde")
PASSWORD = "long-enough-1"
HASH = hash_password(PASSWORD)
IDS = range(9001, 9100)  # out of the way of the accounts other tests make


@pytest.fixture
def folder(tmp_path):
    """Made by hand, the way an earlier version left it: users has no recovery_hash."""
    (tmp_path / "uploads" / "images").mkdir(parents=True)
    for name in (PHOTO, LOOSE, UNUSED):
        (tmp_path / "uploads" / "images" / name).write_bytes(name.encode())
    made = "2026-03-04 05:06:07.000008"
    db = sqlite3.connect(tmp_path / "devfolio.db")
    db.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email VARCHAR(255), full_name VARCHAR(120),
            password_hash VARCHAR(255), session_version INTEGER, created_at DATETIME);
        CREATE TABLE sites (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title VARCHAR(120),
            template VARCHAR(50), content JSON, created_at DATETIME, updated_at DATETIME);
        CREATE TABLE images (name VARCHAR(40) PRIMARY KEY, user_id INTEGER, size INTEGER);""")
    db.executemany("INSERT INTO users VALUES (?,?,?,?,?,?)",
                   [(9001, "move-a@example.com", "Asha", HASH, 3, made), (9004, "move-b@example.com", "Bo", HASH, 0, made)])
    db.executemany("INSERT INTO sites VALUES (?,?,?,?,?,?,?)",
                   [(9002, 9001, "Mine", "ink", json.dumps({"name": "Zoë", "photo": LOOSE}), made, made),
                    (9003, 8999, "Nobody's", "ink", "{}", made, made)])
    db.executemany("INSERT INTO images VALUES (?,?,?)", [(PHOTO, 9001, 36), (LOST, 9001, 5)])
    db.execute("UPDATE sqlite_sequence SET seq = 9050 WHERE name = 'users'")  # 9050 was deleted
    db.commit()
    db.close()
    yield tmp_path
    with engine.begin() as target:
        target.execute(delete(Site).where(Site.user_id.in_(IDS)))
        target.execute(delete(Image).where(Image.user_id.in_(IDS)))
        target.execute(delete(User).where(User.id.in_(IDS)))
    for name in (PHOTO, LOOSE, UNUSED):
        storage.delete(name)


def rows(model, key):
    with engine.connect() as db:
        owner = model.id if model is User else model.user_id
        return [dict(r) for r in db.execute(select(model.__table__).where(owner.in_(IDS)).order_by(key)).mappings()]


def snapshot(folder):
    return {p: (p.stat().st_mtime_ns, hashlib.sha256(p.read_bytes()).hexdigest()) for p in folder.rglob("*") if p.is_file()}


def test_copies_everything_once(folder):
    before, said = snapshot(folder), []
    migrate(folder, dry_run=True, say=said.append)
    assert not rows(User, User.id) and storage.read(PHOTO) is None
    assert "Would copy 2 users rows (0 already there)" in said and "Would copy 2 photo files (0 already there)" in said

    migrate(folder, say=said.append)
    asha, bo = rows(User, User.id)
    assert (asha["id"], asha["password_hash"], asha["session_version"], asha["recovery_hash"]) == (9001, HASH, 3, "")
    assert asha["created_at"].timestamp() == bo["created_at"].timestamp()
    [site] = rows(Site, Site.id)  # not the one whose account is gone
    assert (site["id"], site["user_id"], site["content"]) == (9002, 9001, {"name": "Zoë", "photo": LOOSE})
    assert {r["name"] for r in rows(Image, Image.name)} == {PHOTO, LOST}
    assert storage.read(PHOTO) == PHOTO.encode() and storage.read(LOOSE) == LOOSE.encode()
    assert storage.read(UNUSED) is None
    assert any(LOST in line for line in said)

    client = TestClient(app)
    assert client.post("/api/auth/login", json={"email": "move-a@example.com", "password": PASSWORD}).status_code == 200
    assert client.get("/api/sites/9002").status_code == 200
    if engine.dialect.name == "postgresql":
        new = client.post("/api/auth/signup", json={"full_name": "Cy", "email": "move-c@example.com", "password": PASSWORD})
        assert new.json()["user"]["id"] > 9050  # past the deleted one too

    with engine.begin() as db:  # changed online: a second run must not undo it
        db.execute(update(User).where(User.id == 9001).values(full_name="Asha Online"))
    after = rows(User, User.id), rows(Site, Site.id), rows(Image, Image.name)
    said.clear()
    migrate(folder, say=said.append)
    assert (rows(User, User.id), rows(Site, Site.id), rows(Image, Image.name)) == after
    assert "Copied 0 users rows (2 already there)" in said and "Copied 0 photo files (2 already there)" in said
    assert snapshot(folder) == before
    assert not any("@" in line or HASH in line for line in said)


@pytest.mark.parametrize("online", [{"id": 9001, "email": "stranger@example.com"}, {"id": 9009, "email": "move-a@example.com"}])
def test_stops_before_mixing_up_accounts(folder, online):
    with engine.begin() as db:
        db.execute(User.__table__.insert(), {"full_name": "Someone", "password_hash": "x", **online})
    with pytest.raises(Stop) as stopped:
        migrate(folder)
    assert "account 9001" in str(stopped.value) and "@" not in str(stopped.value)
    assert len(rows(User, User.id)) == 1 and not rows(Site, Site.id) and storage.read(PHOTO) is None


def test_a_failed_upload_copies_no_rows_and_can_be_continued(folder, monkeypatch):
    save = storage.save

    def breaks(name, data, content_type):
        if name == LOOSE:
            raise OSError("connection lost")
        save(name, data, content_type)
    with monkeypatch.context() as m:
        m.setattr(storage, "save", breaks)
        with pytest.raises(OSError):
            migrate(folder)
    assert storage.read(PHOTO) and not rows(User, User.id)
    migrate(folder)
    assert len(rows(User, User.id)) == 2 and storage.read(LOOSE)


def test_wrong_folder(tmp_path):
    with pytest.raises(Stop):
        migrate(tmp_path)
    assert not list(tmp_path.iterdir())
