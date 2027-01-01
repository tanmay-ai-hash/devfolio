from sqlalchemy import create_engine, event, make_url
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from .config import settings


def make_engine(address: str) -> Engine:
    """No pool: each request opens one connection and closes it. Supabase's pooler does the sharing."""
    url = make_url(address)
    if url.get_backend_name() == "sqlite":
        engine = create_engine(url, poolclass=NullPool, connect_args={"check_same_thread": False})
        event.listen(engine, "connect", _sqlite_setup)
        return engine
    url = url.set(drivername="postgresql+psycopg")  # Supabase hands out plain postgresql:// addresses
    if (url.host or "").endswith((".supabase.com", ".supabase.co")) and "sslmode" not in url.query:
        url = url.update_query_dict({"sslmode": "require"})
    # The pooler may give every transaction another server connection, so prepared statements would go missing
    return create_engine(url, poolclass=NullPool, connect_args={"prepare_threshold": None, "connect_timeout": 10})


def _sqlite_setup(connection, _record):
    cursor = connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


engine = make_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def prepare():
    """Makes or updates the local SQLite file. On Postgres, supabase/schema.sql is run once by hand instead."""
    if engine.dialect.name != "sqlite":
        return
    Base.metadata.create_all(engine)
    with engine.begin() as db:  # columns that files made by an earlier version don't have yet
        have = {row[1] for row in db.exec_driver_sql("PRAGMA table_info(users)")}
        if "recovery_hash" not in have:
            db.exec_driver_sql("ALTER TABLE users ADD COLUMN recovery_hash VARCHAR(64) NOT NULL DEFAULT ''")


def get_db():
    """FastAPI dependency: one database session per request, on one connection however often it commits."""
    with engine.connect() as connection, SessionLocal(bind=connection) as db:
        yield db
