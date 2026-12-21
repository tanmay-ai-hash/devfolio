from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    secret_key: str = "dev-only-secret"
    database_url: str = f"sqlite:///{BASE_DIR / 'devfolio.db'}"
    site_templates_dir: Path = BASE_DIR / "site_templates"
    generated_dir: Path = BASE_DIR / "generated"
    uploads_dir: Path = BASE_DIR / "uploads"
    images_dir: Path = BASE_DIR / "uploads" / "images"

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")


settings = Settings()

# Renamed from Livefolio: keep an existing database working
_old_db, _new_db = BASE_DIR / "livefolio.db", BASE_DIR / "devfolio.db"
if _old_db.exists() and not _new_db.exists():
    _old_db.rename(_new_db)
if "livefolio.db" in settings.database_url:  # an old .env still pointing at the old file
    settings.database_url = settings.database_url.replace("livefolio.db", "devfolio.db")

