// The Design tab, and the design cards also used on the "Pick a design" screen.
import { h } from './ui.js';
import { store } from './store.js';
import { clone, isEmpty, withSample } from './model.js';
import { templates, hooks, designAccent, keepThumbs } from './panels.js';
import { designThumb } from './preview.js';

/** A few words each; a design that is not listed here shows the start of its own description. */
const SHORT = {
  velocity: 'Fast, slanted and loud', vinyl: 'Your work as a record', orbit: 'A planet of your skills',
  signal: 'Dot-matrix and live', reel: 'A film about you', blueprint: 'Drawn like a plan',
};
const few = (t) => SHORT[t.slug] || (t.description || '').split(/[,:.]/)[0];

/* A drawing of each design, there from the first moment. The real page fades in over it when it is ready. */
const rings = [8, 14, 20, 26, 32].map((r) => `<circle cx="124" cy="52" r="${r}"/>`).join('');
const DRAWINGS = {
  velocity: '<path d="M8 22l30-4M62 14l34-4M108 30l40-5M84 44l22-3M122 58l30-4M14 88l26-3M76 90l44-5"/><path class="a" d="M46 30l22-3M128 16l20-2M104 74l34-4"/>',
  vinyl: `${rings}<circle class="f" cx="124" cy="52" r="10"/>`,
  orbit: '<circle class="dots" cx="124" cy="50" r="26"/><circle class="dots" cx="124" cy="50" r="18"/><circle class="dots a" cx="124" cy="50" r="10"/><ellipse class="a" cx="124" cy="50" rx="34" ry="10" transform="rotate(-18 124 50)"/>',
  signal: '<path class="dots" d="M96 24h52M96 32h52M96 40h52M96 48h52"/><path class="a" d="M8 84h56l6-14 8 22 7-12h67"/>',
  reel: '<path d="M0 68h160M0 94h160M34 68v26M74 68v26M114 68v26M154 68v26"/><path class="dots a" d="M0 64h160M0 98h160"/>',
  blueprint: '<path d="M92 36l26-14 26 14v30l-26 14-26-14zM92 36l26 14 26-14M118 50v30"/><path class="a" d="M92 90h52M92 87v6M144 87v6"/>',
};
function poster(t, c) {
  const style = c.style || {};
  const look = t.look?.[style.mode === 'light' ? 'light' : 'dark'] || {};
  const art = h('span.poster-art');
  art.innerHTML = `<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice">${DRAWINGS[t.slug] || ''}</svg>`;   // fixed drawings only
  const el = h('span.poster', { 'data-design': t.slug }, art, h('span.poster-text', {}, c.headline || c.name || t.name));
  el.style.setProperty('--bg', style.background || look.bg || '#101010');
  el.style.setProperty('--fg', style.text || look.fg || '#f2f2f2');
  el.style.setProperty('--acc', c.accent || '#ff5a36');
  return el;
}

/** One button per design. `mark` is the word on the chosen one. Used here and on the "Pick a design" screen. */
export function designCards(designs, read, current, pick, mark = 'Your pick') {
  const made = designs.map((t) => {
    const thumb = designThumb(t.slug, t.name, () => read(t.slug));
    let timer;
    thumb.el.prepend(poster(t, read(t.slug)));
    return { ...thumb,
      // Motion waits for the pointer to rest, so crossing the cards does not load every page again.
      move(on) { clearTimeout(timer); timer = setTimeout(() => thumb.move(on), on ? 220 : 0); },
      stop() { clearTimeout(timer); thumb.stop(); } };
  });
  const els = designs.map((t, i) => h('button.design', { type: 'button', 'aria-pressed': String(t.slug === current), 'data-path': `design.${t.slug}`, onclick: () => pick(t.slug),
    onpointerenter: () => made[i].move(true), onpointerleave: () => made[i].move(false), onfocus: () => made[i].move(true), onblur: () => made[i].move(false) },
  made[i].el, h('span.design-text', {}, h('b', {}, t.name), h('span.design-mark', { 'aria-hidden': 'true' }, mark), h('small', {}, few(t)))));
  return { els, thumbs: made };
}

/** A colour the person chose stays; one that only came with the old design makes way for the new design's own. */
const accentFor = (slug) => (store.content.accent === designAccent(store.site.template) ? designAccent(slug) : store.content.accent);

export function designTab() {
  const empty = isEmpty(store.content);
  const read = (slug) => ({ ...(empty ? withSample(store.content) : clone(store.content)), accent: accentFor(slug) });
  const { els, thumbs: made } = designCards(templates, read, store.site.template, (slug) => {
    if (slug === store.site.template) return;
    store.change((c, site) => { c.accent = accentFor(slug); site.template = slug; }, { type: 'design' });
    els.forEach((x, i) => x.setAttribute('aria-pressed', String(templates[i].slug === slug)));
    hooks.designPicked();
  }, 'In use');
  keepThumbs(made);
  return [h('p.lead', {}, empty ? 'Shown with sample text until you add yours.' : 'Your words and style stay when you switch.'), h('div.designs', {}, els)];
}
