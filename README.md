<div align="center">

<a href="https://tanmay-ai-hash.github.io/devfolio/v2/"><img src="docs/media/banner.svg" alt="DevFolio. Resume to website, zero code." width="100%"></a>

**Turn a PDF resume into an animated portfolio website, without writing code.**

[![v1](https://img.shields.io/badge/v1-phasing_out-8a6d1d?style=flat-square)](https://tanmay-ai-hash.github.io/devfolio/)
[![v2](https://img.shields.io/badge/v2-in_progress-ff5a36?style=flat-square)](https://tanmay-ai-hash.github.io/devfolio/v2/)
![Last commit](https://img.shields.io/github/last-commit/tanmay-ai-hash/devfolio?style=flat-square&color=555555)

[**Try the builder**](https://tanmay-ai-hash.github.io/devfolio/) &nbsp;·&nbsp; [**See v2**](https://tanmay-ai-hash.github.io/devfolio/v2/) &nbsp;·&nbsp; [Documentation](#overview) &nbsp;·&nbsp; [What's new](#version-2)

</div>

> [!IMPORTANT]
> **DevFolio is moving to v2.** v1 is being phased out and gets no new features. It is still the version that builds and downloads a site today.

## Contents

[Overview](#overview) · [Demo](#demo) · [How it works](#how-it-works) · [Features](#features) · [Templates](#templates) · [Architecture](#architecture) · [Quick start](#quick-start) · [Limits](#limits) · [Version 2](#version-2)

## Overview

DevFolio is a portfolio builder for students. It reads your resume, fills in your details, and lets you edit them beside a live preview. The result downloads as plain HTML, CSS and JavaScript that you can host anywhere.

## Demo

<a href="docs/media/v1.mp4"><img src="docs/screenshots/01-landing-page.png" alt="Play the DevFolio v1 demo video" width="1600" height="900"></a>

<p align="center"><sub>DevFolio v1: landing page, editor and templates &nbsp;·&nbsp; <a href="docs/media/v1.mp4">▶ watch the 27-second video</a></sub></p>

## How it works

| 1. Upload | 2. Edit | 3. Pick | 4. Download |
| :-: | :-: | :-: | :-: |
| Your PDF resume | Beside a live preview | A template | A zip you can host anywhere |

## Features

| Feature | What you get |
| :-- | :-- |
| **Resume upload** | Name, email, skills, education and projects read from your PDF |
| **Live preview** | The real site updates as you type |
| **Styling** | Five accent colours plus a custom one, project photos, section switches |
| **Autosave** | Changes save on their own |
| **Dashboard** | Several portfolios per account: create, rename, duplicate, delete |
| **Export** | A zip with your site and hosting instructions |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/03-editor-live-preview.png" alt="Editor with live preview" width="1600" height="900"></td>
<td width="50%"><img src="docs/screenshots/04-resume-filled.png" alt="Form filled in from a resume" width="1600" height="900"></td>
</tr>
<tr>
<td align="center"><sub>Editor with live preview</sub></td>
<td align="center"><sub>Filled in from a resume</sub></td>
</tr>
</table>

## Templates

<table>
<tr>
<td width="50%"><img src="docs/screenshots/07-template-velocity.png" alt="Velocity template" width="1600" height="900"></td>
<td width="50%"><img src="docs/screenshots/08-template-grain.png" alt="Grain template" width="1600" height="900"></td>
</tr>
<tr>
<td align="center"><b>Velocity</b><br><sub>Huge type that moves with your scroll</sub></td>
<td align="center"><b>Grain</b><br><sub>A magazine layout on paper</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/09-template-orbit.png" alt="Orbit template" width="1600" height="900"></td>
<td><img src="docs/screenshots/10-template-signal.png" alt="Signal template" width="1600" height="900"></td>
</tr>
<tr>
<td align="center"><b>Orbit</b><br><sub>A planet in deep space, with glass cards</sub></td>
<td align="center"><b>Signal</b><br><sub>A terminal, for developers</sub></td>
</tr>
</table>

## Architecture

The browser sends the form to FastAPI. Jinja2 renders the preview, and the same renderer builds the zip, so the download matches what you saw.

| Layer | Tools |
| :-- | :-- |
| Back end | Python, FastAPI, Pydantic |
| Data | SQLite, SQLAlchemy |
| Front end | HTML, CSS, JavaScript, GSAP, Lenis |
| Security | bcrypt password hashes, httpOnly login cookie |
| Tests | pytest |

The [online version](https://tanmay-ai-hash.github.io/devfolio/) runs entirely in your browser: no account, and your resume is never uploaded.

## Quick start

Needs Python 3.11 or newer.

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

Open <http://127.0.0.1:8000>. On macOS or Linux, tests, demo login and security notes: see the [full guide](docs/V1.md).

## Limits

- The resume parser works best on simple, one-column resumes. Scanned PDFs can't be read.
- There is no password reset or email verification.
- It is a working prototype. Read [before you put it online](docs/V1.md#before-you-put-it-online).

---

## Version 2

A rebuild from the ground up: a new 3D landing page, six new designs, and a new builder and backend.

https://github.com/user-attachments/assets/450319bf-40dd-415a-a476-a56651652f69

<p align="center"><a href="https://tanmay-ai-hash.github.io/devfolio/v2/"><b>Open v2 →</b></a> &nbsp;·&nbsp; <a href="https://github.com/tanmay-ai-hash/devfolio/tree/v2">Source</a></p>

### What changes

| | v1 | v2 |
| :-- | :-- | :-- |
| Landing page | Introduces a tool | A 3D journey down a living tree |
| Designs | 4 templates | 6 designs, with more coming |
| Motion | Scroll effects | Part of each design's concept |
| Line-up | Velocity, Grain, Orbit, Signal | Velocity, Orbit, Signal redesigned; Vinyl, Reel, Blueprint new |

### Before and after

<table>
<tr><th>v1</th><th>v2</th></tr>
<tr><td width="50%"><img src="docs/screenshots/07-template-velocity.png" alt="Velocity in v1" width="1600" height="900"></td><td width="50%"><img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/v2/docs/v2/design-01.jpg" alt="Velocity in v2" width="1280" height="720"></td></tr>
<tr><td width="50%"><img src="docs/screenshots/09-template-orbit.png" alt="Orbit in v1" width="1600" height="900"></td><td width="50%"><img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/v2/docs/v2/design-03.jpg" alt="Orbit in v2" width="1280" height="720"></td></tr>
<tr><td width="50%"><img src="docs/screenshots/10-template-signal.png" alt="Signal in v1" width="1600" height="900"></td><td width="50%"><img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/v2/docs/v2/design-04.jpg" alt="Signal in v2" width="1280" height="720"></td></tr>
</table>

### New designs

<table>
<tr><td width="33%"><img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/v2/docs/v2/design-02.jpg" alt="Vinyl" width="1280" height="720"></td><td width="33%"><img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/v2/docs/v2/design-05.jpg" alt="Reel" width="1280" height="720"></td><td width="33%"><img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/v2/docs/v2/design-06.jpg" alt="Blueprint" width="1280" height="720"></td></tr>
<tr><td align="center"><b>Vinyl</b></td><td align="center"><b>Reel</b></td><td align="center"><b>Blueprint</b></td></tr>
</table>

### Status

| Part | State |
| :-- | :-- |
| Landing page | 🟢 Live |
| Six designs (placeholder content) | 🟢 Live |
| Builder and backend | 🟠 In progress |
| Accounts and export | ⚪ Not started |
| v1 retirement | ⚪ Once v2 can build and export |

---

<p align="center"><sub>Made by Tanmay Sahoo as part of a two-person college mini project, and built with Claude, an AI assistant.</sub></p>
