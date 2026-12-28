<div align="center">

<img src="docs/v2/banner.svg" alt="DevFolio v2. Resume to website, zero code." width="100%">

<p>
<a href="#from-basic-to-enhanced"><img alt="version: v2" src="https://img.shields.io/badge/version-v2-ff5a36?style=for-the-badge&labelColor=070707"></a>
<a href="#run-it"><img alt="landing page: live demo" src="https://img.shields.io/badge/landing_page-live_demo-ff5a36?style=for-the-badge&labelColor=070707"></a>
<a href="#builder-and-backend-work-in-progress"><img alt="builder: in progress" src="https://img.shields.io/badge/builder-in_progress-555555?style=for-the-badge&labelColor=070707"></a>
<a href="#the-spiral-tree"><img alt="3D: Three.js" src="https://img.shields.io/badge/3D-Three.js-555555?style=for-the-badge&labelColor=070707"></a>
</p>

**An end-to-end rework:** a new 3D landing page, six new designs, and a builder and backend being rebuilt from the ground up.

[The tree](#the-spiral-tree) &nbsp;·&nbsp; [Landing page](#the-new-landing-page) &nbsp;·&nbsp; [Designs](#designs) &nbsp;·&nbsp; [Overhaul](#from-basic-to-enhanced) &nbsp;·&nbsp; [Builder](#builder-and-backend-work-in-progress) &nbsp;·&nbsp; [Run it](#run-it)

</div>

> [!IMPORTANT]
> **The builder is a work in progress.** This branch is a static demo of the landing page and designs. It has no sign-up, editor or export yet. The working v1 app is on [`main`](https://github.com/tanmay-ai-hash/devfolio/tree/main).

## The spiral tree

https://github.com/user-attachments/assets/450319bf-40dd-415a-a476-a56651652f69

<div align="center">

**[▶ Watch in 1080p, 60 fps](docs/v2/spiral-tree.mp4)**

</div>

The centrepiece of v2. As you scroll, you travel down a living tree while the designs spiral around it.

- **Built in code:** the trunk, furrowed bark, boughs, leaves and wires are all generated with Three.js. No downloaded 3D model.
- **Alive:** pulses of data run along the glowing wires, and berries glow at the branch tips.
- **A story:** particles gather into the tree, and the tree grows out of an abandoned basement with a laptop that builds a site in front of you.
- **Clickable:** each floating screen opens into a live preview of that design.
- **Adapts to your machine:** choose Fast or High quality.

## The new landing page

The old landing page introduced a tool. The new one is an experience you scroll through.

It takes its inspiration from **Site of the Year and Site of the Day** award winners, and a large amount of work and creativity went into it.

| Step | What you see |
| --- | --- |
| 1. Opening | A giant *Devfolio* wordmark that breaks into particles |
| 2. Introduction | "A portfolio site, made from your resume." |
| 3. The tree | Six designs circling the spiral trunk |
| 4. The basement | The roots of the tree, and a laptop building a site |
| 5. Your turn | "Now build yours" |

The details:

- One visual language: black, white and grey with a single orange accent.
- Glass navigation with a bead that follows your pointer.
- Preview windows that grow out of the screen you click.
- Wheel, touch and keyboard controls, plus direct links to a design (`?site=03`).
- Respects reduced-motion settings, and falls back to a plain list without WebGL2.

### Down in the basement

<img src="docs/v2/basement.jpg" alt="The laptop in the basement, at the foot of the tree" width="1280" height="720">

## Designs

v1 called them *templates* and *themes*. v2 calls them **designs**, because each one is now a complete idea with its own layout, typography and motion. The text in them is placeholder content.

| Velocity | Vinyl |
| --- | --- |
| <img src="docs/v2/design-01.jpg" alt="Velocity design" width="1280" height="720"> | <img src="docs/v2/design-02.jpg" alt="Vinyl design" width="1280" height="720"> |
| A wide, slanted typeface that leans and stretches with your scroll speed. | A spinning record, with your work as a tracklist. |

| Orbit | Signal |
| --- | --- |
| <img src="docs/v2/design-03.jpg" alt="Orbit design" width="1280" height="720"> | <img src="docs/v2/design-04.jpg" alt="Signal design" width="1280" height="720"> |
| A planet made of grains, your skills circling it, clear glass panels. | An instrument panel with dot-matrix headlines and a terminal you can talk to. |

| Reel | Blueprint |
| --- | --- |
| <img src="docs/v2/design-05.jpg" alt="Reel design" width="1280" height="720"> | <img src="docs/v2/design-06.jpg" alt="Blueprint design" width="1280" height="720"> |
| A title sequence, a sideways strip of film and end credits. | A drawing set on a ruled grid, with a model you can drag to turn. |

> [!TIP]
> Run the demo and click any floating screen to open that design live.

More designs are in the works.

## From basic to enhanced

The designs were overhauled end to end.

| | v1 templates | v2 designs |
| --- | --- | --- |
| Count | 4 | 6, with more coming |
| Idea | A styled page | A distinct concept for each |
| Motion | Scroll effects | Motion that is part of the concept |
| Interaction | Mostly reading | Things to play, drag and talk to |
| Line-up | Velocity, Grain, Orbit, Signal | Velocity, Orbit and Signal redesigned; Vinyl, Reel and Blueprint new |

### Before and after

| | v1 | v2 |
| --- | --- | --- |
| **Velocity** | <img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/main/docs/screenshots/07-template-velocity.png" alt="Velocity in v1" width="1600" height="900"> | <img src="docs/v2/design-01.jpg" alt="Velocity in v2" width="1280" height="720"> |
| **Orbit** | <img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/main/docs/screenshots/09-template-orbit.png" alt="Orbit in v1" width="1600" height="900"> | <img src="docs/v2/design-03.jpg" alt="Orbit in v2" width="1280" height="720"> |
| **Signal** | <img src="https://raw.githubusercontent.com/tanmay-ai-hash/devfolio/main/docs/screenshots/10-template-signal.png" alt="Signal in v1" width="1600" height="900"> | <img src="docs/v2/design-04.jpg" alt="Signal in v2" width="1280" height="720"> |

## Builder and backend: work in progress

**The builder and backend are being worked on extensively.** The goal is a completely new application, not an update to the previous version.

| Part | Status |
| --- | --- |
| Landing page | 🟢 Ready to view in this demo |
| Six designs | 🟢 Ready to preview with placeholder content |
| New builder | 🟠 In progress |
| New backend | 🟠 In progress |
| Accounts and export | ⚪ Not in v2 yet |

Until then, **Log in**, **Build** and **Build your site** open a "Still growing" page.

## Run it

You need Python and an internet connection (Three.js and the fonts load from their own servers).

```bash
python serve.py
```

Then open <http://localhost:8002>. Opening `index.html` straight from disk will not work. Any static web server does.

### Publish it

There is no build step, and all paths are relative.

- **GitHub Pages:** Settings → Pages → "Deploy from a branch", `v2`, `/ (root)`.
- **Inside another site:** copy the folder in and link to it.
- **In a frame:** give it the full window, because it takes over scrolling.

## Project layout

| Path | What it holds |
| --- | --- |
| `index.html` | The landing page |
| `canopy/tree.js` | The spiral tree |
| `canopy/scene.js` | Camera, scrolling and the journey |
| `canopy/basement.js` | The basement and laptop |
| `canopy/main.js` | Navigation, buttons, preview window, `CONTACT` and `LINKS` settings |
| `canopy/canopy.css` | Styling |
| `previews/` | The six designs |
| `wip.html` | The "Still growing" page |
| `serve.py` | Local server |

## Built with

[Three.js](https://threejs.org) (MIT), plain JavaScript, HTML and CSS. Fonts: Switzer, Boska and General Sans from [Fontshare](https://www.fontshare.com); Share Tech Mono, Archivo, Bricolage Grotesque, Doto, JetBrains Mono, Big Shoulders Display, Inter Tight, Familjen Grotesk and DM Mono from Google Fonts.

## Credits

<div align="center">

**Designed and built by Tanmay Sahoo.**

</div>
