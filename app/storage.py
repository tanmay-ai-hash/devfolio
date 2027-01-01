"""Uploaded photos: a private Supabase Storage bucket when one is set up, else a folder on this machine."""
import logging

import httpx

from .config import settings

log = logging.getLogger("uvicorn.error")


def _call(method: str, name: str, **options) -> httpx.Response:
    key = settings.supabase_key
    headers = {"apikey": key, **options.pop("headers", {})}
    if not key.startswith("sb_"):  # the older service_role keys are tokens, and go here as well
        headers["Authorization"] = f"Bearer {key}"
    url = f"{settings.supabase_url.rstrip('/')}/storage/v1/object/{settings.storage_bucket}/{name}"
    return httpx.request(method, url, headers=headers, timeout=30, **options)


def _remote() -> bool:
    return bool(settings.supabase_url and settings.supabase_key)


def _missing(r: httpx.Response) -> bool:
    """Supabase has answered 400 with the real status in the body, as well as a plain 404."""
    if r.status_code == 400:
        try:
            return str(r.json().get("statusCode")) == "404"
        except (ValueError, AttributeError):
            return False
    return r.status_code == 404


def save(name: str, data: bytes, content_type: str) -> None:
    if _remote():
        _call("POST", name, content=data, headers={"Content-Type": content_type}).raise_for_status()
    else:
        (settings.images_dir / name).write_bytes(data)


def read(name: str) -> bytes | None:
    """The photo, or None when there is no such photo. Callers check the name first."""
    if _remote():
        r = _call("GET", name)
        return None if _missing(r) else r.raise_for_status().content
    path = settings.images_dir / name
    return path.read_bytes() if path.is_file() else None


def delete(name: str) -> None:
    """Never raises: one photo that won't go must not stop the rest. The log says which one stayed."""
    try:
        if _remote():
            r = _call("DELETE", name)
            if not _missing(r):
                r.raise_for_status()
        else:
            (settings.images_dir / name).unlink(missing_ok=True)
    except (httpx.HTTPError, OSError) as e:
        log.error("Could not delete photo %s: %s", name, e)


def chunks(data: bytes, size: int = 256 * 1024):
    """For StreamingResponse: Vercel refuses answers over 4.5 MB unless they are streamed."""
    for start in range(0, len(data), size):
        yield data[start:start + size]
