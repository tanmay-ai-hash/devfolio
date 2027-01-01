// The Sections tab: one row per section on the site, empty ones gathered below, the rest under "More options".
import { h, icon, iconButton, snack, sortable } from './ui.js';
import { store } from './store.js';
import { SECTIONS, sectionFilled, sectionOrder } from './model.js';
import { hooks, design, openGroup, sectionAdder } from './panels.js';

let more = false;            // "More options" stays as it was across undo and redo

const customOf = (key) => store.content.custom_sections.find((s) => `custom:${s.id}` === key);
/** The name a section has when it is not renamed: the design's own title. */
const ownName = (key) => design().titles?.[key] || SECTIONS[key];
const stored = (key) => (customOf(key) ? customOf(key).title : store.content.style.section_titles[key] || '');
const nameOf = (key) => stored(key).trim() || (customOf(key) ? 'Untitled section' : ownName(key));
const isHidden = (key) => store.content.style.hidden_sections.includes(key);

function rename(key, value) {
  store.change((c) => {
    const custom = customOf(key);
    if (custom) custom.title = value;
    else if (value.trim() && value.trim() !== ownName(key)) c.style.section_titles[key] = value;
    else delete c.style.section_titles[key];
  }, { key: `title.${key}` });
}

/** "Tap" on a finger-only screen, "Click" elsewhere. */
const press = () => (matchMedia('(hover:none)').matches ? 'Tap' : 'Click');

export function sectionsTab() {
  const rows = h('div.items.section-list');
  const empty = h('div.section-empty');
  let listed = [];

  /** Moves a listed section. Empty ones keep their place, so they return to it once filled in. */
  const reorder = (from, to) => {
    const moved = [...listed], among = new Set(listed);
    moved.splice(to, 0, moved.splice(from, 1)[0]);
    const next = sectionOrder(store.content).map((k) => (among.has(k) ? moved.shift() : k));
    store.change((c) => { c.style.section_order = next; });
    draw({ i: to, what: to < from ? '.mv-up:not(:disabled), .mv-down' : '.mv-down:not(:disabled), .mv-up' });
  };

  const row = (key, i) => {
    const off = isHidden(key);
    const see = iconButton(off ? 'off' : 'eye', '', () => {
      store.change((c) => { c.style.hidden_sections = off ? c.style.hidden_sections.filter((k) => k !== key) : [...c.style.hidden_sections, key]; });
      draw({ i, what: '.see' });
    }, { class: 'see' });
    const up = iconButton('up', '', () => reorder(i, i - 1), { disabled: i === 0, class: 'mv-up' });
    const down = iconButton('down', '', () => reorder(i, i + 1), { disabled: i === listed.length - 1, class: 'mv-down' });
    const text = h('span');
    const name = h('button.section-name', { type: 'button', 'data-path': `title.${key}`, title: SECTIONS[key] ? `${SECTIONS[key]}. ${press()} to rename` : `${press()} to rename`, onclick: () => edit() }, text, off && h('small', {}, 'Hidden'));
    const label = () => {
      const now = nameOf(key);
      text.textContent = now;
      const says = { [off ? 'Show' : 'Hide']: see, Rename: name };
      for (const [verb, el] of Object.entries(says)) el.setAttribute('aria-label', `${verb} ${now}${el === name && off ? ', hidden' : ''}`);
      up.setAttribute('aria-label', `Move ${now} up`);
      down.setAttribute('aria-label', `Move ${now} down`);
      see.title = off ? 'Show' : 'Hide'; up.title = 'Move up'; down.title = 'Move down';
    };
    const edit = () => {
      const before = stored(key);
      const input = h('input', { type: 'text', value: nameOf(key), maxLength: 80, autocomplete: 'off', 'aria-label': `New name for ${nameOf(key)}`, 'data-path': `title.${key}` });
      let done = false;
      const finish = (focus) => {
        if (done) return;
        done = true;
        // a section of your own needs a name; a blank one gets back the name it had
        if (customOf(key) && !stored(key).trim() && before.trim()) rename(key, before);
        label();
        if (input.isConnected) input.replaceWith(name);
        if (focus) name.focus();
      };
      input.addEventListener('input', () => rename(key, input.value));
      input.addEventListener('blur', () => setTimeout(finish));      // after an undo has swapped the rows
      input.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') { if (stored(key) !== before) rename(key, before); finish(true); } else return;
        e.preventDefault();
      });
      name.replaceWith(input);
      input.focus(); input.setSelectionRange(0, input.value.length, 'backward');      // a long name shows its start
      hooks.groupOpened(key);
    };
    label();
    return h('div.item.section-row', { 'data-sort': '', class: off ? 'off' : '' },
      h('div.item-head', {}, h('span.grip', { 'aria-hidden': 'true', title: 'Drag to reorder' }, icon('grip')), name, h('span.moves', {}, up, down), see));
  };

  const fill = (key) => {        // adding a section that was hidden means it should be seen
    if (isHidden(key)) store.change((c) => { c.style.hidden_sections = c.style.hidden_sections.filter((k) => k !== key); });
    openGroup(key, true);
    hooks.tabChanged();
  };

  const draw = (focus) => {
    const order = sectionOrder(store.content);
    listed = order.filter((k) => sectionFilled(store.content, k));
    const bare = order.filter((k) => !listed.includes(k));
    rows.replaceChildren(...listed.map(row));
    empty.hidden = !bare.length;
    const plain = (k) => stored(k).trim() || SECTIONS[k] || nameOf(k);       // "Achievements" says more here than the design's own title
    empty.replaceChildren(h('h2', {}, 'Empty, so not on your site'), h('div.pills', {},
      bare.map((k) => h('button.btn.btn-sm', { type: 'button', 'aria-label': `Fill in ${plain(k)}`, onclick: () => fill(k) }, icon('plus'), plain(k)))));
    const s = store.content.style;
    reset.hidden = !(s.section_order.length || s.hidden_sections.length || Object.keys(s.section_titles).length);
    if (focus) rows.children[focus.i]?.querySelector(focus.what)?.focus();
  };

  const reset = h('button.section-reset', { type: 'button', onclick: () => {
    store.change((c) => { c.style.section_order = []; c.style.hidden_sections = []; c.style.section_titles = {}; });
    draw();
    toggle.focus();
    snack('Sections are back to how they started', 'Undo', hooks.undo);
  } }, 'Reset order, names and hiding');
  const extra = h('div.section-extra', { id: 'section-extra', hidden: !more }, sectionAdder(), reset);
  const toggle = h('button.section-more', { type: 'button', 'aria-expanded': String(more), 'aria-controls': 'section-extra', onclick: () => {
    more = !more;
    extra.hidden = !more;
    toggle.setAttribute('aria-expanded', String(more));
    if (more) extra.scrollIntoView({ block: 'nearest' });
  } }, 'More options', icon('chevron'));

  sortable(rows, (from, to) => reorder(from, to));
  draw();
  return [h('p.lead', {}, `Drag to reorder. ${press()} a name to change it.`), rows, empty, toggle, extra];
}
