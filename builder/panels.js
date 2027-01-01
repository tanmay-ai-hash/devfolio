// Shared by the builder's four tabs (tab-*.js). Every edit goes through store.change().
import { h, icon, snack } from './ui.js';
import { store } from './store.js';
import { BLANK, MAX, clone, hex, makeId } from './model.js';
import { contentTab, touchContent } from './tab-content.js';
import { sectionsTab } from './tab-sections.js';
import { styleTab } from './tab-style.js';
import { designTab, designCards } from './tab-design.js';

export const at = (path) => path.reduce((o, k) => o?.[k], store.content);
export const put = (path, value) => { at(path.slice(0, -1))[path.at(-1)] = value; };
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export let body, templates = [], hooks = {};
export let tab = 'content';
export const openGroups = new Set(['you']);
export let openItems = new WeakSet();
let thumbs = [];
const scrolls = {};

export function setup(el, designs, callbacks) { body = el; templates = designs; hooks = callbacks; }
export const keepThumbs = (made) => { thumbs = made; };
export const currentTab = () => tab;
export const design = (slug = store.site.template) => templates.find((t) => t.slug === slug) || {};
export const designAccent = (slug) => hex(design(slug).defaults?.accent || '') || '#ff5a36';

export function show(next = tab) {
  const changed = next !== tab;
  if (changed) scrolls[tab] = body.scrollTop;
  tab = next;
  const keep = changed ? scrolls[tab] || 0 : body.scrollTop;
  const focus = body.contains(document.activeElement) && document.activeElement.dataset.path;
  thumbs.forEach((t) => t.stop());
  thumbs = [];
  body.replaceChildren(...{ content: contentTab, sections: sectionsTab, style: styleTab, design: designTab }[tab]());
  body.scrollTop = keep;
  if (focus) body.querySelector(`[data-path="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

/** Undo and redo swap the whole content, so remember which cards were open by where they were. */
export function rememberOpen() {
  const paths = [...body.querySelectorAll('.item.open')].map((x) => JSON.parse(x.dataset.at));
  return () => { openItems = new WeakSet(); paths.forEach((p) => { const x = at(p); if (x && typeof x === 'object') openItems.add(x); }); };
}

/** Opens one group of the Content tab and brings it into view. */
export function openGroup(id, focus = false) {
  openGroups.add(id);
  show('content');
  const el = body.querySelector(`[data-group="${CSS.escape(id)}"]`);
  if (!el) return;
  body.scrollTop += el.getBoundingClientRect().top - body.getBoundingClientRect().top - 14;
  if (focus) el.querySelector('.group-head button').focus({ preventScroll: true });
  el.classList.add('found');
  setTimeout(() => el.classList.remove('found'), 1200);
}

/* ---------- fields ---------- */
export function field(path, label, { kind = 'text', max, placeholder, hint, rows = 3, type = 'text', mode } = {}) {
  const key = path.join('.');
  const area = kind === 'area' || kind === 'code';
  const count = max && area ? h('span.count', { 'aria-hidden': 'true' }) : null;
  const input = h(area ? 'textarea' : 'input', {
    value: at(path) ?? '', maxLength: max, placeholder, 'data-path': key, rows: area ? rows : undefined, type: area ? undefined : type,
    inputmode: mode, autocomplete: 'off', spellcheck: kind !== 'code' && type === 'text' && !mode, class: kind === 'code' ? 'code' : undefined,
    oninput: () => { store.change(() => put(path, input.value), { key }); tally(); },
  });
  const tally = () => { if (count) { count.textContent = `${input.value.length} / ${max}`; count.hidden = input.value.length < max * 0.7; } };
  tally();
  return h('label.field', {}, h('span.field-top', {}, label, count), input, hint && h('small', {}, hint));
}

/* ---------- groups and custom sections ---------- */
export function group(id, title, build, { set = openGroups, count, extra } = {}) {
  const open = set.has(id);
  const inner = h('div.group-body', { hidden: !open }, open ? build() : []);
  const tally = h('span.tally', {}, count?.() || '');
  const el = h('section.group', { 'data-group': id },
    h('h2.group-head', {}, h('button', { type: 'button', 'aria-expanded': String(open), onclick: (e) => {
      const now = !set.has(id);
      if (now) { set.add(id); inner.replaceChildren(...build()); hooks.groupOpened(id); } else set.delete(id);
      inner.hidden = !now;
      e.currentTarget.setAttribute('aria-expanded', String(now));
    } }, h('span.group-name', {}, title), tally, icon('chevron'))), extra, inner);
  el.recount = () => { tally.textContent = count?.() || ''; };
  return el;
}

const PRESET_SECTIONS = ['Certifications', 'Publications', 'Volunteering', 'Languages', 'Interests', 'Talks'];
function addSection(title) {
  if (store.content.custom_sections.length >= MAX.custom_sections) return snack(`That is the most, ${MAX.custom_sections} sections.`);
  const section = { id: makeId(), title, items: [clone(BLANK.items)] };
  const key = `custom:${section.id}`;
  store.change((c) => {
    c.custom_sections.push(section);
    const order = c.style.section_order;
    if (order.length) order.splice(order.at(-1) === 'contact' ? order.length - 1 : order.length, 0, key);
  });
  openItems.add(section.items[0]);
  openGroup(key);
  hooks.tabChanged();
  const name = body.querySelector(`[data-group="${key}"] .group-body input`);
  name.focus(); name.select();
}
export function removeSection(id) {
  const key = `custom:${id}`;
  const title = store.content.custom_sections.find((s) => s.id === id)?.title || 'Section';
  store.change((c) => {
    c.custom_sections = c.custom_sections.filter((s) => s.id !== id);
    c.style.section_order = c.style.section_order.filter((k) => k !== key);
    c.style.hidden_sections = c.style.hidden_sections.filter((k) => k !== key);
  });
  show();
  body.focus({ preventScroll: true });
  snack(`${title} removed`, 'Undo', hooks.undo);
}
export const sectionAdder = () => h('div.adder', {}, h('h2', {}, 'Add your own section'), h('div.pills', {},
  PRESET_SECTIONS.filter((t) => !store.content.custom_sections.some((s) => s.title === t)).map((t) => h('button.btn.btn-sm', { type: 'button', onclick: () => addSection(t) }, t)),
  h('button.btn.btn-sm', { type: 'button', onclick: () => addSection('New section') }, icon('plus'), 'Blank')));

export { designCards };
/** After edits that keep the forms in place. */
export function touchUp() { touchContent(); }
