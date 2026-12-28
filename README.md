# DevFolio v2: landing page demo

A 3D landing page: a tree grows out of an abandoned basement, six sample designs circle it,
and a laptop at the foot builds a site in front of you. Black, white and grey with one orange accent.

This is a static demo. It has no sign-up, editor or export; those belong to the full DevFolio app on the
[`main` branch](https://github.com/tanmay-ai-hash/devfolio/tree/main). The browser-only version is on
[`gh-pages`](https://github.com/tanmay-ai-hash/devfolio/tree/gh-pages).
The text in the designs is placeholder content.

## Run it

It needs a web server (opening `index.html` straight from disk will not work):

```bash
python serve.py
```

Then open http://localhost:8002. Any static server works; this one stops the browser keeping old copies.

## Publish it

No build step. All paths are relative, so it works from the root of a site or from any folder in it.

- **GitHub Pages:** in Settings → Pages choose "Deploy from a branch", `v2`, `/ (root)`.
- **Inside another site:** copy the folder in (for example to `/demos/devfolio/`) and link to it.
- **In a frame:** give it the full window, because it takes over scrolling.

```html
<iframe src="/demos/devfolio/" title="DevFolio demo" style="width:100%;height:100vh;border:0"></iframe>
```

## What is where

| Path | What it holds |
|---|---|
| `index.html` | The page |
| `canopy/main.js` | Navigation, buttons, preview window |
| `canopy/scene.js` and the other scripts | The 3D scene |
| `canopy/canopy.css` | All styling |
| `previews/` | The six designs, filled with placeholder content |
| `serve.py` | Local server |

## Links

- **Contact** opens a pop-up. Edit `CONTACT` at the top of `canopy/main.js`.
- **Log in**, **Build** and **Build your site** open `wip.html`. Change `LINKS` in the same place once they work.

## Uses

Loaded from their own servers when the page opens: [Three.js](https://threejs.org) (MIT),
Switzer, Boska and General Sans from [Fontshare](https://www.fontshare.com); Share Tech Mono, Archivo,
Bricolage Grotesque, Doto, JetBrains Mono, Big Shoulders
Display, Inter Tight, Familjen Grotesk and DM Mono from Google Fonts.
The scene needs WebGL2; without it the page shows the plain list of designs.
