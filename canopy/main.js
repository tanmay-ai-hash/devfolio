// HUD, navigation and the preview window. The 3D scene is loaded separately,
// so everything here still works if WebGL or the CDN is unavailable.
import { PORTFOLIOS } from './data.js';
import { prepare } from './pixelstore.js?v=3';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const N = PORTFOLIOS.length;
const DESIGN_COUNT = PORTFOLIOS.filter((p) => !p.soon).length;
// The contact pop-up.
const CONTACT = [
  { label: 'Email', text: 'tanmaysahoo2025@gmail.com', href: 'mailto:tanmaysahoo2025@gmail.com' },
  { label: 'LinkedIn', text: 'Tanmay Sahoo', href: 'https://www.linkedin.com/in/tanmay-sahoo-617526378/' },
];
// Where Log in and Build your site lead until they work.
const LINKS = { login: 'wip.html?from=login', build: 'wip.html?from=build' };
let scene = null, current = 0;

/* ---------- animation quality ---------- */
function preferFast() {
  if (matchMedia('(pointer: coarse)').matches || innerWidth < 800) return true;
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  return /Intel.*(UHD|HD Graphics|Iris)|SwiftShader|llvmpipe|Mali|Adreno/i.test(name);
}
let saved = null;
try { saved = localStorage.getItem('canopy-quality'); } catch { /* storage can be blocked */ }
const fast = saved ? saved === 'fast' : preferFast();
const motion = $('.motion');
// the back-to-top button sits just left of the toggle, whatever width it has
new ResizeObserver(() => document.body.style.setProperty('--motion-w', `${motion.offsetWidth}px`)).observe(motion);
function pick(q) {
  motion.dataset.q = q;
  motion.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.q === q));
}
pick(fast ? 'fast' : 'high');
// the knob slides across first, then the page starts again at the new quality, where it was
let switching = false;
motion.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  const q = b.dataset.q;
  if (q === motion.dataset.q || switching) return;
  try {
    localStorage.setItem('canopy-quality', q);
    sessionStorage.setItem('canopy-at', document.body.dataset.at);
  } catch { return; }
  pick(q);
  switching = true;
  setTimeout(() => location.reload(), 600);
}));

/* ---------- navigation: a bead rests on where you are, and follows the pointer ---------- */
const nav = $('.nav'), bead = $('.nav .bead'), list = $('#list');
function rest(on) {
  bead.style.opacity = on ? 1 : 0;
  if (!on) { nav.querySelectorAll('button').forEach((b) => b.classList.remove('under')); return; }
  bead.style.width = `${on.offsetWidth}px`;
  bead.style.translate = `${on.offsetLeft}px 0`;
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('under', b === on));
}
let travelled = 0;
// 'between' is the stretch just before the first screen or just after the last one
function here() {
  let at = list.hidden ? document.body.dataset.at : 'list';
  if (at === 'between') at = travelled < 0.5 ? 'start' : 'end';
  return nav.querySelector(`[data-nav="${at}"]`);
}
function mark() {
  nav.querySelectorAll('button').forEach((b) => b.removeAttribute('aria-current'));
  here()?.setAttribute('aria-current', 'true');
  rest(here());
}
nav.querySelectorAll('button').forEach((b) => b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') rest(b); }));
nav.addEventListener('pointerleave', () => rest(here()));
addEventListener('resize', mark);
document.fonts.ready.then(mark);

/* ---------- buttons: the label rolls, the arrow leaves and comes back ---------- */
$$('.act').forEach((b) => {
  const label = b.dataset.label;
  b.innerHTML = `<span class="act-t"><span data-t="${label}">${label}</span></span>`
    + '<i class="act-a" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></i>';
});

/* ---------- which screen is in front ---------- */
const pad = (i) => String(i).padStart(2, '0');
function show(i) {
  current = i;
  remember();
  const p = PORTFOLIOS[i];
  $('#say').textContent = p.soon ? `${p.title}. ${p.role}` : `${p.title} design. ${p.role}`;
  $('#counter').textContent = p.soon ? 'Soon' : `${pad(i + 1)} / ${pad(DESIGN_COUNT)}`;
}
// the address names a screen only while one is in front
function remember() {
  const url = new URL(location.href);
  if (document.body.dataset.at === 'work') url.searchParams.set('site', pad(current + 1));
  else url.searchParams.delete('site');
  history.replaceState(null, '', url);
}
// called every frame by the scene: which part of the journey, and how far along
function place(at, progress, value) {
  $('#thumb').style.top = `${8 + progress * 76}%`;
  document.body.classList.toggle('about', value > -2.1 && value < -0.75);   // while the tree is still motes
  travelled = progress;
  if (document.body.dataset.at === at) return;
  document.body.dataset.at = at;
  remember();
  mark();
}
// -1 is the start, N is the end
function goTo(i, instant) {
  const next = Math.max(-1, Math.min(N, i));
  if (scene) scene.goTo(next, instant); else if (next >= 0 && next < N) show(next);
}

/* ---------- preview window: each design was rendered ahead of time into previews/ ---------- */
const modal = $('#modal'), frame = $('#m-frame'), poster = $('#m-poster');
// A sandboxed frame runs in a process of its own, and starting one can take seconds.
// An empty page stays in it between previews, so it is already running at the next click.
const IDLE = 'previews/idle.html';
frame.src = IDLE;
// The window grows out of whatever was clicked and folds back into it. The picture that was on
// the screen travels with it, and gives way to the live page once that has loaded.
let origin = null, closing = false;
// the transform that lays the open window over a rectangle of the page
function over(rect) {
  const r = modal.getBoundingClientRect();
  const to = rect ?? { x: r.x + r.width * 0.04, y: r.y + r.height * 0.04, width: r.width * 0.92, height: r.height * 0.92 };
  return `translate(${to.x - r.x}px, ${to.y - r.y}px) scale(${to.width / r.width}, ${to.height / r.height})`;
}
async function openPreview(p, from) {
  if (p.soon) { location.href = 'wip.html?from=designs'; return; }
  if (modal.open) return;
  origin = from?.rect ?? null;
  $('#m-title').textContent = `${p.title} design`;
  poster.classList.toggle('gone', !from?.image);
  if (from?.image) {
    poster.width = from.image.width; poster.height = from.image.height;
    poster.getContext('2d').drawImage(from.image, 0, 0);
  }
  // painting the live page while the window grows drops it to about 18 fps, so it waits under the picture
  modal.classList.toggle('growing', !still);
  modal.showModal();
  modal.focus();   // not the frame, which would swallow Escape
  scene?.setPaused(true);
  // The page is fetched straight away, behind the picture, and shown once the window has grown.
  // Loaded by address: a page written straight into a sandboxed frame can stay unpainted.
  grown = loaded = false;
  frame.src = `previews/${p.code}.html`;
  if (!still) {
    await modal.animate([
      { transform: over(origin), borderRadius: '30px', opacity: 0.4 },
      { opacity: 1, offset: 0.25 },
      { transform: 'none', borderRadius: '16px', opacity: 1 },
    ], { duration: 440, easing: 'cubic-bezier(.22,1,.36,1)' }).finished.catch(() => {});
  }
  // the live page's first paint costs a frame or two: let that happen while nothing is moving
  modal.classList.remove('growing');
  if (!still) await new Promise((done) => setTimeout(done, 160));
  grown = true;
  reveal();
}
let grown = false, loaded = false;
const reveal = () => { if (grown && loaded && modal.open && !closing) poster.classList.add('gone'); };
async function closePreview() {
  if (!modal.open || closing) return;
  closing = true;
  if (!still) {
    // only the picture folds away; shrinking the live page drops frames
    if (poster.width && origin) { modal.classList.add('growing'); poster.classList.remove('gone'); }
    modal.classList.add('closing');
    modal.getAnimations().forEach((a) => a.cancel());
    await modal.animate([
      { transform: 'none', borderRadius: '16px', opacity: 1 },
      { opacity: 1, offset: 0.65 },
      { transform: over(origin), borderRadius: '30px', opacity: 0 },
    ], { duration: 300, easing: 'cubic-bezier(.55,0,.15,1)', fill: 'forwards' }).finished.catch(() => {});
  }
  modal.close();
}
frame.addEventListener('load', () => { if (frame.getAttribute('src') !== IDLE) { loaded = true; reveal(); } });
modal.addEventListener('close', () => {
  modal.getAnimations().forEach((a) => a.cancel());
  modal.classList.remove('closing', 'growing');
  closing = false;
  frame.src = IDLE;
  scene?.setPaused(!list.hidden);
});
modal.addEventListener('cancel', (e) => { e.preventDefault(); closePreview(); });   // the Escape key
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.id === 'm-title') closePreview(); });
$('#m-close').addEventListener('click', closePreview);

/* ---------- list view (also the fallback without WebGL) ---------- */
PORTFOLIOS.forEach((p) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.style.setProperty('--c', p.accent);
  for (const [tag, text] of [['small', p.code], ['b', p.title], ['span', p.role]]) {
    const el = document.createElement(tag); el.textContent = text; card.append(el);
  }
  card.addEventListener('click', () => openPreview(p, { rect: card.getBoundingClientRect() }));
  $('#cards').append(card);
});
function setList(on) {
  list.hidden = !on;
  scene?.setPaused(on);
  mark();
}
const contact = $('#contact');
for (const { label, text, href } of CONTACT) {
  const row = document.createElement('a');
  row.href = href;
  if (href.startsWith('http')) { row.target = '_blank'; row.rel = 'noopener'; }
  for (const [tag, value] of [['small', label], ['span', text]]) {
    const el = document.createElement(tag); el.textContent = value; row.append(el);
  }
  $('#c-list').append(row);
}
// Designs, the logo and the other in-page buttons
$$('[data-go]').forEach((b) => b.addEventListener('click', () => { if (scene) setList(false); if (b.dataset.go === 'about' && scene) scene.goTo('about'); else goTo(b.dataset.go === 'end' ? N : b.dataset.go === 'about' ? 0 : +b.dataset.go); }));
$$('[data-link]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.link === 'contact') contact.showModal();
  else location.href = LINKS[b.dataset.link];
}));
$('#c-close').addEventListener('click', () => contact.close());
contact.addEventListener('click', (e) => { if (e.target === contact) contact.close(); });

/* ---------- wheel, swipe, keys ---------- */
const busy = () => modal.open || contact.open || !list.hidden;
addEventListener('wheel', (e) => {
  if (busy() || e.ctrlKey) return;
  e.preventDefault();
  const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  scene?.scroll(Math.max(-160, Math.min(160, pixels)) * 0.0019);
}, { passive: false });

let touchY = null;
addEventListener('touchstart', (e) => (touchY = e.touches[0].clientY), { passive: true });
addEventListener('touchmove', (e) => {
  if (busy() || touchY === null) return;
  const y = e.touches[0].clientY;
  scene?.scroll(((touchY - y) / innerHeight) * 2.4);
  touchY = y;
}, { passive: true });
addEventListener('touchend', () => (touchY = null), { passive: true });

addEventListener('keydown', (e) => {
  if (busy() || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
  const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (step) { e.preventDefault(); if (scene) scene.step(step); else goTo(current + step); }
  else if (e.key === 'Home') goTo(-1);
  else if (e.key === 'End') goTo(N);
  else if (e.key === 'Enter' && e.target === document.body && document.body.dataset.at === 'work') openPreview(PORTFOLIOS[current], scene?.origin(current));
});

/* ---------- start ---------- */
const asked = parseInt(new URLSearchParams(location.search).get('site'), 10);
const deepLink = asked >= 1 && asked <= N ? asked - 1 : null;
if (deepLink !== null) document.body.dataset.at = 'work';
show(deepLink ?? 0);
mark();

/* ---------- soft grain over the whole page, text included ---------- */
{
  const tile = document.createElement('canvas');
  tile.width = tile.height = 180;
  const g = tile.getContext('2d'), image = g.createImageData(180, 180);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.random() * 255;
    image.data.set([v, v, v, 255], i);
  }
  g.putImageData(image, 0, 0);
  $('#grain').style.backgroundImage = `url(${tile.toDataURL()})`;
}

const painted = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 120); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let cameFromEnd = false;
try { cameFromEnd = sessionStorage.getItem('canopy-at') === 'end'; sessionStorage.removeItem('canopy-at'); } catch { /* storage can be blocked */ }

(async () => {
  try {
    // the code and the fonts arrive side by side; screen titles are drawn on canvas, so the fonts
    // must be ready before the scene is built (but never wait forever)
    const textures = prepare();
    const code = import('./scene.js?v=4');   // raise the number (here, in basement.js and index.html) to beat a saved copy
    const fonts = Promise.all(['40px "Share Tech Mono"', '800 100px "Switzer"', 'italic 700 100px "Boska"', '700 40px "Switzer"', '500 20px "Switzer"'].map((f) => document.fonts.load(f)));
    document.fonts.load('italic 700 100px "Boska"').finally(() => $('#loading').classList.add('typed'));
    const [{ createScene }] = await Promise.all([code, Promise.race([fonts, wait(2000)]), textures]);
    await painted();   // let the loader show before the build keeps the machine busy
    scene = createScene($('#gl'), {
      portfolios: PORTFOLIOS, fast, still,
      onFocus: show,
      onScroll: place,
      onSelect: (i, inFront, from) => (inFront ? openPreview(PORTFOLIOS[i], from) : goTo(i)),
    });
    if (deepLink !== null) scene.goTo(deepLink, true);
    else if (cameFromEnd) scene.goTo(N, true);
    window.canopy = scene; // for debugging: canopy.stats()
    scene.setPaused(busy());
  } catch (err) {
    console.error(err);
    document.body.classList.add('flat');
    setList(true);
  }
  $('#loading').classList.add('done');
  document.body.classList.add('ready');
  mark();
})();
