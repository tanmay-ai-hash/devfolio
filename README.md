<div align="center">

<a href="https://tanmay-ai-hash.github.io/devfolio/v2/"><img src="docs/v2/banner.svg" alt="Devfolio: resume to website, zero code" width="100%"></a>

# DevFolio

**Upload your resume. Pick a design. Download a portfolio website that is yours to keep.**

[**See the landing page demo →**](https://tanmay-ai-hash.github.io/devfolio/v2/)

[How it works](#how-it-works) · [Designs](#six-designs) · [Features](#features) · [Run locally](#run-locally) · [Deploy](#deploy) · [Project layout](#project-layout)

</div>

DevFolio reads a resume PDF, fills in a portfolio site and opens it in an editor with a live preview. When you are happy, you download a zip of plain HTML, CSS and JavaScript that you can host anywhere.

> [!NOTE]
> The demo link is a **static copy of the landing page only**. The full app, with accounts and the builder, is not hosted anywhere yet. [Run it locally](#run-locally) to use it.

<img src="docs/v2/hero.jpg" alt="The landing page opening: a giant white Devfolio wordmark on black, with See the designs and Build your site buttons" width="100%">

## How it works

1. **Drop in your resume.** A text PDF, up to 4 MB. No resume to hand? Start blank.
2. **Check what was found.** Fix your name and headline. Anything the parser is unsure of is left out.
3. **Pick a design.** You can switch later without losing your content.
4. **Make it yours.** Edit the words, sections and style beside a live preview.
5. **Download the zip.** It includes steps for putting the site on Netlify or GitHub Pages.

## Six designs

Each one has its own layout, type and motion. The text shown is placeholder content.

| Velocity | Vinyl |
| :-- | :-- |
| <img src="docs/v2/design-01.jpg" alt="Velocity: huge slanted capitals over orange and grey speed lines"> | <img src="docs/v2/design-02.jpg" alt="Vinyl: a headline beside a striped record sleeve with the disc sliding out"> |
| Wide slanted type and speed lines that react to your scroll. | Your work as a record, with projects as the tracklist. |

| Orbit | Signal |
| :-- | :-- |
| <img src="docs/v2/design-03.jpg" alt="Orbit: a planet made of dots with skill labels circling it"> | <img src="docs/v2/design-04.jpg" alt="Signal: a dot-matrix headline beside initials drawn in orange characters"> |
| A particle planet with your skills circling it. | Dot-matrix headlines and a terminal that answers commands. |

| Reel | Blueprint |
| :-- | :-- |
| <img src="docs/v2/design-05.jpg" alt="Reel: a film title card with tall capitals and light beams"> | <img src="docs/v2/design-06.jpg" alt="Blueprint: a headline on a ruled grid beside an orange and grey wireframe model"> |
| A title card, a sideways strip of projects and end credits. | A set of drawings, with a wireframe model you can drag to turn. |

## Features

### The builder

- **Content:** about, projects, skills, experience, education, achievements, contact, photos and your own custom sections.
- **Sections:** drag to reorder, rename or hide any of them.
- **Style:** accent, background and text colours, light or dark, 24 fonts, sizes, corners, spacing, motion and custom CSS.
- **Preview:** desktop, phone or full size.
- **Safety net:** autosave, undo and redo, and a copy of unsaved changes kept in your browser.

Every style option works in all six designs. The full list is in [`site_templates/OPTIONS.md`](site_templates/OPTIONS.md).

### Accounts and privacy

- **Your sites in one place:** reopen, duplicate, download or delete them.
- **Password reset without email:** sign-up gives you a one-time recovery code. Using it sets a new password, signs out other devices and gives you a fresh code.
- **Resumes are not stored:** the PDF is read in memory, and only the content you save is kept.
- **Photos are cleaned:** each one is re-encoded, which removes hidden data such as GPS location.
- **Leave whenever you like:** you can delete your account from the account page.

### The landing page

Scroll down a 3D tree built in code with Three.js, past a floating screen for each design, to a laptop in the basement. Click a screen to open that design. Fast and High quality modes are included, and a plain list replaces the 3D scene where WebGL is unavailable.

| The tree | The basement |
| :-- | :-- |
| <img src="docs/v2/tree.jpg" alt="A glass screen showing the Velocity design, floating in front of a tree wrapped in white and orange particles"> | <img src="docs/v2/basement.jpg" alt="A laptop showing six designs at the foot of the tree, surrounded by resume pages, under the words Now build yours"> |

[▶ Watch the scroll through the tree](docs/v2/spiral-tree.mp4) (41 seconds, 1080p, 72 MB)

<sub>These images and the video may be from an earlier build, so small details can differ from the current code.</sub>

## Run locally

You need [Python](https://www.python.org/downloads/) 3.12 or newer and Git. There is no Node.js and no build step.

**1. Get the code**

```bash
git clone https://github.com/tanmay-ai-hash/devfolio.git
cd devfolio
```

**2. Create a virtual environment and turn it on**

Windows (PowerShell):

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

macOS or Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

**3. Install and start**

```bash
pip install -r requirements.txt
python run.py
```

Open **<http://localhost:8000>** and sign up. Accounts, sites and photos stay in a `data/` folder on your machine.

No settings are required. To change the port or the data folder, copy `.env.example` to `.env` and edit it. Three.js and the fonts load from the web, so stay online for the full look.

<details>
<summary><b>Use Docker instead</b></summary>

```bash
docker build -t devfolio .
docker run -p 8000:8000 -v devfolio-data:/data devfolio
```

The named volume keeps your accounts and sites between runs.

</details>

## Test

With the virtual environment on:

```bash
pip install -r requirements-dev.txt
python -m pytest
```

The tests cover accounts, uploads, resume parsing, rendering, export, storage and the Supabase migration. They use a temporary data folder, so your own data is not touched.

## Deploy

**Follow [`DEPLOY.md`](DEPLOY.md)** to put the full app online with Vercel and Supabase on their free plans. It takes about 30 minutes and includes moving accounts over from your computer.

Prefer a single server running the Docker image? [`HOSTING.md`](HOSTING.md) compares the options and lists what is still to do on that route.

## Project layout

```text
app/                 FastAPI backend
  routes/            accounts, sites, uploads
  services/          resume parser, site renderer, zip export
web/                 every page, in plain HTML, CSS and JavaScript
  canopy/            the 3D landing page
  portal/            login, home, my sites, account, password reset
  builder/           the editor
  previews/          sample pages shown on the landing page
  shared/            styles, motion and API helper
site_templates/      the six designs, their shared parts and OPTIONS.md
supabase/schema.sql  database tables for the online version
scripts/             copies local data to Supabase
tests/               the test suite
docs/v2/             images and video used here
run.py               starts everything
```

## Tech

| Part | Built with |
| :-- | :-- |
| Backend | Python, FastAPI, SQLAlchemy, Jinja2 |
| Resume reading | pdfplumber and hand-written rules |
| Photos | Pillow |
| Frontend | HTML, CSS and JavaScript modules, no framework |
| 3D | Three.js |
| Data | SQLite and a local folder, or Supabase Postgres and Storage |

## Looking for version 1?

It is kept on the [`v1` branch](https://github.com/tanmay-ai-hash/devfolio/tree/v1).

---

<div align="center">

Made by **Tanmay Sahoo**

</div>
