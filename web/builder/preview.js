// The live preview and the small design previews. Pages run in sandboxed frames with no access to this one:
// a short script added to each page reports scrolling, pointing and clicks, and takes "go to this section".
import { api } from '/shared/api.js';
import { h } from './ui.js';

/**
 * Runs inside the previewed page. `place` is where to start: { sec, off, y }, a section and the distance into it,
 * so the same words stay in view when the text above them gets longer or shorter.
 */
function inside(id, place, quiet) {
  const send = (m) => parent.postMessage({ devfolio: 1, ...m }, '*');
  const parts = () => [...document.querySelectorAll('[data-section]')];
  const find = (key) => parts().find((x) => x.dataset.section === key);
  const jump = (y) => scrollTo({ top: y, behavior: 'instant' });
  const where = () => {
    let sec = '', off = scrollY, tall = 1;
    for (const s of parts()) { const r = s.getBoundingClientRect(); if (r.top <= 1 && r.bottom > 1) { sec = s.dataset.section; off = -r.top; tall = r.height || 1; } }
    return { y: scrollY, sec, off, part: off / tall };
  };
  const back = (to, resized) => {
    const s = to.sec && find(to.sec);
    if (s) { const r = s.getBoundingClientRect(); jump(r.top + scrollY + (resized ? to.part * r.height : Math.min(to.off, r.height))); } else if (to.y) jump(to.y);
  };
  const settle = () => {
    if (quiet) document.getAnimations().forEach((a) => { try { if (a.timeline === document.timeline && a.effect.getComputedTiming().endTime !== Infinity) a.finish(); } catch { /* not finishable */ } });
  };
  try { history.scrollRestoration = 'manual'; } catch { /* keep the default */ }

  // what a click would do here: open fields, or nothing when it lands on something that works by itself
  const target = (el) => {
    if (!el?.closest || el.closest('a[href],button,input,textarea,select,label')) return null;
    const s = el.closest('[data-section]') || el.closest('header');
    return s && { el: s, key: s.dataset.section || 'you' };
  };
  let over = null, now = place, width = innerWidth;
  const point = (to) => {
    if ((to && to.el) === over) return;
    over = to && to.el;
    const r = over && over.getBoundingClientRect();
    send({ over: r ? { key: to.key, top: r.top, bottom: r.bottom } : null });
  };
  addEventListener('load', () => {
    back(place); settle();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      back(place); settle();
      now = where();
      send({ ready: id });
      setTimeout(settle, 150); setTimeout(settle, 500);
      addEventListener('scroll', () => { if (innerWidth !== width || !innerWidth) return; point(null); now = where(); send({ place: now }); }, { passive: true });
      addEventListener('resize', () => { if (!innerWidth || innerWidth === width) return; const to = now; width = innerWidth; point(null); requestAnimationFrame(() => { back(to, true); now = where(); send({ place: now }); }); });
    }));
  });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') point(target(e.target)); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => point(null));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') send({ esc: 1 }); });
  addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a) { const to = a.getAttribute('href'); if (!to.startsWith('#')) { e.preventDefault(); send({ link: to }); } return; }
    const to = target(e.target);
    if (to) send({ section: to.key });
  }, true);
  addEventListener('message', (e) => {
    if (e.source !== parent || !e.data) return;
    if (e.data.back) back(e.data.back);
    const key = e.data.goto;
    if (key === 'you') scrollTo({ top: 0 }); else if (key) find(key)?.scrollIntoView({ block: 'start' });
  });
}

const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const withScript = (html, id, place, quiet) => {
  const code = `<script>(${inside})(${id},${json(place)},${quiet})</` + 'script>';
  const at = html.search(/<\/head>/i);
  return at < 0 ? code + html : html.slice(0, at) + code + html.slice(at);
};
const makeFrame = (title) => h('iframe', { title, sandbox: 'allow-scripts allow-forms', referrerpolicy: 'no-referrer' });
export const fetchPage = (template, content) => api('/api/preview', { method: 'POST', body: { template, content } });
const late = (ms) => new Promise((_, no) => { setTimeout(() => no(Object.assign(new Error('It is taking too long.'), { status: 504 })), ms); });

const WIDTHS = { desktop: 1280, phone: 390 };
const TOP = { y: 0, sec: '', off: 0, part: 0 };
const num = (n) => (Number.isFinite(n) ? n : 0);

/**
 * Every update loads in a new frame, out of sight, and fades in over the old one at the same place.
 * A new frame rather than a new srcdoc: changing srcdoc adds a step to the browser's Back button each time.
 */
export class Preview {
  constructor(stage, { read, nameOf, onSection, onState, onEscape }) {
    Object.assign(this, { stage, read, nameOf, onSection, onState, onEscape, place: TOP, device: 'desktop', busy: false, again: null, active: true, stale: null, wanted: null, turn: 0, scale: 1 });
    this.box = h('div.device', { 'data-device': 'desktop' });
    this.frame = null; this.next = null;
    this.mark = h('div.pv-mark', { hidden: true, 'aria-hidden': 'true' }, h('span'));
    stage.prepend(this.box, this.mark);
    new ResizeObserver(() => this.fit()).observe(stage);
    addEventListener('message', (e) => this.hear(e));
  }

  setDevice(device) { this.device = device; this.box.dataset.device = device; this.fit(); }

  fit() {
    const { clientWidth: w, clientHeight: tall } = this.stage;
    if (!w || !tall) return;
    const phone = this.device === 'phone';
    const width = phone ? WIDTHS.phone : Math.max(WIDTHS.desktop, w);
    this.scale = Math.min(1, w / width);
    this.size = { width, height: phone ? Math.min(tall / this.scale, 844) : tall / this.scale };
    this.box.style.cssText = `width:${width}px;height:${this.size.height}px;transform:translateX(-50%) scale(${this.scale})`;
    this.point(null);
  }

  /** While hidden (the phone layout shows one side at a time) changes wait until it is shown. */
  setActive(on) {
    const back = on && !this.active;
    this.active = on;
    if (!back) return;
    if (this.stale) { const s = this.stale; this.stale = null; this.update(s); return; }
    requestAnimationFrame(() => { this.tell({ back: this.place }); this.arrive(); });
  }

  /** quiet: after an edit, entrance animations jump to their end instead of replaying. */
  update({ quiet = true, wait = 280, top = false } = {}) {
    if (top) { this.place = TOP; this.fromTop = true; }       // the old page must not report over this while it is still up
    if (!this.active) { this.stale = { quiet: quiet && (this.stale?.quiet ?? true), wait: 0 }; return; }
    this.quiet = quiet && (this.timer ? this.quiet : true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.run(this.quiet); }, wait);
  }

  async run(quiet) {
    if (this.busy) { this.again = { quiet: quiet && (this.again?.quiet ?? true) }; return; }
    this.busy = true;
    this.onState('loading');
    try {
      const { template, content } = this.read();
      const html = await Promise.race([fetchPage(template, content), late(20000)]);
      const id = ++this.turn;
      const ready = new Promise((resolve) => { this.arrived = resolve; setTimeout(resolve, 4000); });
      this.next = makeFrame('Live preview of your site');
      this.next.inert = true;
      this.next.srcdoc = withScript(html, id, this.place, quiet);
      this.box.append(this.next);
      await ready;
      await this.swap();
      this.onState('ok');
    } catch (err) {
      this.onState('error', err);
    }
    this.busy = false;
    if (this.again) { const { quiet: q } = this.again; this.again = null; this.run(q); }
  }

  /** The old page stays solid underneath until the new one covers it, so the background never shows through. */
  async swap() {
    const old = this.frame;
    this.frame = this.next;
    this.next = null;
    this.fromTop = false;
    this.point(null);
    this.frame.inert = false;
    this.frame.classList.add('front');
    old?.classList.replace('front', 'under');
    if (old) old.inert = true;
    this.arrive();
    await new Promise((done) => { setTimeout(done, 260); });
    old?.remove();
  }

  hear(e) {
    const m = e.data;
    if (!m || m.devfolio !== 1) return;
    if (m.ready === this.turn && e.source === this.next?.contentWindow) this.arrived();
    if (!this.active || !this.frame || e.source !== this.frame.contentWindow) return;
    if (m.place && !this.fromTop) this.place = { y: num(m.place.y), sec: String(m.place.sec), off: num(m.place.off), part: num(m.place.part) };
    if ('over' in m) this.point(m.over);
    if (typeof m.section === 'string' && m.section) { this.point(null); this.onSection(m.section); }
    if (typeof m.link === 'string') this.onState('link', m.link);
    if (m.esc) this.onEscape();
  }

  /** Outlines the part under the pointer and names it. Drawn here, so the page itself is left alone. */
  point(over) {
    const name = over && this.nameOf(String(over.key));
    this.mark.hidden = !name;
    if (!name) return;
    const { width, height } = this.size, s = this.scale;
    const top = Math.max(0, num(over.top)) * s, bottom = Math.min(height, num(over.bottom)) * s;
    this.mark.style.cssText = `top:${top}px;height:${Math.max(0, bottom - top)}px;width:${width * s}px`;
    this.mark.dataset.device = this.device;
    this.mark.firstChild.textContent = `Edit ${name}`;
  }

  tell(message) { this.frame?.contentWindow?.postMessage(message, '*'); }
  arrive() { if (this.wanted && this.frame) { this.tell({ goto: this.wanted }); this.wanted = null; } }
  goTo(section) { this.wanted = section; if (this.active) this.arrive(); }
}

/* ---------- design cards: still by default, moving under the pointer ---------- */
const queue = [];
let working = false;
async function work() {
  if (working) return;
  working = true;
  while (queue.length) { const job = queue.shift(); await job(); }
  working = false;
}

/** A small page that shows `read()`'s content in one design. Returns { el, refresh, stop }. */
export function designThumb(slug, name, read) {
  let frame = null;
  const el = h('span.thumb', { inert: true, 'aria-hidden': 'true' });
  const pages = new Map();
  let wanted = 'off', shown = '', alive = true, queued = false;
  const size = new ResizeObserver(() => el.style.setProperty('--s', el.clientWidth / 1280));
  size.observe(el);
  const show = async () => {
    queued = false;
    const motion = wanted;
    if (!alive || shown === motion) return;
    try {
      if (!pages.has(motion)) {
        const c = read();
        pages.set(motion, await fetchPage(slug, { ...c, style: { ...c.style, motion } }));
      }
      if (!alive) return;
      if (wanted !== motion) { ask(true); return; }
      const old = frame;                                   // a new frame each time, as above: Back stays clean
      frame = makeFrame(`${name} preview`);
      frame.tabIndex = -1;
      await new Promise((resolve) => { frame.onload = resolve; setTimeout(resolve, 2500); frame.srcdoc = pages.get(motion); el.append(frame); });
      old?.remove();
      shown = motion;
      el.classList.add('ready');
    } catch { el.classList.add('failed'); }
  };
  const ask = (first) => { if (!queued) { queued = true; if (first) queue.unshift(show); else queue.push(show); work(); } };
  const seen = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { seen.disconnect(); ask(); } }, { rootMargin: '200px' });
  seen.observe(el);
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches || !matchMedia('(hover:hover)').matches;
  return {
    el,
    move(on) { if (still) return; wanted = on ? 'full' : 'off'; if (shown && shown !== wanted) ask(true); },
    refresh() { pages.clear(); shown = ''; ask(); },
    stop() { alive = false; seen.disconnect(); size.disconnect(); frame?.remove(); },
  };
}
