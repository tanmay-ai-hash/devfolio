"""Settings, from environment variables (or .env).

Nothing set: a SQLite file and a photo folder, kept together in one data folder that must survive restarts.
DATABASE_URL and SUPABASE_*: everything lives in Supabase, and nothing is written to disk here."""
import os
import secrets
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    secret_key: str = ""
    data_dir: Path = Field(BASE_DIR / "data", validation_alias=AliasChoices("DEVFOLIO_DATA", "data_dir"))
    site_templates_dir: Path = BASE_DIR / "site_templates"
    web_dir: Path = BASE_DIR / "web"
    images_dir: Path | None = None  # defaults to <data>/uploads/images
    database_url: str = ""  # defaults to <data>/devfolio.db
    supabase_url: str = ""
    supabase_key: str = Field("", validation_alias=AliasChoices("SUPABASE_SERVICE_KEY", "supabase_key"))
    storage_bucket: str = Field("images", validation_alias=AliasChoices("SUPABASE_BUCKET", "storage_bucket"))

    # DEVFOLIO_ENV_FILE lets the tests ignore a .env that points at the real database
    model_config = SettingsConfigDict(env_file=os.getenv("DEVFOLIO_ENV_FILE", BASE_DIR / ".env"), extra="ignore",
                                      env_ignore_empty=True)


def stored_secret(data_dir: Path) -> str:
    """The key that signs login cookies: made once, then kept next to the database."""
    path = data_dir / "secret_key"
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        pass
    else:
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_urlsafe(48))
    key = path.read_text().strip()
    if not key:
        raise RuntimeError(f"{path} is empty. Delete it and start again, or set SECRET_KEY.")
    return key


def load() -> Settings:
    s = Settings()
    needed = {"SECRET_KEY": s.secret_key, "DATABASE_URL": s.database_url, "SUPABASE_URL": s.supabase_url,
              "SUPABASE_SERVICE_KEY": s.supabase_key}
    if not os.getenv("VERCEL"):  # Vercel has no disk to fall back on, so there all four must be set
        needed = {"SECRET_KEY": s.secret_key} if s.database_url else {}
    missing = [name for name, value in needed.items() if not value]
    if missing:
        raise RuntimeError(f"Set these environment variables: {', '.join(missing)}")
    s.data_dir = s.data_dir.resolve()
    s.images_dir = s.images_dir or s.data_dir / "uploads" / "images"
    if not (s.supabase_url and s.supabase_key):
        s.images_dir.mkdir(parents=True, exist_ok=True)
    if not s.database_url:
        s.data_dir.mkdir(parents=True, exist_ok=True)
        s.database_url = f"sqlite:///{(s.data_dir / 'devfolio.db').as_posix()}"
        s.secret_key = s.secret_key or stored_secret(s.data_dir)
    return s


settings = load()
