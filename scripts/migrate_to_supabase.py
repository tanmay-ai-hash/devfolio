"""Copies a local data folder (accounts, sites, photos) into Supabase. The folder itself is only read.

    python scripts/migrate_to_supabase.py data --dry-run
    python scripts/migrate_to_supabase.py data

DATABASE_URL, SUPABASE_URL and SUPABASE_SERVICE_KEY come from the environment or from .env.supabase next to run.py.
Run supabase/schema.sql there first, and stop the local app. Running it again only copies what is not there yet:
rows already online are left as they are, and anything deleted online since the last run comes back."""
import argparse
import json
import os
import sqlite3
import sys
from datetime import timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if __name__ == "__main__":  # before the app is imported, because that reads the settings
    sys.path.insert(0, str(ROOT))
    os.environ.setdefault("DEVFOLIO_ENV_FILE", str(ROOT / ".env.supabase"))
    os.environ["VERCEL"] = "1"  # all Supabase settings must then be there, and the app writes nothing to this disk
    os.environ["SECRET_KEY"] = "not used here"

import httpx
from sqlalchemy import create_engine, insert, inspect, select, text
from sqlalchemy.exc import SQLAlchemyError

try:
    from app import storage
    from app.database import engine
    from app.models import Image, Site, User
    from app.routes.uploads import IMAGE_NAME, IMAGE_TYPES
except RuntimeError as e:  # a setting is missing
    sys.exit(str(e))

TABLES = [model.__table__ for model in (User, Site, Image)]  # owners before what they own
users, sites, images = TABLES


class Stop(Exception):
    """Something the person running this has to sort out first. Never holds an email or a hash."""


def read_rows(folder: Path) -> tuple[dict, dict]:
    """Every row, and the highest id each table ever gave out."""
    path = (folder / "devfolio.db").resolve()
    if not path.is_file():
        raise Stop(f"There is no devfolio.db in {folder}")
    source = create_engine("sqlite://", creator=lambda: sqlite3.connect(f"{path.as_uri()}?mode=ro", uri=True))
    rows = {}
    try:
        with source.connect() as db:
            for table in TABLES:
                # files made by an earlier version lack some columns or tables: the defaults fill those in
                have = inspect(db).has_table(table.name) and {c["name"] for c in inspect(db).get_columns(table.name)}
                found = db.execute(select(*(c for c in table.c if c.name in have))).mappings() if have else []
                rows[table.name] = [dict(row) for row in found]
            last = dict(db.exec_driver_sql("SELECT name, seq FROM sqlite_sequence").all())
    finally:
        source.dispose()
    for row in rows["users"] + rows["sites"]:
        row.update({k: utc(v) for k, v in row.items() if k.endswith("_at")})
    return rows, last


def utc(moment):
    """SQLite forgets the timezone. The app always stores UTC."""
    return moment.replace(tzinfo=timezone.utc) if moment.tzinfo is None else moment


def not_there_yet(db, rows: dict) -> dict:
    """The rows to add. Stops when an id online belongs to someone or something else."""
    there = {row.id: utc(row.created_at) for row in db.execute(select(users.c.id, users.c.created_at))}
    emails = set(db.scalars(select(users.c.email)))
    site_there = {row.id: (row.user_id, utc(row.created_at))
                  for row in db.execute(select(sites.c.id, sites.c.user_id, sites.c.created_at))}
    image_there = dict(db.execute(select(images.c.name, images.c.user_id)).all())
    new = {"users": [r for r in rows["users"] if r["id"] not in there],
           "sites": [r for r in rows["sites"] if r["id"] not in site_there],
           "images": [r for r in rows["images"] if r["name"] not in image_there]}
    clashes = [f"account {r['id']}" for r in rows["users"] if there.get(r["id"], r["created_at"]) != r["created_at"]]
    clashes += [f"account {r['id']} (its email has another account online)" for r in new["users"] if r["email"] in emails]
    clashes += [f"site {r['id']}" for r in rows["sites"]
                if site_there.get(r["id"], (r["user_id"], r["created_at"])) != (r["user_id"], r["created_at"])]
    clashes += [f"photo {r['name']}" for r in rows["images"] if image_there.get(r["name"], r["user_id"]) != r["user_id"]]
    if clashes:
        raise Stop("Nothing was copied. These are already online as something else: " + ", ".join(clashes) +
                   ".\nDelete the accounts made online, or start with an empty project.")
    return new


def raise_sequences(db, last: dict) -> None:
    """The next id online comes after every id used here, deleted ones included. (SQLite does this by itself.)"""
    if db.dialect.name != "postgresql":
        return
    for table in (users, sites):
        sequence = db.scalar(text("SELECT pg_get_serial_sequence(:name, 'id')"), {"name": table.name})
        db.execute(text(f"SELECT setval(:sequence, greatest(:last, (SELECT max(id) FROM {table.name}), "
                        f"(SELECT last_value FROM {sequence} WHERE is_called))) "
                        f"WHERE :last > 0 OR EXISTS (SELECT FROM {table.name})"),
                   {"sequence": sequence, "last": last.get(table.name, 0)})


def migrate(folder: Path, target=engine, dry_run: bool = False, say=print) -> None:
    rows, last = read_rows(folder)
    owners = {r["id"] for r in rows["users"]}
    for name in ("sites", "images"):
        kept = [r for r in rows[name] if r["user_id"] in owners]
        if len(kept) < len(rows[name]):
            say(f"Skipping {len(rows[name]) - len(kept)} {name} whose account is gone")
        rows[name] = kept

    with target.connect() as db:
        new = not_there_yet(db, rows)

    photos = folder / "uploads" / "images"
    files = {p.name: p for p in photos.iterdir() if IMAGE_NAME.fullmatch(p.name)} if photos.is_dir() else {}
    listed = {r["name"] for r in rows["images"]}
    shown = {m.group() for r in rows["sites"] for m in IMAGE_NAME.finditer(json.dumps(r["content"]))}
    for name in sorted(listed - files.keys()):
        say(f"Photo {name} is listed but its file is missing")
    wanted = sorted(files.keys() & (listed | shown))
    if len(wanted) < len(files):
        say(f"Skipping {len(files) - len(wanted)} photo files that no account or site uses")

    # Photos first: if this stops halfway, no row online points at a photo that isn't there
    sent = 0
    for name in wanted:
        data, online = files[name].read_bytes(), storage.read(name)
        if online is None:
            if not dry_run:
                storage.save(name, data, IMAGE_TYPES[name.rsplit(".")[-1]])
            sent += 1
        elif online != data:
            raise Stop(f"Photo {name} is already online with other contents. No accounts or sites were copied.")

    if not dry_run:
        with target.begin() as db:  # all rows or none
            new = not_there_yet(db, rows)  # again: uploading may have taken a while
            for table in TABLES:
                if new[table.name]:
                    db.execute(insert(table), new[table.name])
            raise_sequences(db, last)
    verb = "Would copy" if dry_run else "Copied"
    for name in ("users", "sites", "images"):
        say(f"{verb} {len(new[name])} {name} rows ({len(rows[name]) - len(new[name])} already there)")
    say(f"{verb} {sent} photo files ({len(wanted) - sent} already there)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Copy a local data folder into Supabase.")
    parser.add_argument("folder", type=Path, help="the folder that holds devfolio.db and uploads/")
    parser.add_argument("--dry-run", action="store_true", help="only say what would be copied")
    args = parser.parse_args()
    if engine.dialect.name != "postgresql":
        sys.exit("DATABASE_URL is not a Postgres address.")
    try:
        migrate(args.folder, dry_run=args.dry_run)
    except Stop as e:
        sys.exit(str(e))
    except SQLAlchemyError as e:  # the full message can quote emails and hashes, so only its kind is shown
        code = getattr(getattr(e, "orig", None), "sqlstate", None)
        hint = {"42P01": " Run supabase/schema.sql first.", None: " Check DATABASE_URL."}.get(code, "")
        sys.exit(f"The database refused ({type(e).__name__}, code {code}). No rows were copied.{hint}")
    except httpx.HTTPStatusError as e:
        sys.exit(f"Supabase Storage answered {e.response.status_code}. Check SUPABASE_URL, SUPABASE_SERVICE_KEY and "
                 "that the bucket exists. No rows were copied; run this again to continue.")
    except httpx.HTTPError as e:
        sys.exit(f"Could not reach Supabase Storage ({type(e).__name__}). No rows were copied; run this again to continue.")


if __name__ == "__main__":
    main()
