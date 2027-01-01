// The Content tab.
import { api } from '/shared/api.js';
import { h, icon, iconButton, snack, sortable, dropTarget } from './ui.js';
import { store } from './store.js';
import { BLANK, MAX, clone, isEmpty, itemName, sectionFilled, sectionOrder } from './model.js';
import { at, body, hooks, tab, openGroups, openItems, field, openGroup, sectionAdder, removeSection, show } from './panels.js';

const IMAGE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
/** Phone photos are often over the 4 MB limit: shrink those here instead of refusing them. */
async function fitImage(file) {
  if (file.size <= 3.5e6 || file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/webp', 0.86));
  return new File([blob], blob.type === 'image/webp' ? 'photo.webp' : 'photo.png', { type: blob.type });
}

function imageField(path, label) {
  const holder = h('div.image-field');
  const owner = at(path.slice(0, -1));          // the object itself, so a reorder during an upload cannot misplace it
  const key = path.at(-1);
  const draw = (note = '', bad = false) => {
    const value = owner[key];
    const pick = h('input.sr', { type: 'file', accept: IMAGE.join(','), 'aria-label': `${label}: choose a file`, 'data-path': path.join('.'), onchange: () => pick.files[0] && upload(pick.files[0]) });
    holder.replaceChildren(h('span.field-top', {}, label), h('div.image-row', {},
      value ? h('img', { src: `/media/${value}`, alt: '' }) : h('span.image-none', {}, icon('image')),
      h('div', {}, h('label.btn.btn-sm.file', {}, pick, value ? 'Replace' : 'Add image'),
        value && h('button.btn.btn-sm', { type: 'button', onclick: () => { store.change(() => { owner[key] = ''; }); draw(); holder.querySelector('input').focus(); } }, 'Remove'),
        h('small', { class: bad ? 'error' : '', role: 'status' }, note || (value ? '' : 'Or drop one here.')))));
  };
  const upload = async (file) => {
    if (!IMAGE.includes(file.type)) return draw('That is not a PNG, JPG, GIF or WebP image.', true);
    draw('Uploading');
    try {
      const image = await fitImage(file);
      if (image.size > 4 * 1024 * 1024) return draw('That image is over 4 MB. Pick a smaller one.', true);
      const form = new FormData();
      form.append('file', image);
      const { name } = await api('/api/upload-image', { method: 'POST', body: form });
      store.change(() => { owner[key] = name; });
      draw('Added');
    } catch (err) { draw(err.status ? err.message : 'The upload did not go through. Try again.', true); }
  };
  draw();
  dropTarget(holder, upload);
  return holder;
}

/** Short words as chips: Enter or a comma adds, a click opens move and remove. */
function chips(path, label, max, placeholder) {
  const box = h('div.chips');
  let chosen = -1;
  const edit = (fn) => store.change(() => fn(at(path)));
  const add = (text) => {
    const words = text.split(/[,\n;]+/).map((w) => w.trim().slice(0, 200)).filter(Boolean);
    const have = new Set(at(path).map((w) => w.toLowerCase()));
    const fresh = words.filter((w) => !have.has(w.toLowerCase()) && have.add(w.toLowerCase())).slice(0, max - at(path).length);
    if (fresh.length) edit((all) => all.push(...fresh));
  };
  const draw = (focus, index) => {
    const words = at(path), full = words.length >= max;
    let redrawn = false;                        // replacing the box blurs the input: do not add its text twice
    const commit = (next) => { redrawn = true; add(input.value); draw(next); };
    const input = h('input', {
      type: 'text', placeholder: full ? `That is the most, ${max}` : placeholder, disabled: full, 'aria-label': `Add to ${label}`, 'data-path': path.join('.'),
      onkeydown: (e) => {
        if ((e.key === 'Enter' || e.key === ',') && !e.isComposing) { e.preventDefault(); commit('input'); }
        if (e.key === 'Backspace' && !input.value && words.length) { e.preventDefault(); chosen = words.length - 1; redrawn = true; draw('chip'); }
      },
      onpaste: (e) => { const t = e.clipboardData.getData('text'); if (/[,\n;]/.test(t)) { e.preventDefault(); redrawn = true; add(t); draw('input'); } },
      onblur: () => { if (!redrawn && input.value.trim()) { redrawn = true; add(input.value); setTimeout(() => box.isConnected && draw(), 150); } },
    });
    const move = (i, by) => { edit((l) => l.splice(i + by, 0, l.splice(i, 1)[0])); chosen = i + by; draw('chip'); };
    const remove = (i) => { edit((l) => l.splice(i, 1)); chosen = -1; draw('input'); };
    box.replaceChildren(h('ul', { 'aria-label': label }, words.map((word, i) => h('li', { class: i === chosen ? 'on' : '' },
      i === chosen && i > 0 && iconButton('left', `Move ${word} earlier`, () => move(i, -1)),
      h('button.word', { type: 'button', 'aria-expanded': String(i === chosen), onclick: () => { chosen = chosen === i ? -1 : i; draw('chip', i); },
        onkeydown: (e) => {
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(i); }
          if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); move(i, -1); }
          if (e.key === 'ArrowRight' && i < words.length - 1) { e.preventDefault(); move(i, 1); }
        } }, word),
      i === chosen && i < words.length - 1 && iconButton('right', `Move ${word} later`, () => move(i, 1)),
      i === chosen && iconButton('close', `Remove ${word}`, () => remove(i))))), input);
    if (focus === 'input') input.focus();
    if (focus === 'chip') (box.querySelector('li.on .word') || box.querySelectorAll('.word')[index] || input).focus();
  };
  draw();
  return h('div.chip-field', {}, path.length > 1 && h('span.field-top', {}, label), box);   // alone in its group, the group's name is enough
}

/* ---------- rarely needed fields, folded away ---------- */
let more = false;                               // one card is open at a time, so one switch is enough
const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!v?.trim());
/** `label` names what is inside, and a count says when some of it is already filled in. */
function fold(label, paths, build) {
  const inner = h('div.fold-body', { hidden: !more }, more ? build() : []);
  const tally = h('span.tally');
  const el = h('div.fold', {}, h('button.fold-head', { type: 'button', 'aria-expanded': String(more), onclick: (e) => {
    more = !more;
    inner.replaceChildren(...(more ? build() : []));
    inner.hidden = !more;
    e.currentTarget.setAttribute('aria-expanded', String(more));
    if (more) reveal(el);
  } }, h('span', {}, label), tally, icon('chevron')), inner);
  el.recount = () => { const n = paths.filter((p) => filled(at(p))).length; tally.textContent = n ? `${n} filled in` : ''; };
  el.recount();
  return el;
}

/** Scrolls just enough to show what was opened, never past its top. */
function reveal(el) {
  const box = body.getBoundingClientRect(), r = el.getBoundingClientRect();
  const by = Math.min(r.bottom - box.bottom + parseFloat(getComputedStyle(body).paddingBottom), r.top - box.top - 14);
  if (by > 0) body.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
/** Redraws with `find()` staying where it is on screen, although things above it may close. */
function still(find, redraw) {
  const top = find()?.getBoundingClientRect().top;
  redraw();
  const el = find();
  if (el && top !== undefined) body.scrollTop += el.getBoundingClientRect().top - top;
  return el;
}

/* ---------- lists of cards ---------- */
/** A list you can add to, remove from and reorder, with one card open at a time. `fields(path)` builds the open card. */
function list(path, { key, one, max, fields }) {
  const items = h('div.items');
  const draw = (focus) => {
    const data = at(path);
    items.replaceChildren(...data.map((item, i) => card(item, i, data.length)));
    add.disabled = data.length >= max;
    note.textContent = data.length >= max ? `That is the most, ${max}.` : '';
    if (focus) items.children[focus.i]?.querySelector(focus.what)?.focus({ preventScroll: true });
  };
  const only = (item) => { at(path).forEach((x) => openItems.delete(x)); more = false; if (item) openItems.add(item); };
  const move = (from, to, what) => {
    if (to < 0 || to >= at(path).length) return;
    store.change(() => { const l = at(path); l.splice(to, 0, l.splice(from, 1)[0]); });
    still(() => items.children[to], () => draw({ i: to, what: what || '.grip' }));
  };
  const card = (item, i, total) => {
    const open = openItems.has(item);
    const name = itemName(key, item) || `New ${one}`;
    const title = h('span', {}, name);
    const where = [...path, i];
    const toggle = () => {
      still(() => items.children[i], () => { only(open ? null : item); draw({ i, what: '.item-title' }); });
      if (!open) reveal(items.children[i]);
    };
    const inside = h('div.item-body', { hidden: !open, oninput: () => { title.textContent = itemName(key, item) || `New ${one}`; } }, open ? [...fields(where),
      h('div.item-foot', {},
        total > 1 && iconButton('up', `Move ${name} up`, () => move(i, i - 1, '.mv-up:not(:disabled), .mv-down'), { disabled: i === 0, class: 'mv-up' }),
        total > 1 && iconButton('down', `Move ${name} down`, () => move(i, i + 1, '.mv-down:not(:disabled), .mv-up'), { disabled: i === total - 1, class: 'mv-down' }),
        h('button.quiet', { type: 'button', 'aria-label': `Remove ${name}`, onclick: () => {
          store.change(() => at(path).splice(i, 1));
          draw();
          (items.children[Math.min(i, items.children.length - 1)]?.querySelector('.item-title') || add).focus();
          snack(`${itemName(key, item) || `The ${one}`} removed`, 'Undo', hooks.undo);
        } }, 'Remove'))] : []);
    return h('div.item', { 'data-sort': '', 'data-at': JSON.stringify(where), class: open ? 'open' : '' },
      h('div.item-head', {},
        total > 1 && h('button.grip', { type: 'button', 'aria-label': `Reorder ${name} with the up and down arrow keys`, title: 'Drag to reorder', onkeydown: (e) => {
          const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (by) { e.preventDefault(); move(i, i + by); }
        } }, icon('grip')),
        h('button.item-title', { type: 'button', 'aria-expanded': String(open), onclick: toggle }, title, icon('chevron'))),
      inside);
  };
  const note = h('small');
  const add = h('button.btn.btn-sm', { type: 'button', onclick: () => {
    const fresh = clone(BLANK[key]);
    store.change(() => at(path).push(fresh));
    only(fresh);
    const last = at(path).length - 1;
    draw({ i: last, what: '.item-body input' });
    reveal(items.children[last]);
  } }, icon('plus'), `Add ${one}`);
  sortable(items, move);
  draw();
  return h('div.list', {}, items, add, note);
}

const LINK = { mode: 'url', max: 500 };
const LISTS = {
  links: { one: 'link', fields: (p) => [field([...p, 'label'], 'Label', { max: 200, placeholder: 'GitHub' }), field([...p, 'url'], 'Address', { ...LINK, placeholder: 'github.com/you' })] },
  projects: { one: 'project', fields: (p) => [field([...p, 'title'], 'Title', { max: 200 }), field([...p, 'description'], 'Description', { kind: 'area', max: 2000, rows: 3 }),
    fold('Link, image and tags', [[...p, 'link'], [...p, 'image'], [...p, 'tags']], () => [field([...p, 'link'], 'Link', { ...LINK, placeholder: 'yourproject.com' }),
      imageField([...p, 'image'], 'Image'), chips([...p, 'tags'], 'Tags', MAX.tags, 'Type a tag, press Enter')])] },
  experience: { one: 'role', fields: (p) => [field([...p, 'role'], 'Role', { max: 200 }), field([...p, 'place'], 'Company or club', { max: 200 }), field([...p, 'years'], 'Years', { max: 200, placeholder: '2025 - 2026' }),
    field([...p, 'description'], 'What you did', { kind: 'area', max: 2000, rows: 3 })] },
  education: { one: 'school', fields: (p) => [field([...p, 'institution'], 'School or university', { max: 200 }), field([...p, 'degree'], 'Degree or subjects', { max: 200 }), field([...p, 'years'], 'Years', { max: 200, placeholder: '2023 - 2027' })] },
  achievements: { one: 'achievement', fields: (p) => [field([...p, 'title'], 'Title', { max: 200 }), field([...p, 'detail'], 'Detail', { kind: 'area', max: 2000, rows: 2 }),
    fold('Year and link', [[...p, 'years'], [...p, 'link']], () => [field([...p, 'years'], 'Year', { max: 200 }), field([...p, 'link'], 'Link', LINK)])] },
  items: { one: 'entry', fields: (p) => [field([...p, 'title'], 'Title', { max: 200 }), field([...p, 'text'], 'Text', { kind: 'area', max: 2000 }),
    fold('Subtitle and link', [[...p, 'subtitle'], [...p, 'link']], () => [field([...p, 'subtitle'], 'Subtitle', { max: 200 }), field([...p, 'link'], 'Link', LINK)])] },
};
const listOf = (path, key) => list(path, { key, max: MAX[key], ...LISTS[key] });

/* ---------- groups: one open at a time ---------- */
const GROUPS = {
  you: ['You', () => [field(['name'], 'Name', { max: 120 }), field(['headline'], 'Headline', { kind: 'area', rows: 2, max: 240, placeholder: 'What you do, in one line' }),
    field(['intro'], 'Intro', { kind: 'area', rows: 2, max: 600, placeholder: 'A line or two under the headline' })]],
  about: ['About and photo', () => [field(['about'], 'About', { kind: 'area', rows: 6, max: 4000 }), imageField(['photo'], 'Your photo')]],
  contact: ['Contact and links', () => [field(['email'], 'Email', { type: 'email', max: 200 }), h('div.field', {}, h('span.field-top', {}, 'Links'), listOf(['links'], 'links')),
    fold('Phone and location', [['phone'], ['location']], () => [field(['phone'], 'Phone', { type: 'tel', max: 200 }), field(['location'], 'Location', { max: 200, placeholder: 'City, country' })])]],
  skills: ['Skills', () => [chips(['skills'], 'Skills', MAX.skills, 'Type a skill, press Enter')]],
  ...Object.fromEntries([['projects', 'Projects'], ['experience', 'Experience'], ['education', 'Education'], ['achievements', 'Achievements']]
    .map(([key, title]) => [key, [title, () => [listOf([key], key)]]])),
};
const customGroup = (s, i) => [s.title || 'Untitled section', () => [field(['custom_sections', i, 'title'], 'Section title', { max: 80 }), listOf(['custom_sections', i, 'items'], 'items'),
  h('button.quiet.end', { type: 'button', onclick: () => removeSection(s.id) }, 'Remove this section')]];

let first = true, shownOpen = null, adding = false;
const groupEl = (id) => body.querySelector(`[data-group="${CSS.escape(id)}"]`);

function section(id, [title, build]) {
  const open = openGroups.has(id);
  const tally = h('span.tally');
  const el = h('section.group', { 'data-group': id },
    h('h2.group-head', {}, h('button', { type: 'button', 'aria-expanded': String(open), onclick: () => {
      openGroups.clear();
      if (!open) openGroups.add(id);
      adding = false;
      const now = still(() => groupEl(id), () => show('content'));
      (now?.querySelector('.group-head button') || body.querySelector('.add-open')).focus({ preventScroll: true });   // an empty one goes back under "Add something"
      if (!open) { reveal(now); hooks.groupOpened(id); }
    } }, h('span.group-name', {}, title), tally, icon('chevron'))), h('div.group-body', { hidden: !open }, open ? build() : []));
  el.recount = () => {
    const c = store.content, list = id.startsWith('custom:') ? c.custom_sections.find((s) => `custom:${s.id}` === id)?.items : c[id];
    tally.textContent = c.style.hidden_sections.includes(id) ? 'Hidden' : Array.isArray(list) && list.length ? list.length : '';
  };
  el.recount();
  return el;
}

/** Starts an empty section: its first entry is ready to type in. */
function begin(id) {
  adding = false;
  if (LISTS[id]) {
    const fresh = clone(BLANK[id]);
    store.change((c) => c[id].push(fresh));
    openItems.add(fresh);
  }
  openGroup(id);
  groupEl(id).querySelector('.item-body input, .group-body input:not([type=file]), .group-body textarea').focus({ preventScroll: true });
}
/** Every built-in part that is not on the site yet, then ideas for sections of your own up to six, then a blank one. */
function adder(empty) {
  const own = [...sectionAdder().querySelectorAll('button')];
  const blank = own.pop();
  blank.replaceChildren('Something else');
  const picks = [...empty.map((id) => h('button.btn.btn-sm', { type: 'button', onclick: () => begin(id) }, GROUPS[id][0])), ...own].slice(0, Math.max(6, empty.length));   // never drop a built-in one: Contact comes last
  const panel = h('div.pills', { id: 'add-picks', hidden: !adding, role: 'group', 'aria-label': 'What to add', onkeydown: (e) => { if (e.key === 'Escape') { toggle(); opener.focus(); } } }, picks, blank);
  panel.addEventListener('click', () => { adding = false; }, true);      // before the pick redraws the tab
  const toggle = () => {
    adding = !adding;
    panel.hidden = !adding;
    opener.setAttribute('aria-expanded', String(adding));
    if (adding) { reveal(foot); picks[0]?.focus({ preventScroll: true }); }
  };
  const opener = h('button.btn.add-open', { type: 'button', 'aria-expanded': String(adding), 'aria-controls': 'add-picks', onclick: toggle }, icon('plus'), 'Add something');
  const foot = h('div.add', {}, h('div.add-row', {}, opener,
    !isEmpty(store.content) && h('button.quiet', { type: 'button', onclick: () => hooks.resume() }, 'Fill from a resume')), panel);
  return foot;
}

export function contentTab() {
  const c = store.content;
  if (first) { first = false; if (openGroups.size === 1 && openGroups.has('you') && !isEmpty(c)) openGroups.clear(); }
  const open = [...openGroups].at(-1);           // openGroup() only ever adds: the newest one wins
  openGroups.clear();
  if (open) openGroups.add(open);
  if (open !== shownOpen) { shownOpen = open; more = false; }
  const order = ['you', ...sectionOrder(c)];     // as on the site
  const here = (id) => id === 'you' || id === open || id.startsWith('custom:') || sectionFilled(c, id);
  return [
    isEmpty(c) && h('button.resume-again', { type: 'button', onclick: () => hooks.resume() }, icon('file'), h('span', {}, h('b', {}, 'Fill from a resume'), h('small', {}, 'The quickest way to start'))),
    h('div.groups', {}, order.filter(here).map((id) => {
      const i = c.custom_sections.findIndex((s) => `custom:${s.id}` === id);
      return section(id, i < 0 ? GROUPS[id] : customGroup(c.custom_sections[i], i));
    })),
    adder(order.filter((id) => !here(id))),
  ].filter(Boolean);
}
/** After edits that keep the forms in place: counts and custom titles follow. */
export function touchContent() {
  if (tab !== 'content') return;
  body.querySelectorAll('.groups .group, .fold').forEach((g) => g.recount());
  for (const s of store.content.custom_sections) {
    const name = groupEl(`custom:${s.id}`)?.querySelector('.group-name');
    if (name) name.textContent = s.title || 'Untitled section';
  }
}
