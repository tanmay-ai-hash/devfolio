# DevFolio

**Your resume, but alive.** DevFolio turns a student's PDF resume into an animated portfolio website, with no code. Upload a resume, edit the details beside a live preview, pick a template, and download the finished site as plain files you can host anywhere.

![The four DevFolio templates: Velocity, Grain, Orbit and Signal](docs/screenshots/00-cover-all-templates.png)

**[Try it in your browser](https://tanmay-ai-hash.github.io/devfolio/)**

> **You're on the `gh-pages` branch.** It adds a version that runs entirely in the browser, because GitHub Pages can't run Python. There are no accounts: portfolios are saved in your browser, and resumes are read on your device and never uploaded. The pages are at the top level, their scripts are in `web/`, and they use the same `site_templates/` as the Python app.

## Features

- **Resume upload:** reads the name, email, skills, education and projects from a PDF to give you a head start.
- **Live preview:** the real site updates beside the form shortly after you stop typing.
- **Four animated templates:** switch between them at any time without losing your content.
- **Styling:** five accent colours plus a custom one, project photos, and switches for the Projects, Education and Skills sections.
- **Autosave:** changes save on their own, with a status light and automatic retry.
- **Several portfolios per account:** create, rename, duplicate and delete them from a dashboard.
- **Zip export:** `index.html`, CSS, JavaScript and photos, with hosting instructions inside.

| Template | Look |
| --- | --- |
| Velocity | Huge type, a moving banner that speeds up as you scroll, custom cursor |
| Grain | Magazine layout with serif type on a paper texture |
| Orbit | Deep space, with a planet in your accent colour and glass cards |
| Signal | A terminal window with typed text, using no animation libraries |

## Screenshots

| Landing page | Editor with live preview |
| --- | --- |
| ![Landing page with the headline "Your resume, but alive."](docs/screenshots/01-landing-page.png) | ![Form on the left, live site on the right](docs/screenshots/03-editor-live-preview.png) |

| Filled in from a resume | Style tab |
| --- | --- |
| ![Skills, projects and education filled in from a PDF](docs/screenshots/04-resume-filled.png) | ![Accent colours and template picker](docs/screenshots/05-style-tab.png) |

| Velocity | Grain |
| --- | --- |
| ![Velocity template](docs/screenshots/07-template-velocity.png) | ![Grain template](docs/screenshots/08-template-grain.png) |

| Orbit | Signal |
| --- | --- |
| ![Orbit template](docs/screenshots/09-template-orbit.png) | ![Signal template](docs/screenshots/10-template-signal.png) |

<details>
<summary>More screenshots</summary>

| Dashboard | Projects section of a generated site |
| --- | --- |
| ![Dashboard with three portfolios](docs/screenshots/02-dashboard.png) | ![Selected work section](docs/screenshots/06-projects-section.png) |

| Phone: landing | Phone: editor |
| --- | --- |
| ![Landing page on a phone](docs/screenshots/11-phone-landing.png) | ![Editor on a phone](docs/screenshots/12-phone-editor.png) |

</details>

The portfolios in the screenshots are sample content.

## Tech stack

| Layer | Tools |
| --- | --- |
| Back end | Python, FastAPI, Uvicorn, Pydantic |
| Database | SQLite through SQLAlchemy |
| Pages and generated sites | Jinja2 |
| Login | bcrypt password hashes, JWT in an httpOnly cookie |
| Resume reading | pdfplumber and rules (not AI) |
| Front end | HTML, CSS, plain JavaScript |
| Animation | GSAP, ScrollTrigger, Lenis |
| Tests | pytest |

## Run it locally

You need Python 3.11 or newer and an internet connection for the packages, fonts and animation libraries.

### Windows (PowerShell)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

If PowerShell refuses to activate, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once and try again.

### macOS and Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

Then open <http://127.0.0.1:8000>. Sign up, or log in with the demo account:

| Email | Password |
| --- | --- |
| `demo@example.com` | `demo1234` |

To try the resume upload, choose [`docs/sample-resume.pdf`](docs/sample-resume.pdf) in the editor.

The database, `devfolio.db`, is created on the first start with three sample portfolios. To start fresh, stop the server and delete that file. This erases every account and portfolio in it.

## Tests

With the virtual environment active:

```bash
pytest -q
```

The 26 tests cover accounts, access rules, saving, export, uploads, the resume parser and error pages. They use a temporary database, so your own data is never touched.

## How it works

1. The editor collects the form into one JSON object and sends it to `POST /api/preview`.
2. Pydantic checks the data, and Jinja2 fills in the chosen template.
3. The finished page is shown in the preview frame.
4. Export uses the same renderer, so the download matches the preview.

Portfolio content is stored as JSON, so a new field needs no database change.

### Project layout

```
app/main.py             routes, demo data, error pages
app/auth.py             password hashing and login token
app/models.py           database tables
app/schemas.py          the fields a portfolio can contain
app/services/           renderer, zip exporter, resume parser
app/templates/          DevFolio's own pages
app/static/             CSS and the editor script
site_templates/<name>/  one folder per portfolio design
tests/                  pytest suite
docs/                   screenshots and a sample resume
```

With the server running, interactive API docs are at `/docs`.

### Add a template

1. Copy `site_templates/velocity` to a new folder, using a lowercase name.
2. Edit `schema.json`, `layout.html`, `style.css` and `motion.js`. Keep the `{% if inline %}` blocks, because the preview and the export both need them.
3. Restart the server. The template appears in the editor on its own.
4. For its small picture in the editor, add a `.th-<name>` style to `app/static/editor.css`.

## Security

- Passwords are stored as salted bcrypt hashes.
- The login cookie can't be read by page scripts and expires after 7 days.
- Each portfolio can only be opened, changed or exported by its owner.
- Photos are checked by their contents, limited to 3 MB and saved under random names.

### Before you put it online

DevFolio is a working prototype for local use. Before hosting it:

1. Set `SECRET_KEY` in `.env` to a long random value. The one in `.env.example` is public.
2. Remove the demo account, because its password is public.
3. Serve it over HTTPS and mark the login cookie as `Secure`.
4. Add a limit on login attempts, CSRF tokens and a size limit for resume uploads.
5. Allow only `http` and `https` project links.

## Known limits

- The resume parser works best on simple, one-column resumes. Scanned PDFs can't be read.
- A `|` typed inside a project or education line splits it in the wrong place.
- There is no password reset or email verification.
- Generated sites need internet for their fonts, and for the animations in Velocity, Grain and Orbit.
- Uploaded photos can be viewed by anyone with the link, and stay on disk after their portfolio is deleted.

## Credits

Built by Tanmay Sahoo in collaboration with a teammate for a college mini-project.
