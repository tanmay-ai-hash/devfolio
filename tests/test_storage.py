"""Photos in Supabase Storage (a stand-in for its REST API) and in the local folder."""
import io
import zipfile

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import storage
from app.config import settings
from app.main import app

NAME = "a" * 32 + ".png"


@pytest.fixture
def bucket(monkeypatch):
    """Answers like Supabase and keeps what was stored. .seen has every request."""
    class Bucket(dict):
        seen, missing = [], (400, {"statusCode": "404", "error": "not_found"})
    files = Bucket()
    files.seen = []

    def answer(request):
        files.seen.append(request)
        base, _, name = request.url.path.rpartition("/")
        assert request.url.host == "ref.supabase.co" and base == "/storage/v1/object/photos"
        if request.method == "POST":
            files[name] = request.read()
            return httpx.Response(200, json={"Key": name})
        if name not in files:
            return httpx.Response(files.missing[0], json=files.missing[1])
        return httpx.Response(200, content=files.pop(name) if request.method == "DELETE" else files[name])

    def call(method, url, timeout, **options):
        with httpx.Client(transport=httpx.MockTransport(answer)) as client:
            return client.request(method, url, **options)

    monkeypatch.setattr(storage.httpx, "request", call)
    monkeypatch.setattr(settings, "supabase_url", "https://ref.supabase.co/")
    monkeypatch.setattr(settings, "supabase_key", "sb_secret_test")
    monkeypatch.setattr(settings, "storage_bucket", "photos")
    return files


def test_local_folder():
    storage.save(NAME, b"photo", "image/png")
    assert (settings.images_dir / NAME).read_bytes() == storage.read(NAME) == b"photo"
    storage.delete(NAME)
    storage.delete(NAME)  # already gone is fine
    assert storage.read(NAME) is None


def test_bucket_round_trip(bucket):
    storage.save(NAME, b"photo", "image/png")
    assert bucket.seen[0].headers["content-type"] == "image/png"
    assert storage.read(NAME) == b"photo" and not (settings.images_dir / NAME).exists()
    storage.delete(NAME)
    assert not bucket
    for bucket.missing in ((400, {"statusCode": "404"}), (404, {"code": "NoSuchKey"})):
        assert storage.read(NAME) is None
        storage.delete(NAME)


def test_key_headers(bucket, monkeypatch):
    storage.read(NAME)
    assert bucket.seen[-1].headers["apikey"] == "sb_secret_test" and "authorization" not in bucket.seen[-1].headers
    monkeypatch.setattr(settings, "supabase_key", "eyJ.old.key")
    storage.read(NAME)
    assert bucket.seen[-1].headers["authorization"] == "Bearer eyJ.old.key"


def test_refusals_are_not_taken_for_missing_photos(bucket, caplog):
    for bucket.missing in ((400, {"statusCode": "403"}), (500, {})):
        with pytest.raises(httpx.HTTPStatusError):
            storage.read(NAME)
        storage.delete(NAME)  # logged, not raised
        assert NAME in caplog.text
        caplog.clear()


def test_upload_show_zip_and_account_deletion_through_the_bucket(bucket):
    client = TestClient(app)
    password = "long-enough-1"
    assert client.post("/api/auth/signup", json={"full_name": "Asha", "email": "bucket@example.com",
                                                 "password": password}).status_code == 201
    out = io.BytesIO()
    Image.effect_noise((2200, 2200), 90).save(out, "PNG", compress_level=1)
    big = out.getvalue()
    assert 3 * 1024 * 1024 < len(big)
    small = io.BytesIO()
    Image.new("RGB", (8, 8)).save(small, "PNG")
    name = client.post("/api/upload-image", files={"file": ("a.png", small.getvalue())}).json()["name"]
    assert list(bucket) == [name]
    bucket[name] = big  # a large answer, whatever the upload limit
    shown = client.get(f"/media/{name}")
    assert shown.content == big and shown.headers["content-type"] == "image/png"
    assert "content-length" not in shown.headers  # streamed, so Vercel's 4.5 MB limit does not apply
    site = client.post("/api/sites", json={"content": {"photo": name}}).json()["id"]
    made = client.get(f"/api/sites/{site}/export")
    assert zipfile.ZipFile(io.BytesIO(made.content)).read(f"assets/img/{name}") == big
    assert "content-length" not in made.headers
    assert client.request("DELETE", "/api/auth/account", json={"password": password}).status_code == 204
    assert not bucket


@pytest.mark.parametrize("url", ["/api/resume", "/api/upload-image"])
def test_uploads_stop_at_4_mb(url):
    client = TestClient(app)
    client.post("/api/auth/signup", json={"full_name": "Asha", "email": f"cap{len(url)}@example.com", "password": "long-enough-1"})
    r = client.post(url, files={"file": ("a", b"%PDF-" + b"0" * (4 * 1024 * 1024))})
    assert r.status_code == 413 and "4 MB" in r.json()["detail"]
