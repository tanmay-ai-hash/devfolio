// The Style tab: three quick choices (colours, fonts, feel). Everything finer is under "More options".
import { h, icon, iconButton, snack } from './ui.js';
import { store } from './store.js';
import { FONTS, LOOK_KEYS, PAIRS, PALETTES, STYLE, STYLE_GROUPS, clone, contrast, hex, makeId } from './model.js';
import { body, same, hooks, design, designAccent, show, field } from './panels.js';

// what the first view offers; a site that already uses another preset still shows it, in the last place
const COLOURS = ['Paper', 'Ink', 'Moss', 'Rose', 'Dusk'].map((name) => PALETTES.find((p) => p[0] === name));
const TYPE = ['clash-display', 'boska', 'space-grotesk'].map((font) => PAIRS.find((p) => p[1] === font));
// one word each for corners + spacing
const FEELS = [['Original', 'design', 'regular'], ['Crisp', 'sharp', 'compact'], ['Soft', 'soft', 'regular'], ['Roomy', 'round', 'airy']];

const ROWS = Object.fromEntries(STYLE_GROUPS.flatMap((g) => g.rows).filter((r) => r.key).map((r) => [r.key, r]));
const PARTS = [
  ['colours', 'Exact colours', ['accent', 'mode', 'background', 'text']],
  ['type', 'Type', ['heading_font', 'body_font', 'heading_scale', 'text_scale', 'heading_weight', 'heading_case']],
  ['layout', 'Layout, motion and photo', ['motion', 'effects', 'spacing', 'radius', 'hero_align', 'project_layout', 'photo_place', 'photo_shape']],
  ['menu', 'Menu and footer', ['show_nav', 'nav_cta', 'hero_button', 'footer_text', 'show_credit']],
  ['search', 'Browser tab and search', ['page_title', 'page_description']],
  ['css', 'Custom CSS', ['custom_css']],
];
const WORDS = ['page_title', 'page_description', 'footer_text', 'nav_cta', 'hero_button'];   // "Reset the look" leaves these

let moreOpen = false, openPart = '';             // kept while the tab is redrawn

/* ---------- font samples ---------- */
const FAMILY = Object.fromEntries(FONTS.flatMap(([, fonts]) => fonts));
const SHARE = ['general-sans', 'switzer', 'satoshi', 'cabinet-grotesk', 'clash-display', 'boska', 'zodiak'];
const WEIGHTS = { 'instrument-serif': [400], 'dm-mono': [400, 500] };
const loaded = new Set();
/** Loads a font for its sample, from where the sites get it. Google sends only the letters needed. */
function loadFont(key) {
  if (!FAMILY[key] || loaded.has(key)) return;
  loaded.add(key);
  const weights = WEIGHTS[key] || [400, 700];
  const href = SHARE.includes(key) ? `https://api.fontshare.com/v2/css?f[]=${key}@${weights}&display=swap`
    : `https://fonts.googleapis.com/css2?family=${FAMILY[key].replaceAll(' ', '+')}:wght@${weights.join(';')}&text=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz&display=swap`;
  document.head.append(h('link', { rel: 'stylesheet', href }));
}

/* ---------- controls ---------- */
const setStyle = (key, value, undoKey) => store.change((c) => { if (key === 'accent') c.accent = value; else c.style[key] = value; }, { key: undoKey });
const styleOf = (key) => (key === 'accent' ? store.content.accent : store.content.style[key]);

/** Small buttons where exactly one is on. */
function choices(label, options, value, pick, path) {
  const name = `c-${makeId()}`;
  return h('fieldset.choices', {}, h('legend', {}, label), h('div.pills', {}, options.map(([v, text]) =>
    h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value, 'data-path': `${path}=${v}`, onchange: () => pick(v) }), h('span', {}, text)))));
}

/** One line with a few words to pick from; each sets two options at once. */
function quick(label, options, [first, second]) {
  const name = `c-${makeId()}`;
  const now = options.find((o) => o[1] === styleOf(first) && o[2] === styleOf(second));
  return h('div.quick.choices', { role: 'radiogroup', 'aria-label': now ? label : `${label}, your own mix` },
    h('span.quick-name', {}, label, !now && h('small', {}, 'Your mix')),
    h('div.quick-set', {}, options.map(([text, a, b]) => h('label', {},
      h('input', { type: 'radio', name, value: a, checked: now?.[1] === a, 'data-path': `quick.${first}=${a}`,
        onchange: () => { store.change((c) => Object.assign(c.style, { [first]: a, [second]: b })); show(); } }), h('span', {}, text)))));
}

const toggle = (label, value, set, path) => h('label.switch', {}, h('span', {}, label),
  h('input', { type: 'checkbox', role: 'switch', checked: value, 'data-path': path, onchange: (e) => set(e.target.checked) }));

function colourRow(key, label, after) {
  const fallback = { accent: '#ff5a36', background: '#0c0c0c', text: '#f2f2f2' }[key];
  const swatch = h('input', { type: 'color', value: styleOf(key) || fallback, 'data-path': `swatch.${key}`, 'aria-label': `${label} colour`, oninput: () => set(swatch.value) });
  const text = h('input', { type: 'text', value: styleOf(key), placeholder: 'Theme', 'aria-label': `${label} as a hex code`, maxLength: 7, spellcheck: false, 'data-path': key,
    oninput: () => {
      const v = hex(text.value), whole = text.value.replace('#', '').length === 6;
      text.setAttribute('aria-invalid', String(!v && text.value !== ''));
      if (v && whole) set(v, true); else if (!text.value && key !== 'accent') set('', true);
    },
    onblur: () => { const v = hex(text.value); if (v) set(v); else text.value = styleOf(key); text.removeAttribute('aria-invalid'); } });
  const clear = key !== 'accent' && iconButton('close', `Clear ${label.toLowerCase()}`, () => { set(''); text.focus(); });
  const set = (v, typing) => {
    if (styleOf(key) !== v) setStyle(key, v, `style.${key}`);
    swatch.value = v || fallback;
    wrap.classList.toggle('unset', !v);
    if (!typing) text.value = v;
    if (clear) clear.hidden = !v;
    after();
  };
  const wrap = h('span.swatch', { class: styleOf(key) ? '' : 'unset' }, swatch);
  if (clear) clear.hidden = !styleOf(key);
  return h('div.colour', {}, h('span', {}, label), wrap, text, clear);
}

/** Brings an opened part to the top of the panel. */
function bring(el) {
  requestAnimationFrame(() => body.scrollTo({ top: body.scrollTop + el.getBoundingClientRect().top - body.getBoundingClientRect().top - 10,
    behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }));
}

/* ---------- the tab ---------- */
export function styleTab() {
  // the design's own starting values, over the general ones
  const base = { ...STYLE, ...Object.fromEntries(Object.entries(design().defaults?.style || {}).filter(([k]) => k in STYLE)), accent: designAccent() };
  const look = design().look || {};
  const isLight = () => { const bg = styleOf('background'); return bg ? contrast(bg, '#000000') > contrast(bg, '#ffffff') : styleOf('mode') === 'light'; };
  const theme = () => look[isLight() ? 'light' : 'dark'] || {};

  /* colours */
  const ownColours = () => { const t = look[!styleOf('background') && styleOf('mode') === 'light' ? 'light' : 'dark'] || {}; return ['Original', base.accent, t.bg || '#0c0c0c', t.fg || '#f2f2f2']; };
  const coloursNow = () => {
    const now = ['accent', 'background', 'text'].map(styleOf);
    if (same(now, [base.accent, '', ''])) return 'Original';
    return PALETTES.find((p) => same(p.slice(1), now))?.[0];
  };
  const colourTiles = h('div.palettes', { role: 'group', 'aria-label': 'Colours' });
  const drawColours = () => {
    const on = coloursNow(), tiles = [ownColours(), ...COLOURS];
    if (!tiles.some((t) => t[0] === on)) tiles[5] = [on || 'Yours', styleOf('accent'), styleOf('background') || theme().bg || '#0c0c0c', styleOf('text') || theme().fg || '#f2f2f2'];
    colourTiles.replaceChildren(...tiles.map(([name, accent, background, text]) => {
      const active = name === (on || 'Yours');
      return h('button', { type: 'button', 'aria-pressed': String(active), 'data-path': `palette.${name}`, style: `--a:${accent};--b:${background};--t:${text}`,
        onclick: () => {
          if (active) return;
          const own = name === 'Original';
          store.change((c) => { c.accent = accent; Object.assign(c.style, { background: own ? '' : background, text: own ? '' : text, mode: 'design' }); });
          show();
        } }, h('i', { 'aria-hidden': 'true' }), h('span', {}, name));
    }));
  };

  // the first view's accent is just the dot; its hex code is under More options
  const dot = h('input', { type: 'color', 'data-path': 'head.accent', 'aria-label': 'Accent colour', oninput: () => {
    setStyle('accent', dot.value, 'style.accent');
    const row = more.querySelector('.colour');
    row.querySelector('input[type=color]').value = row.querySelector('input[type=text]').value = dot.value;
    refresh();
  } });

  /* fonts */
  const pairNow = () => PAIRS.find((p) => p[1] === styleOf('heading_font') && p[2] === styleOf('body_font'));
  const real = (key, role) => (key === 'design' ? look[role] : key);
  const fontTiles = h('div.fonts', { role: 'group', 'aria-label': 'Fonts' });
  const drawFonts = () => {
    const now = pairNow() || ['Yours', styleOf('heading_font'), styleOf('body_font')];
    const tiles = [['Original', 'design', 'design'], ...TYPE];   // one row of four
    if (!tiles.some((t) => t[1] === now[1] && t[2] === now[2])) tiles[3] = now;
    fontTiles.replaceChildren(...tiles.map(([name, heading, text]) => {
      const active = heading === now[1] && text === now[2];
      const [a, b] = [real(heading, 'heading'), real(text, 'body')];
      loadFont(a); loadFont(b);
      return h('button', { type: 'button', 'aria-pressed': String(active), 'data-path': `pair.${name}`, 'aria-label': name, title: `${FAMILY[a] || 'Design font'} with ${FAMILY[b] || 'design font'}`,
        onclick: () => { if (active) return; store.change((c) => Object.assign(c.style, { heading_font: heading, body_font: text })); show(); } },
      h('b', { 'aria-hidden': 'true', style: `font-family:"${FAMILY[a]}",var(--font);font-weight:${Math.max(...(WEIGHTS[a] || [700]))}` }, 'Aa'),
      h('span', { style: `font-family:"${FAMILY[b]}",var(--font)` }, name.split(' ')[0]));
    }));
  };

  /* what was changed by hand, beyond the quick choices */
  const fits = (list, a, b) => list.some((o) => o[1] === styleOf(a) && o[2] === styleOf(b));
  const byHand = (keys) => keys.filter((k) => {
    if (same(styleOf(k), base[k])) return false;
    if (k === 'mode') return styleOf(k) === 'light' && !styleOf('background');
    // a ready-made set, also one with its accent changed since, is a pick and not a hand edit
    if (k === 'accent') return !PALETTES.some((p) => p[1] === styleOf(k));
    if (k === 'background' || k === 'text') return !PALETTES.some((p) => p[2] === styleOf('background') && p[3] === styleOf('text'));
    if (k === 'heading_font' || k === 'body_font') return !pairNow();
    if (k === 'radius' || k === 'spacing') return !fits(FEELS, 'radius', 'spacing');
    return true;
  });
  const lookKeys = [...LOOK_KEYS.filter((k) => !WORDS.includes(k)), 'accent'];
  const reset = (keys, message) => {
    store.change((c) => keys.forEach((k) => { if (k === 'accent') c.accent = base.accent; else c.style[k] = clone(base[k]); }));
    show();
    snack(message, 'Undo', hooks.undo);
  };

  const note = h('p.contrast', { role: 'status' });
  const warn = () => {
    const [bg, fg, a] = ['background', 'text', 'accent'].map(styleOf);
    // a colour left on "Theme" comes from the design, so one chosen colour is checked against that
    const b = bg || theme().bg, t = fg || theme().fg;
    const bad = (bg || fg) && b && t && contrast(b, t) < 4.5 ? 'This text is hard to read on this background. Try a bigger difference.'
      : b && contrast(b, a) < 2.5 ? 'The accent is hard to see on this background.' : '';
    if (note.textContent !== bad) note.textContent = bad;
  };

  /* more options */
  const control = (key) => {
    const row = ROWS[key], { label } = row;
    // a design's own theme is its dark one, so two choices say it all
    if (key === 'mode') return choices(label, [['design', 'Dark'], ['light', 'Light']], styleOf(key) === 'light' ? 'light' : 'design', (v) => { setStyle(key, v); refresh(); }, key);
    if (row.choices) return choices(label, row.choices.map(([v, text]) => [v, v === 'design' ? 'Original' : text]), styleOf(key), (v) => { setStyle(key, v); if (key === 'spacing' || key === 'radius') show(); else refresh(); }, key);
    if (row.kind === 'switch') return toggle(label, styleOf(key), (v) => { setStyle(key, v); refresh(); }, key);
    if (row.kind === 'colour') return colourRow(key, label, () => refresh());
    if (row.kind === 'font') {
      const select = h('select', { 'data-path': key, onchange: () => { setStyle(key, select.value); refresh(); } }, h('option', { value: 'design' }, 'Original'),
        FONTS.map(([kind, fonts]) => h('optgroup', { label: kind }, fonts.map(([v, name]) => h('option', { value: v }, name)))));
      select.value = styleOf(key);
      return h('label.field', {}, label, select);
    }
    if (row.kind === 'range') {
      const percent = () => `${Math.round(styleOf(key) * 100)}%`;
      const out = h('output', {}, percent());
      const input = h('input', { type: 'range', min: row.min, max: row.max, step: 0.05, 'data-path': key, oninput: () => { setStyle(key, Number(input.value), `style.${key}`); out.textContent = percent(); refresh(); } });
      input.value = styleOf(key);
      return h('label.field', {}, h('span.field-top', {}, label, out), input);
    }
    const f = field(['style', key], label, { kind: row.kind, max: row.max, placeholder: row.placeholder, rows: row.kind === 'code' ? 9 : 3,
      hint: row.kind === 'code' ? 'Use var(--accent), var(--bg) and var(--fg), or target [data-section="projects"]. Outside files cannot be loaded.' : '' });
    f.addEventListener('input', () => refresh());
    return f;
  };
  let themeRow;
  const parts = PARTS.map(([id, title, keys]) => {
    const tally = h('span.tally');
    const clear = h('button.btn.btn-sm.end', { type: 'button', 'data-path': `reset.${id}`, 'aria-label': `Reset ${title}`, onclick: () => { reset(byHand(keys), `${title} reset`); } }, 'Reset');
    const controls = keys.map(control);
    if (id === 'colours') [, themeRow] = controls;
    const head = h('summary', { 'data-path': `part.${id}`, onclick: () => { openPart = el.open ? '' : id; if (!el.open) bring(el); } }, h('span', {}, title), tally, icon('chevron'));
    const el = h('details.part', { name: 'style-part', open: openPart === id }, head, h('div.group-body', {}, controls, clear));
    el.mark = () => { const n = byHand(keys).length; tally.textContent = n ? `${n} changed` : ''; clear.hidden = !n; return n; };
    return el;
  });
  const moreTally = h('span.tally');
  const more = h('details.more', { open: moreOpen },
    h('summary', { 'data-path': 'more', onclick: () => { moreOpen = !more.open; if (moreOpen) bring(more); } }, h('span', {}, 'More options'), moreTally, icon('chevron')),
    h('div.parts', {}, parts));

  const resetAll = h('button.btn.btn-sm', { type: 'button', 'data-path': 'reset', onclick: () => reset(lookKeys, "Back to the design's own look") }, 'Reset the look');
  let drawnColours, drawnFonts;
  /** After an edit that keeps the controls in place. */
  const refresh = () => {
    const colours = JSON.stringify(['accent', 'background', 'text', 'mode'].map(styleOf)), fonts = styleOf('heading_font') + styleOf('body_font');
    if (colours !== drawnColours) { drawnColours = colours; drawColours(); warn(); }
    if (fonts !== drawnFonts) { drawnFonts = fonts; drawFonts(); }
    dot.value = styleOf('accent') || base.accent;
    themeRow.hidden = !!styleOf('background');   // a chosen background decides this by itself
    const n = parts.reduce((sum, p) => sum + p.mark(), 0);
    moreTally.textContent = n ? `${n} changed` : '';
    resetAll.hidden = lookKeys.every((k) => same(styleOf(k), base[k]));
  };
  refresh();

  return [h('div.style-tab', {},
    h('section.look', {}, h('div.look-head', {}, h('h2', {}, 'Colours'), h('label.accent', {}, 'Accent', h('span.swatch', {}, dot))), colourTiles, note),
    h('section.look', {}, h('h2', {}, 'Fonts'), fontTiles),
    h('section.look', {}, quick('Feel', FEELS, ['radius', 'spacing'])),
    h('div.pills', {}, h('button.btn.btn-sm', { type: 'button', 'data-path': 'surprise', onclick: () => { shuffle(); show(); snack('New look', 'Undo', hooks.undo); } }, 'Surprise me'), resetAll),
    more)];
}

function shuffle() {
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  const [, accent, background, text] = any(PALETTES.filter((p) => p[1] !== store.content.accent));
  const [, heading_font, body_font] = any(PAIRS.slice(1).filter((p) => p[1] !== store.content.style.heading_font));
  const [, radius, spacing] = any(FEELS.slice(1));
  store.change((c) => { c.accent = accent; Object.assign(c.style, { mode: 'design', background, text, heading_font, body_font, radius, spacing }); });
}
