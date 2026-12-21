import io
import zipfile

from fastapi.testclient import TestClient

from app.main import app
from app.services.resume_parser import parse_resume_text


def logged_in(client, email="demo@example.com", password="demo1234"):
    r = client.post("/login", data={"email": email, "password": password}, follow_redirects=False)
    assert r.status_code == 303
    return client


def test_public_pages_and_health():
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "ok"}
        assert "Your resume" in client.get("/").text
        assert client.get("/login").status_code == 200
        assert client.get("/signup").status_code == 200


def test_pages_need_login():
    with TestClient(app) as client:
        r = client.get("/dashboard", follow_redirects=False)
        assert r.status_code == 303 and r.headers["location"] == "/login"
        assert client.get("/api/portfolio/1").status_code == 401
        assert client.put("/api/portfolio/1", json={"template": "velocity", "content": {}}).status_code == 401


def test_wrong_password_rejected():
    with TestClient(app) as client:
        r = client.post("/login", data={"email": "demo@example.com", "password": "nope"})
        assert r.status_code == 400 and "Wrong email or password" in r.text


def test_signup_creates_account_and_portfolio():
    with TestClient(app) as client:
        r = client.post("/signup", data={"full_name": "Test Student", "email": "TEST-new@example.com", "password": "longenough1"},
                        follow_redirects=False)
        assert r.status_code == 303 and r.headers["location"] == "/dashboard"
        page = client.get("/dashboard")
        assert "Test Student" in page.text
        # same email again is refused
        with TestClient(app) as other:
            r2 = other.post("/signup", data={"full_name": "X", "email": "test-new@example.com", "password": "longenough1"})
            assert r2.status_code == 400 and "already has an account" in r2.text


def test_signup_validates_password():
    with TestClient(app) as client:
        r = client.post("/signup", data={"full_name": "A", "email": "a@example.com", "password": "short"})
        assert r.status_code == 400 and "at least 8" in r.text


def test_users_cannot_see_each_others_portfolios():
    with TestClient(app) as a:
        a.post("/signup", data={"full_name": "Other Person", "email": "other@example.com", "password": "longenough1"})
        # demo user's portfolio is id 1
        assert a.get("/editor/1").status_code == 404
        assert a.get("/api/portfolio/1").status_code == 404


def test_editor_preview_save_and_export():
    with TestClient(app) as client:
        logged_in(client)
        assert "tab-content" in client.get("/editor/1").text
        body = {"template": "velocity", "content": {"name": "Test Student", "headline": "Hi", "skills": ["Python"]}}
        assert client.put("/api/portfolio/1", json=body).json() == {"saved": True}
        z = zipfile.ZipFile(io.BytesIO(client.get("/api/portfolio/1/export").content))
        assert set(z.namelist()) == {"index.html", "assets/style.css", "assets/motion.js", "README.md"}
        assert "Test Student" in z.read("index.html").decode()


def test_preview_escapes_user_text_and_shows_projects():
    with TestClient(app) as client:
        r = client.post("/api/preview", json={"template": "velocity", "content": {
            "name": "Riya <script>", "headline": "Hello",
            "projects": [{"title": "Chat <b>app</b>", "description": "d", "link": ""}]}})
        assert "Riya &lt;script&gt;" in r.text
        assert "Chat &lt;b&gt;app&lt;/b&gt;" in r.text


def test_unknown_template_rejected():
    with TestClient(app) as client:
        r = client.post("/api/preview", json={"template": "../secrets", "content": {}})
        assert r.status_code == 400


def test_parser_finds_basics():
    text = "Tanmay Sahoo\ntanmay@example.com\nSkills\nPython, SQL, Figma\nProjects\nChat app"
    data = parse_resume_text(text)
    assert data["name"] == "Tanmay Sahoo"
    assert data["email"] == "tanmay@example.com"
    assert data["skills"] == ["Python", "SQL", "Figma"]


SAMPLE_RESUME = """Tanmay Sahoo
tanmay.sahoo@example.com | +91 00000 00000
Education
Example Institute of Technology
B.Tech, Computer Science 2023 - 2027
Example Public School
Class XII, CBSE 2021 - 2023
Skills
Languages: Python, SQL, JavaScript
Tools: Figma, Docker
Projects
Chat App - real-time chat with rooms
- Built with FastAPI and WebSockets
Marks Analyser
• Turns exam PDFs into charts
• Used by 3 classes
"""


def test_parser_reads_education_and_projects():
    d = parse_resume_text(SAMPLE_RESUME)
    assert d["name"] == "Tanmay Sahoo"
    assert d["email"] == "tanmay.sahoo@example.com"
    assert d["skills"] == ["Python", "SQL", "JavaScript", "Figma", "Docker"]
    assert d["education"][0] == {"institution": "Example Institute of Technology", "degree": "B.Tech, Computer Science", "years": "2023 - 2027"}
    assert d["education"][1]["institution"] == "Example Public School"
    assert d["education"][1]["years"] == "2021 - 2023"
    assert [p["title"] for p in d["projects"]] == ["Chat App", "Marks Analyser"]
    assert "FastAPI" in d["projects"][0]["description"]
    assert "exam PDFs" in d["projects"][1]["description"]


def test_demo_account_has_three_portfolios_with_education():
    with TestClient(app) as client:
        logged_in(client)
        page = client.get("/dashboard").text
        for title in ("main portfolio", "Hackathon showcase", "Internship application"):
            assert title in page
        assert "Example Institute of Technology" in client.get("/editor/1").text


def test_preview_shows_education():
    with TestClient(app) as client:
        r = client.post("/api/preview", json={"template": "velocity", "content": {"name": "A B",
            "education": [{"institution": "Uni <i>x</i>", "degree": "BSc", "years": "2020 - 2024"}]}})
        assert "Uni &lt;i&gt;x&lt;/i&gt;" in r.text and "2020 - 2024" in r.text


def test_rename_duplicate_delete():
    with TestClient(app) as client:
        client.post("/signup", data={"full_name": "Dash Board", "email": "dash@example.com", "password": "longenough1"})
        assert "Dash Board&#39;s portfolio" in client.get("/dashboard").text or "Dash Board" in client.get("/dashboard").text
        # find this user's portfolio id from the editor link
        import re
        pid = int(re.search(r'/editor/(\d+)', client.get("/dashboard").text).group(1))
        client.post(f"/portfolios/{pid}/rename", data={"title": "  My   best site "})
        assert "My best site" in client.get("/dashboard").text
        client.post(f"/portfolios/{pid}/duplicate")
        assert "My best site (copy)" in client.get("/dashboard").text
        # export once so a generated_sites row exists, then delete
        client.get(f"/api/portfolio/{pid}/export")
        client.post(f"/portfolios/{pid}/delete")
        page = client.get("/dashboard").text
        assert "My best site (copy)" in page and f"/editor/{pid}\"" not in page
        assert client.get(f"/editor/{pid}").status_code == 404


def test_cannot_rename_or_delete_someone_elses_portfolio():
    with TestClient(app) as client:
        client.post("/signup", data={"full_name": "Intruder", "email": "intruder@example.com", "password": "longenough1"})
        assert client.post("/portfolios/1/rename", data={"title": "hacked"}).status_code == 404
        assert client.post("/portfolios/1/duplicate").status_code == 404
        assert client.post("/portfolios/1/delete").status_code == 404


def test_grain_template_works_end_to_end():
    with TestClient(app) as client:
        logged_in(client)
        assert {"velocity", "grain"} <= {t["slug"] for t in client.get("/api/templates").json()}
        content = {"name": "Mira <b>K</b>", "headline": "Stories in pixels.", "skills": ["Python", "Figma"],
                   "education": [{"institution": "Uni", "degree": "BA", "years": "2020 - 2024"}],
                   "projects": [{"title": "Zine", "description": "A zine", "link": "https://example.com"}]}
        r = client.post("/api/preview", json={"template": "grain", "content": content})
        assert r.status_code == 200 and "Mira &lt;b&gt;K&lt;/b&gt;" in r.text and "Fig. 1" in r.text
        assert client.put("/api/portfolio/1", json={"template": "grain", "content": content}).json() == {"saved": True}
        z = zipfile.ZipFile(io.BytesIO(client.get("/api/portfolio/1/export").content))
        assert "Stories in pixels." in z.read("index.html").decode()
        assert "assets/style.css" in z.namelist()


def test_orbit_and_signal_templates_render_and_export():
    with TestClient(app) as client:
        logged_in(client)
        slugs = {t["slug"] for t in client.get("/api/templates").json()}
        assert {"velocity", "grain", "orbit", "signal"} <= slugs
        content = {"name": "Dev <i>One</i>", "headline": "Ship it.", "skills": ["Go"],
                   "education": [{"institution": "Uni", "degree": "BSc", "years": "2020 - 2024"}],
                   "projects": [{"title": "CLI", "description": "A tool", "link": "https://example.com"}]}
        for slug in ("orbit", "signal"):
            r = client.post("/api/preview", json={"template": slug, "content": content})
            assert r.status_code == 200 and "Dev &lt;i&gt;One&lt;/i&gt;" in r.text and "Ship it." in r.text
            assert client.put("/api/portfolio/1", json={"template": slug, "content": content}).json() == {"saved": True}
            z = zipfile.ZipFile(io.BytesIO(client.get("/api/portfolio/1/export").content))
            assert {"index.html", "assets/style.css", "assets/motion.js"} <= set(z.namelist())


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def test_section_toggles_hide_sections_and_old_content_still_renders():
    from app.services.renderer import render_site
    base = {"name": "A B", "skills": ["Go"], "projects": [{"title": "Proj", "description": "d"}],
            "education": [{"institution": "Uni", "degree": "BSc", "years": "2020"}]}
    for slug in ("velocity", "grain", "orbit", "signal"):
        full = render_site(slug, base, inline_assets=True)  # old content with no show_* keys: all sections shown
        assert "Proj" in full and "Uni" in full, slug
        off = render_site(slug, {**base, "show_projects": False, "show_education": False}, inline_assets=True)
        assert "Proj" not in off and "Uni" not in off, slug


def test_photo_upload_preview_and_export():
    with TestClient(app) as client:
        logged_in(client)
        r = client.post("/api/upload-image", files={"file": ("pic.png", PNG, "image/png")})
        assert r.status_code == 200
        name = r.json()["filename"]
        assert name.endswith(".png") and client.get(f"/media/{name}").content == PNG
        content = {"name": "A B", "projects": [{"title": "Proj", "description": "d", "image": name}]}
        preview = client.post("/api/preview", json={"template": "velocity", "content": content}).text
        assert f"/media/{name}" in preview
        client.put("/api/portfolio/1", json={"template": "velocity", "content": content})
        z = zipfile.ZipFile(io.BytesIO(client.get("/api/portfolio/1/export").content))
        assert f"assets/img/{name}" in z.namelist()
        assert f'src="assets/img/{name}"' in z.read("index.html").decode()


def test_photo_upload_rules():
    with TestClient(app) as client:
        assert client.post("/api/upload-image", files={"file": ("a.png", PNG, "image/png")}).status_code == 401
        logged_in(client)
        bad = client.post("/api/upload-image", files={"file": ("evil.png", b"<script>alert(1)</script>", "image/png")})
        assert bad.status_code == 400
        big = client.post("/api/upload-image", files={"file": ("big.png", PNG + b"\x00" * (3 * 1024 * 1024), "image/png")})
        assert big.status_code == 400
        assert client.get("/media/../config.py").status_code in (404, 422)
        assert client.get("/media/notahash.png").status_code == 404


def test_editor_page_has_picker_toggles_and_photos():
    with TestClient(app) as client:
        logged_in(client)
        page = client.get("/editor/1").text
        for slug in ("velocity", "grain", "orbit", "signal"):
            assert f'data-slug="{slug}"' in page
        assert 'name="show_projects"' in page and 'id="photos"' in page


def test_velocity_marquee_is_not_driven_by_changing_animation_duration():
    # Changing animationDuration while a CSS animation runs makes it jump. The marquee must be moved by script instead.
    from pathlib import Path
    js = Path("site_templates/velocity/motion.js").read_text(encoding="utf-8")
    assert "animationDuration" not in js and "MAX_BOOST" in js


def test_friendly_error_pages_and_bad_pdf():
    with TestClient(app) as client:
        r = client.get("/no-such-page")
        assert r.status_code == 404 and "find that page" in r.text and "<html" in r.text
        logged_in(client)
        assert client.get("/editor/99999").status_code == 404
        assert client.get("/api/portfolio/99999").json()["detail"] == "Portfolio not found"
        bad = client.post("/api/resume", files={"file": ("cv.pdf", b"this is not a pdf", "application/pdf")})
        assert bad.status_code == 400 and "couldn't read that PDF" in bad.json()["detail"]


def test_velocity_marquee_code_is_self_contained():
    from pathlib import Path
    js = Path("site_templates/velocity/motion.js").read_text(encoding="utf-8")
    assert "(function marquee()" in js  # its variables must never clash with the cursor code


def test_templates_listed_in_friendly_order():
    with TestClient(app) as client:
        assert [t["slug"] for t in client.get("/api/templates").json()][:4] == ["velocity", "grain", "orbit", "signal"]


def test_export_only_includes_uploaded_photos():
    """A made-up image path must not pull other files, such as .env or the database, into the zip."""
    from app.config import settings
    with TestClient(app) as client:
        logged_in(client)
        secret = settings.uploads_dir.parent / "private.txt"
        secret.write_text("secret")
        assert (settings.images_dir / "../../private.txt").is_file()
        pid = client.get("/dashboard").text.split('href="/editor/')[1].split('"')[0]
        before = client.get(f"/api/portfolio/{pid}").json()
        content = dict(before["content"], projects=[{"title": "x", "image": "../../private.txt"}])
        assert client.put(f"/api/portfolio/{pid}", json={"template": "velocity", "content": content}).status_code == 200
        names = zipfile.ZipFile(io.BytesIO(client.get(f"/api/portfolio/{pid}/export").content)).namelist()
        client.put(f"/api/portfolio/{pid}", json={"template": before["template"], "content": before["content"]})
        assert "private.txt" not in names and sorted(names) == ["README.md", "assets/motion.js", "assets/style.css", "index.html"]
