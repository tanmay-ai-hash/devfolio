"""Accounts, sites, uploads, resume parsing and export, through the real app."""
import io
import os
import re
import subprocess
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import models, ratelimit
from app.config import BASE_DIR, settings
from app.database import SessionLocal, make_engine
from app.main import app
from app.services.resume_parser import parse_resume, parse_resume_text

PASSWORD = "longenough1"


def signup(email, name="Test Student"):
    client = TestClient(app)
    r = client.post("/api/auth/signup", json={"full_name": name, "email": email, "password": PASSWORD})
    assert r.status_code == 201, r.text
    return client


def image_bytes(fmt="PNG"):
    out = io.BytesIO()
    Image.new("RGB", (8, 8), "#ff5a36").save(out, fmt)
    return out.getvalue()


def make_pdf(items, links=()):
    """A one-page PDF: items are (x, y from the top, size, text), links are (x0, y, x1, url)."""
    esc = lambda t: t.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")
    stream = "".join(f"BT /F1 {s} Tf {x} {792 - y} Td ({esc(t)}) Tj ET\n" for x, y, s, t in items).encode("latin-1")
    annots = " ".join(f"<< /Type /Annot /Subtype /Link /Rect [{x0} {792 - y - 2} {x1} {792 - y + 10}] "
                      f"/A << /S /URI /URI ({url}) >> >>" for x0, y, x1, url in links)
    objects = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Annots [{annots}] "
               f"/Resources << /Font << /F1 5 0 R >> >> >>".encode(),
               b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"endstream",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    pdf, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(pdf)
    pdf += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    pdf += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    return pdf + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF" % (len(objects) + 1, xref)


def lines(x, y, texts, size=10):
    return [(x, y + 16 * i, size, t) for i, t in enumerate(texts)]


# ---------- pages ----------
def test_health_pages_and_static_files():
    client = TestClient(app)
    assert client.get("/health").json() == {"ok": True}
    assert client.get("/").status_code == 200
    r = client.get("/shared/api.js")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/javascript")
    for url, file in (("/login", "portal/login.html"), ("/signup", "portal/login.html"),
                      ("/dashboard", "portal/dashboard.html"),
                      ("/home", "portal/home.html"), ("/signout", "portal/signout.html"),
                      ("/account", "portal/account.html"),
                      ("/forgot", "portal/forgot.html"), ("/builder?id=12", "builder/index.html")):
        assert client.get(url).status_code == (200 if (settings.web_dir / file).is_file() else 404), url
    missing = client.get("/no-such-page")
    assert missing.status_code == 404 and "find that page" in missing.text
    assert client.get("/api/nope").json() == {"detail": "Not Found"}
    for path in ("/../app/main.py", "/%2e%2e/app/config.py", "/shared/../../run.py"):
        assert client.get(path).status_code == 404, path


def test_no_seeded_account():
    r = TestClient(app).post("/api/auth/login", json={"email": "demo@example.com", "password": "demo1234"})
    assert r.status_code == 401


# ---------- accounts ----------
def test_signup_login_logout_and_profile():
    client = signup("  Flow@Example.com ".strip())
    assert client.get("/api/auth/me").json()["user"]["email"] == "flow@example.com"
    assert client.patch("/api/auth/me", json={"full_name": "  New   Name "}).json()["user"]["full_name"] == "New Name"
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401
    r = client.post("/api/auth/login", json={"email": "FLOW@example.com", "password": PASSWORD})
    assert r.status_code == 200 and r.json()["user"]["full_name"] == "New Name"
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" not in cookie
    r = client.post("/api/auth/login", json={"email": "flow@example.com", "password": PASSWORD},
                    headers={"X-Forwarded-Proto": "https"})
    assert "secure" in r.headers["set-cookie"].lower()


def test_signup_rules():
    signup("taken@example.com")
    client = TestClient(app)
    for body, status in [({"full_name": "", "email": "a@b.co", "password": PASSWORD}, 400),
                         ({"full_name": "A", "email": "nope", "password": PASSWORD}, 400),
                         ({"full_name": "A", "email": "a@b.co", "password": "short"}, 400),
                         ({"full_name": "A", "email": "a@b.co", "password": "é" * 40}, 400),
                         ({"full_name": "A", "email": "TAKEN@example.com", "password": PASSWORD}, 409),
                         ({"full_name": 5}, 400)]:
        r = client.post("/api/auth/signup", json=body)
        assert r.status_code == status and isinstance(r.json()["detail"], str), body


def test_login_is_rate_limited():
    signup("limit@example.com")
    client = TestClient(app)
    for _ in range(8):
        assert client.post("/api/auth/login", json={"email": "limit@example.com", "password": "wrong"}).status_code == 401
    r = client.post("/api/auth/login", json={"email": "limit@example.com", "password": PASSWORD})
    assert r.status_code == 429 and "Try again" in r.json()["detail"] and r.headers["retry-after"]


def test_password_change_signs_out_other_devices():
    first = signup("pw@example.com")
    other = TestClient(app)
    other.post("/api/auth/login", json={"email": "pw@example.com", "password": PASSWORD})
    assert first.post("/api/auth/password", json={"current": "wrong", "new": "anotherpass1"}).status_code == 400
    assert first.post("/api/auth/password", json={"current": PASSWORD, "new": "anotherpass1"}).status_code == 204
    assert first.get("/api/auth/me").status_code == 200
    assert other.get("/api/auth/me").status_code == 401
    assert other.post("/api/auth/login", json={"email": "pw@example.com", "password": "anotherpass1"}).status_code == 200


def test_delete_account_removes_sites_and_photos():
    client = signup("gone@example.com")
    sid = client.post("/api/sites", json={}).json()["id"]
    name = client.post("/api/upload-image", files={"file": ("a.png", image_bytes())}).json()["name"]
    assert client.request("DELETE", "/api/auth/account", json={"password": "wrong"}).status_code == 400
    old_cookie = client.cookies.get("access_token")
    assert client.request("DELETE", "/api/auth/account", json={"password": PASSWORD}).status_code == 204
    assert not (settings.images_dir / name).exists()
    stale = TestClient(app)
    stale.cookies.set("access_token", old_cookie)
    assert stale.get("/api/auth/me").status_code == 401
    fresh = signup("gone@example.com")
    assert fresh.get("/api/sites").json() == []
    assert fresh.get(f"/api/sites/{sid}").status_code == 404


# ---------- sites ----------
def test_everything_private_needs_login():
    client = TestClient(app)
    for method, url in [("get", "/api/sites"), ("post", "/api/sites"), ("get", "/api/sites/1"), ("put", "/api/sites/1"),
                        ("delete", "/api/sites/1"), ("post", "/api/sites/1/duplicate"), ("get", "/api/sites/1/export"),
                        ("post", "/api/preview"), ("post", "/api/resume"), ("post", "/api/upload-image")]:
        kwargs = {"json": {}} if method in ("post", "put") else {}
        if url in ("/api/resume", "/api/upload-image"):
            kwargs = {"files": {"file": ("a", b"x")}}
        assert getattr(client, method)(url, **kwargs).status_code == 401, url


def test_templates_are_public():
    designs = TestClient(app).get("/api/templates").json()
    assert {"velocity", "vinyl", "orbit", "signal", "reel", "blueprint"} <= {d["slug"] for d in designs}


def test_site_crud():
    client = signup("crud@example.com", "Crud Person")
    site = client.post("/api/sites", json={}).json()
    assert set(site) == {"id", "title", "template", "content", "created_at", "updated_at"}
    assert site["title"] == "Crud Person's portfolio" and site["template"] == "velocity"
    assert site["content"]["name"] == "Crud Person" and site["content"]["email"] == "crud@example.com"
    second = client.post("/api/sites", json={"title": " Two ", "template": "orbit", "content": {"headline": "Hi"}}).json()
    assert second["title"] == "Two" and second["content"]["headline"] == "Hi"
    assert second["content"]["name"] == "Crud Person"

    url = f"/api/sites/{site['id']}"
    saved = client.put(url, json={"title": "Renamed"}).json()
    assert saved["title"] == "Renamed" and saved["content"] == site["content"]
    saved = client.put(url, json={"template": "vinyl", "content": {**site["content"], "skills": ["Go"]}}).json()
    assert saved["template"] == "vinyl" and client.get(url).json()["content"]["skills"] == ["Go"]
    listed = client.get("/api/sites").json()
    assert [s["id"] for s in listed] == [site["id"], second["id"]]  # newest change first
    assert set(listed[0]) == {"id", "title", "template", "name", "accent", "created_at", "updated_at"}

    copy = client.post(f"{url}/duplicate")
    assert copy.status_code == 201 and copy.json()["title"] == "Renamed (copy)"
    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert len(client.get("/api/sites").json()) == 2


def test_bad_site_requests():
    client = signup("bad@example.com")
    sid = client.post("/api/sites", json={}).json()["id"]
    assert client.post("/api/sites", json={"template": "../x"}).status_code == 400
    assert client.put(f"/api/sites/{sid}", json={"template": "nope"}).status_code == 400
    assert client.put(f"/api/sites/{sid}", json={"title": "   "}).status_code == 400
    r = client.put(f"/api/sites/{sid}", json={"content": {"skills": "not a list"}})
    assert r.status_code in (200, 400)  # schemas may tidy it or refuse it, never crash
    for number in (2**31, 10**12, 10**30):  # past what an id column holds
        assert client.get(f"/api/sites/{number}").status_code == 404
    huge = client.put(f"/api/sites/{sid}", content=b"x" * (2 * 1024 * 1024), headers={"Content-Type": "application/json"})
    assert huge.status_code == 413 and huge.json()["detail"]


def test_other_peoples_sites_are_404():
    owner = signup("owner@example.com")
    sid = owner.post("/api/sites", json={"title": "Mine"}).json()["id"]
    intruder = signup("intruder@example.com")
    url = f"/api/sites/{sid}"
    assert intruder.get(url).status_code == 404
    assert intruder.put(url, json={"title": "hacked"}).status_code == 404
    assert intruder.post(f"{url}/duplicate").status_code == 404
    assert intruder.get(f"{url}/export").status_code == 404
    assert intruder.delete(url).status_code == 404
    assert intruder.get("/api/sites").json() == []
    assert owner.get(url).json()["title"] == "Mine"


def test_preview_and_export():
    client = signup("export@example.com")
    name = client.post("/api/upload-image", files={"file": ("a.png", image_bytes())}).json()["name"]
    content = {"name": "Riya <script>x</script>", "projects": [{"title": "Proj", "image": name}]}
    preview = client.post("/api/preview", json={"template": "velocity", "content": content})
    assert preview.status_code == 200 and preview.headers["content-type"].startswith("text/html")
    assert "Riya &lt;script&gt;" in preview.text and f"/media/{name}" in preview.text
    assert client.post("/api/preview", json={"template": "../secrets", "content": {}}).status_code == 400
    sid = client.post("/api/sites", json={"title": 'My "best" / site', "content": content}).json()["id"]
    r = client.get(f"/api/sites/{sid}/export")
    assert r.headers["content-disposition"] == 'attachment; filename="my-best-site.zip"'
    z = zipfile.ZipFile(io.BytesIO(r.content))
    assert {"index.html", f"assets/img/{name}"} <= set(z.namelist())
    assert "Riya &lt;script&gt;" in z.read("index.html").decode()


def test_export_cannot_reach_other_files():
    client = signup("path@example.com")
    content = {"projects": [{"title": "x", "image": "../../secret_key"}], "photo": "../../devfolio.db"}
    sid = client.post("/api/sites", json={"content": content}).json()["id"]
    names = zipfile.ZipFile(io.BytesIO(client.get(f"/api/sites/{sid}/export").content)).namelist()
    assert not any("secret" in n or ".db" in n for n in names)


# ---------- uploads ----------
@pytest.mark.parametrize("fmt,ext", [("PNG", "png"), ("JPEG", "jpg"), ("GIF", "gif"), ("WEBP", "webp")])
def test_image_upload_goes_by_content(fmt, ext):
    client = signup(f"img-{ext}@example.com")
    data = image_bytes(fmt)
    r = client.post("/api/upload-image", files={"file": ("wrong-name.txt", data)})
    assert r.status_code == 200 and r.json()["name"].endswith("." + ext)
    stored = Image.open(io.BytesIO(client.get(r.json()["url"]).content))
    assert (stored.format, stored.size) == (fmt, (8, 8))


def test_image_upload_limits():
    client = signup("imglimit@example.com")
    for data in (b"<script>alert(1)</script>", b"\x89PNG\r\n\x1a\n" + b"\0" * 40, image_bytes("BMP")):
        assert client.post("/api/upload-image", files={"file": ("a.png", data, "image/png")}).status_code == 400
    for size in (4 * 1024 * 1024 + 1, 6 * 1024 * 1024):  # just over, and far over
        r = client.post("/api/upload-image", files={"file": ("a.png", image_bytes() + b"\0" * size)})
        assert r.status_code == 413 and "too big" in r.json()["detail"]
    assert client.get("/media/notahash.png").status_code == 404
    assert client.get("/media/..%2f..%2fsecret_key").status_code == 404


def test_chunked_upload_without_length_is_stopped():
    client = signup("chunk@example.com")
    def body():
        yield b'--b\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n'
        for _ in range(8):
            yield b"0" * (1024 * 1024)
        yield b"\r\n--b--\r\n"
    r = client.post("/api/resume", content=body(), headers={"Content-Type": "multipart/form-data; boundary=b"})
    assert r.status_code == 413


def test_resume_upload():
    client = signup("cv@example.com")
    pdf = make_pdf(
        [(40, 50, 22, "Asha Example"), *lines(40, 74, ["asha@example.com | LinkedIn"]),
         *lines(40, 110, ["Skills", "Languages: Python, SQL", "Projects", "Campus Map", "- Guides new students around."])],
        links=[(130, 74, 190, "https://linkedin.com/in/asha")])
    r = client.post("/api/resume", files={"file": ("resume.bin", pdf)})
    assert r.status_code == 200, r.text
    content = r.json()["content"]
    assert content["name"] == "Asha Example" and content["email"] == "asha@example.com"
    assert content["skills"] == ["Python", "SQL"] and content["projects"][0]["title"] == "Campus Map"
    assert content["links"] == [{"label": "LinkedIn", "url": "https://linkedin.com/in/asha"}]
    assert r.json()["filled"] == list(content)
    assert "headline" not in content and "phone" not in content  # nothing invented
    assert client.get("/api/sites").json() == []
    assert not list(settings.data_dir.rglob("*.pdf"))  # the resume is not kept


def test_resume_upload_rules():
    client = signup("cvbad@example.com")
    def post(data):
        return client.post("/api/resume", files={"file": ("cv.pdf", data, "application/pdf")})
    assert post(b"this is not a pdf").status_code == 400
    assert post(b"%PDF-1.4 broken").status_code == 400
    assert "scanned" in post(make_pdf([])).json()["detail"]
    assert post(b"%PDF-" + b"0" * (4 * 1024 * 1024 + 1)).status_code == 413


# ---------- the parser ----------
def test_two_columns_are_not_mixed():
    left = ["Skills", "Python", "JavaScript", "Docker", "Figma", "Education", "Example Institute",
            "B.Tech 2023 - 2027", "Interests", "Playing chess on weekends"]
    right = ["Experience", "Software Intern at Acme Labs", "Jun 2025 - Aug 2025", "- Built the internal report tool",
             "- Wrote the tests for it", "Projects", "Campus Map", "- Guides new students around campus", "Study Buddy",
             "- Matches people into study groups"]
    pdf = make_pdf([(40, 50, 22, "Asha Example"), *lines(40, 120, left), *lines(320, 120, right)])
    d = parse_resume(io.BytesIO(pdf))
    assert d["skills"] == ["Python", "JavaScript", "Docker", "Figma"]
    assert d["experience"] == [{"role": "Software Intern", "place": "Acme Labs", "years": "Jun 2025 - Aug 2025",
                                "description": "Built the internal report tool Wrote the tests for it"}]
    assert [p["title"] for p in d["projects"]] == ["Campus Map", "Study Buddy"]
    assert d["education"] == [{"institution": "Example Institute", "degree": "B.Tech", "years": "2023 - 2027"}]


FULL_RESUME = """RAVI KUMAR
Computer Science Student | Backend Developer
Pune, India | +91 98765 43210 | ravi.k@example.com
linkedin.com/in/ravik | github.com/ravik
Summary
Third year student who likes building APIs.
Experience
Software Engineering Intern, Acme Labs    Jun 2025 - Aug 2025
• Built a REST API with Node.js and socket.io that cut report
  time for the ops team.
Developer Student Club | Core Member | 2024 - Present
Projects
Chat App | FastAPI, React | GitHub
• Real-time chat with rooms
Marks Analyser - Turns exam PDFs into charts (May 2024)
Tech Stack: Python, pandas
https://github.com/ravik/marks
Education
B.Tech in Computer Science | Example Institute of Technology | 2023 - 2027 | CGPA: 8.9/10
Class XII, CBSE, Delhi Public School, 2023
Achievements
• Winner, Smart Hack 2024 - built a ration tracker
"""


def test_parser_fills_the_fields():
    d = parse_resume_text(FULL_RESUME)
    assert (d["name"], d["headline"]) == ("Ravi Kumar", "Computer Science Student | Backend Developer")
    assert (d["location"], d["phone"], d["email"]) == ("Pune, India", "+91 98765 43210", "ravi.k@example.com")
    assert [l["label"] for l in d["links"]] == ["LinkedIn", "GitHub"]
    assert d["intro"] == "Third year student who likes building APIs."
    assert d["experience"][0]["role"] == "Software Engineering Intern" and d["experience"][0]["place"] == "Acme Labs"
    assert d["experience"][0]["description"].endswith("report time for the ops team.")
    assert d["experience"][1] == {"role": "Core Member", "place": "Developer Student Club", "years": "2024 - Present",
                                  "description": ""}
    chat, marks = d["projects"]
    assert chat["title"] == "Chat App" and chat["tags"] == ["FastAPI", "React"]
    assert marks["title"] == "Marks Analyser" and marks["link"] == "https://github.com/ravik/marks"
    assert d["education"][0] == {"institution": "Example Institute of Technology", "degree": "B.Tech in Computer Science",
                                 "years": "2023 - 2027"}
    assert d["education"][1] == {"institution": "Delhi Public School", "degree": "Class XII, CBSE", "years": "2023"}
    assert d["achievements"] == [{"title": "Winner, Smart Hack", "detail": "built a ration tracker", "years": "2024", "link": ""}]


def test_parser_reads_simple_resume():
    d = parse_resume_text("Tanmay Sahoo\ntanmay@example.com | +91 00000 00000\nEducation\nExample Institute of Technology\n"
                          "B.Tech, Computer Science 2023 - 2027\nExample Public School\nClass XII, CBSE 2021 - 2023\n"
                          "Skills\nLanguages: Python, SQL\nTools: Figma\nProjects\nChat App - real-time chat\n"
                          "- Built with FastAPI and WebSockets\nMarks Analyser\n• Turns exam PDFs into charts\n")
    assert d["skills"] == ["Python", "SQL", "Figma"]
    assert [e["years"] for e in d["education"]] == ["2023 - 2027", "2021 - 2023"]
    assert d["education"][0]["degree"] == "B.Tech, Computer Science"
    assert [p["title"] for p in d["projects"]] == ["Chat App", "Marks Analyser"]


def test_parser_invents_nothing():
    assert parse_resume_text("") == {}
    assert parse_resume_text("Asha Example") == {"name": "Asha Example"}


def test_secret_key_is_made_once(tmp_path):
    from app.config import stored_secret
    first = stored_secret(tmp_path)
    assert len(first) >= 32 and stored_secret(tmp_path) == first


# ---------- hardening ----------
def test_writes_from_other_sites_are_refused():
    client = signup("csrf@example.com")
    for origin in ("cross-site", "same-site"):
        assert client.post("/api/sites", json={}, headers={"Sec-Fetch-Site": origin}).status_code == 403
    assert client.post("/api/sites", json={}, headers={"Sec-Fetch-Site": "same-origin"}).status_code == 201
    assert client.get("/", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 200


def test_unsaveable_characters_never_crash():
    client = TestClient(app, raise_server_exceptions=False)
    headers = {"Content-Type": "application/json"}
    for url, body in (("signup", r'{"full_name":"A\ud800","email":"s@example.com","password":"longenough\ud800"}'),
                      ("signup", r'{"full_name":"A","email":"s\ud800@example.com","password":"longenough1"}'),
                      ("login", r'{"email":"s\ud800@example.com","password":"x"}')):
        assert client.post(f"/api/auth/{url}", content=body, headers=headers).status_code < 500, body
    assert client.post("/api/sites", content=r'{"title":"T\ud800"}', headers=headers).json()["title"] == "T"


def upload(client, fmt, frames, **options):
    out = io.BytesIO()
    frames[0].save(out, fmt, **options)
    sent = bytearray(out.getvalue())
    if fmt == "WEBP" and options.get("save_all"):
        sent[20] |= 0x10  # the "has see-through areas" flag, which Pillow leaves off its animations
    r = client.post("/api/upload-image", files={"file": ("a", bytes(sent))})
    assert r.status_code == 200, r.text
    stored = client.get(r.json()["url"]).content
    return stored, Image.open(io.BytesIO(stored))


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_photo_details_are_removed_and_orientation_applied(fmt):
    client = signup(f"exif-{fmt}@example.com")
    exif = Image.Exif()
    exif[0x0112] = 6  # turn a quarter clockwise to view
    exif[0x010F] = "SecretCamera"
    exif.get_ifd(0x8825)[2] = (12.0, 34.0, 56.0)  # GPS latitude
    data, stored = upload(client, fmt, [Image.new("RGB", (16, 8), "#ff5a36")], exif=exif.tobytes())
    assert stored.size == (8, 16)
    assert not dict(stored.getexif()) and b"SecretCamera" not in data


@pytest.mark.parametrize("fmt", ["PNG", "WEBP", "GIF"])
def test_transparency_and_animation_survive(fmt):
    client = signup(f"anim-{fmt}@example.com")
    frames = []
    for x in (0, 8):
        frame = Image.new("RGBA", (16, 8), (0, 0, 0, 0))
        frame.paste((255, 90, 54, 255), (x, 0, x + 8, 8))
        frames.append(frame)
    _, still = upload(client, fmt, frames[:1])
    assert still.convert("RGBA").getpixel((12, 4))[3] == 0
    extra = {"lossless": True} if fmt == "WEBP" else {"disposal": 2} if fmt == "GIF" else {}
    _, moving = upload(client, fmt, frames, save_all=True, append_images=frames[1:], duration=[70, 130], loop=0, **extra)
    assert moving.n_frames == 2 and moving.info["loop"] == 0
    for number, (clear_x, duration) in enumerate([(12, 70), (4, 130)]):
        moving.seek(number)
        assert moving.convert("RGBA").getpixel((clear_x, 4))[3] == 0
        assert moving.info["duration"] == duration


def test_oversized_pictures_are_refused(monkeypatch):
    from app.routes import uploads
    client = signup("bomb@example.com")
    monkeypatch.setattr(uploads, "MAX_ANIMATION_PIXELS", 100)
    frames = [Image.new("RGB", (8, 8), c) for c in ("red", "blue")]
    out = io.BytesIO()
    frames[0].save(out, "GIF", save_all=True, append_images=frames[1:])
    assert client.post("/api/upload-image", files={"file": ("a.gif", out.getvalue())}).status_code == 400
    monkeypatch.setattr(uploads, "MAX_PIXELS", 10)
    assert client.post("/api/upload-image", files={"file": ("a.png", image_bytes())}).status_code == 400


def test_forgotten_password_is_reset_with_the_recovery_code():
    first = TestClient(app)
    made = first.post("/api/auth/signup", json={"full_name": "R", "email": "reset@example.com", "password": PASSWORD})
    code = made.json()["recovery_code"]
    other = TestClient(app)
    body = {"email": "Reset@example.com", "code": "AAAA-AAAA-AAAA-AAAA", "new": "brand-new-pass"}
    assert other.post("/api/auth/reset", json=body).status_code == 400
    r = other.post("/api/auth/reset", json={**body, "code": code.lower().replace("-", " ")})
    assert r.status_code == 200 and r.json()["recovery_code"] != code
    assert other.get("/api/auth/me").status_code == 200
    assert first.get("/api/auth/me").status_code == 401  # old sessions end
    assert other.post("/api/auth/reset", json={**body, "code": code}).status_code == 400  # used up
    assert TestClient(app).post("/api/auth/login", json={"email": "reset@example.com", "password": "brand-new-pass"}).status_code == 200


def test_one_recovery_code_resets_only_once():
    made = TestClient(app).post("/api/auth/signup", json={"full_name": "T", "email": "twice@example.com", "password": PASSWORD})
    body = {"email": "twice@example.com", "code": made.json()["recovery_code"], "new": "brand-new-pass"}
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(lambda _: TestClient(app).post("/api/auth/reset", json=body).status_code, range(6)))
    assert sorted(answers) == [200] + [400] * 5


def test_new_recovery_code_needs_the_password():
    client = signup("newcode@example.com")
    client = client[0] if isinstance(client, tuple) else client
    assert client.post("/api/auth/recovery-code", json={"password": "wrong-password"}).status_code == 400
    assert len(client.post("/api/auth/recovery-code", json={"password": PASSWORD}).json()["recovery_code"]) == 19


# ---------- the database ----------
def test_parallel_attempts_cannot_pass_the_limit():
    def attempt(_):
        with SessionLocal() as db:
            try:
                ratelimit.hit(db, ("burst", 8), ("burst-wide", 30))
                return True
            except ratelimit.HTTPException:
                return False
    with ThreadPoolExecutor(12) as pool:
        assert sum(pool.map(attempt, range(40))) == 8
    with SessionLocal() as db:
        assert db.query(models.Attempt).count() == 16  # refused attempts are not counted


def test_attempts_run_out_and_can_be_taken_back(monkeypatch):
    clock = [1_000_000.0]
    monkeypatch.setattr(ratelimit.time, "time", lambda: clock[0])
    with SessionLocal() as db:
        ratelimit.hit(db, ("a", 2))
        clock[0] += 60
        ratelimit.hit(db, ("a", 2), ("b", 2))
        with pytest.raises(ratelimit.HTTPException) as refused:
            ratelimit.hit(db, ("b", 2), ("a", 2))
        assert refused.value.headers["Retry-After"] == str(14 * 60)
        ratelimit.forget(db, "a")
        ratelimit.hit(db, ("a", 2))
        ratelimit.clear(db, "a")
        ratelimit.hit(db, ("a", 1))
        clock[0] += ratelimit.WINDOW + 1
        ratelimit.hit(db, ("c", 1))
        assert db.query(models.Attempt).count() == 1  # everyone's old rows are cleared out
        ratelimit.hit(db, ("a", 1))


def test_visitor_address_on_vercel(monkeypatch):
    from starlette.requests import Request
    request = Request({"type": "http", "client": ("10.0.0.1", 1), "headers": [(b"x-real-ip", b"203.0.113.9")]})
    assert ratelimit.client_ip(request) == "10.0.0.1"  # anyone can send the header elsewhere
    monkeypatch.setenv("VERCEL", "1")
    assert ratelimit.client_ip(request) == "203.0.113.9"


def test_schema_file_matches_the_models():
    sql = (BASE_DIR / "supabase" / "schema.sql").read_text(encoding="utf-8")
    for table in models.Base.metadata.sorted_tables:
        made = re.search(rf"create table if not exists public\.{table.name} \((.*?)\n\);", sql, re.S).group(1)
        assert re.findall(r"^    (\w+) ", made, re.M) == [c.name for c in table.columns], table.name
        assert f"alter table public.{table.name} enable row level security;" in sql


def test_supabase_address():
    pytest.importorskip("psycopg")
    engine = make_engine("postgresql://postgres.ref:p%40ss@aws-0-eu-west-1.pooler.supabase.com:6543/postgres")
    assert engine.url.drivername == "postgresql+psycopg" and engine.url.query["sslmode"] == "require"
    assert engine.url.password == "p@ss"
    assert "sslmode" not in make_engine("postgres://u:p@localhost/x").url.query


def test_times_are_sent_as_utc():
    from app.routes.sites import iso
    assert iso(datetime(2026, 1, 1, 12)) == "2026-01-01T12:00:00Z"
    assert iso(datetime(2026, 1, 1, 12, tzinfo=timezone(timedelta(hours=5)))) == "2026-01-01T07:00:00Z"


def test_start_on_vercel_writes_nothing_and_names_what_is_missing(tmp_path):
    pytest.importorskip("psycopg")
    data = tmp_path / "data"
    env = {**os.environ, "VERCEL": "1", "DEVFOLIO_DATA": str(data), "SECRET_KEY": "x" * 40,
           "DATABASE_URL": "postgresql://u:p@localhost:1/x", "SUPABASE_URL": "https://x.supabase.co"}
    def start(**extra):
        return subprocess.run([sys.executable, "-B", "-c", "import app.main"], cwd=BASE_DIR, env={**env, **extra},
                              capture_output=True, text=True)
    assert "SUPABASE_SERVICE_KEY" in start().stderr
    started = start(SUPABASE_SERVICE_KEY="k")
    assert started.returncode == 0, started.stderr
    assert not data.exists()
