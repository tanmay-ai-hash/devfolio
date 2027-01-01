"""Loaded by pytest before the tests. It also lets a plain "pytest" find the app package.

Tests create accounts and sites, so they get their own temporary data folder and never read .env or the real database.
To run them on Postgres, point TEST_DATABASE_URL at an empty throwaway database."""
import atexit
import os
import shutil
import tempfile
from pathlib import Path

import pytest

_tmp = Path(tempfile.mkdtemp(prefix="devfolio-tests-"))
atexit.register(shutil.rmtree, _tmp, ignore_errors=True)

for _name in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_KEY", "SUPABASE_KEY", "SUPABASE_BUCKET", "VERCEL"):
    os.environ.pop(_name, None)
os.environ["DEVFOLIO_ENV_FILE"] = ""
os.environ["DEVFOLIO_DATA"] = str(_tmp / "data")
os.environ["SECRET_KEY"] = "test-only-secret-key-that-is-long-enough-for-hs256"
if os.getenv("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]


@pytest.fixture(scope="session", autouse=True)
def tables():
    from app.database import engine, prepare
    prepare()
    if engine.dialect.name == "postgresql":
        with engine.begin() as db:
            db.exec_driver_sql((Path(__file__).parent / "supabase" / "schema.sql").read_text(encoding="utf-8"))


@pytest.fixture(autouse=True)
def fresh_limits(tables):
    from app.database import engine
    from app.models import Attempt
    with engine.begin() as db:
        db.execute(Attempt.__table__.delete())
