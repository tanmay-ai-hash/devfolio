import { api, requireUser, toast, toLogin } from '/shared/api.js';
import { call, when, ago, titleOf, sized, openDialog, onSubmit, quiet } from '/portal/common.js';
import { draw, html, pan } from '/portal/sites-preview.js';
import { calm, play, enter, flip, banish, follow, count } from '/portal/sites-motion.js';

const $ = (id) => document.getElementById(id);
const grid = $('grid');
const cards = new Map();   // id -> {site, el}
let sites = [], designs = {};

/* ---------- thumbnails: drawn when a card comes near, one at a time, never in the middle of a scroll ---------- */
const queue = [];
let busy = false;
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) { await quiet(); await draw(queue.shift()); }
  busy = false;
}
const near = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    near.unobserve(entry.target);
    const card = cards.get(Number(entry.target.dataset.id));
    if (card) queue.push(card);
  }
  pump();
}, { rootMargin: '1200px' });
/* ---------- cards ---------- */
function fill({ site, el }) {
  const title = titleOf(site), href = `/builder?id=${site.id}`;
  el.querySelector('h2').textContent = title;
  el.querySelector('.design').textContent = designs[site.template] || site.template;
  const time = el.querySelector('time'), date = when(site.updated_at);
  if (!Number.isNaN(date.getTime())) {
    time.dateTime = date.toISOString();
    time.title = date.toLocaleString();
    time.textContent = 'Edited ' + ago(date);
  }
  if (/^#[0-9a-f]{6}$/i.test(site.accent || '')) el.querySelector('.dot').style.setProperty('--c', site.accent);
  el.querySelector('[data-open]').href = href;
  el.querySelector('.shot').href = href;
  el.querySelector('iframe').title = `Preview of ${title}`;
  el.querySelector('[data-open]').setAttribute('aria-label', `Open ${title} in the builder`);
  const born = when(site.created_at);
  el.querySelector('.born').textContent = Number.isNaN(born.getTime()) ? '' : 'Created ' + ago(born);
  for (const button of el.querySelectorAll('[data-act]')) button.setAttribute('aria-label', `${button.textContent.trim()} ${title}`);
}

/* resting the pointer on a preview scrolls through the site */
const hovers = matchMedia('(hover: hover) and (pointer: fine)');
function previewScroll(el) {
  const box = el.querySelector('.frame'), frame = el.querySelector('iframe');
  let wait;
  box.addEventListener('pointerenter', () => {
    if (!hovers.matches || calm()) return;
    wait = setTimeout(() => pan(frame, true), 350);
  });
  box.addEventListener('pointerleave', () => { clearTimeout(wait); pan(frame, false); });
}

function build(site) {
  const el = $('card').content.firstElementChild.cloneNode(true);
  const card = { site, el };
  el.dataset.id = site.id;
  cards.set(site.id, card);
  fill(card);
  previewScroll(el);
  sized.observe(el.querySelector('.shot'));
  near.observe(el);
  return card;
}

const order = {
  edited: (a, b) => when(b.updated_at) - when(a.updated_at),
  created: (a, b) => when(b.created_at) - when(a.created_at),
  title: (a, b) => titleOf(a).localeCompare(titleOf(b)),
};

const sortBy = () => $('sort').querySelector(':checked').value;

const lead = { edited: 'Latest edit', created: 'Newest site', title: 'First from A to Z' };

// moveBefore keeps a preview running while its card moves; elsewhere moving redraws it
const place = (el, before) => {
  if (grid.moveBefore && el.isConnected) grid.moveBefore(el, before);
  else grid.insertBefore(el, before);
};

/** `from` maps a card to the box it should fly in from. */
function render(from) {
  const words = $('search').value.trim().toLowerCase();
  const several = sites.length > 1;
  const fresh = [];
  $('tools').hidden = !several;
  $('skeleton').hidden = true;
  let shown = 0;
  flip(grid, () => {
    let top = true;
    [...sites].sort(order[sortBy()]).forEach((site, i) => {
      let card = cards.get(site.id);
      if (!card) { card = build(site); fresh.push(card.el); }
      card.site = site;
      // only move a card that is out of place
      if (grid.children[i] !== card.el) place(card.el, grid.children[i] || $('more'));
      const match = !several || !words || `${titleOf(site)} ${site.name || ''} ${designs[site.template] || site.template}`.toLowerCase().includes(words);
      card.el.hidden = !match;
      card.el.toggleAttribute('data-out', !match);
      // the first card of the whole library gets the wide spot
      card.el.classList.toggle('lead', match && top && !words);
      card.el.querySelector('.tag').textContent = lead[sortBy()];
      if (match) top = false;
      shown += match;
    });
    $('more').hidden = !sites.length || !!words;
  }, from);
  for (const el of fresh) if (!from?.has(el)) enter(el);
  $('empty').hidden = sites.length > 0;
  $('nomatch').hidden = !sites.length || shown > 0;
  count($('count'), sites.length);
  $('summary').textContent = !sites.length ? 'Nothing saved yet.'
    : `${sites.length} saved ${sites.length === 1 ? 'site' : 'sites'}, kept until you delete ${sites.length === 1 ? 'it' : 'them'}.`;
}

async function load() {
  $('failed').hidden = true;
  $('skeleton').hidden = sites.length > 0;
  try {
    const [list, templates] = await Promise.all([call('/api/sites'), call('/api/templates').catch(() => [])]);
    sites = list;
    designs = Object.fromEntries(templates.map((t) => [t.slug, t.name]));
    render();
  } catch (err) {
    $('skeleton').hidden = true;
    $('summary').textContent = '';
    $('failed-text').textContent = err.message;
    $('failed').hidden = false;
  }
}

/* ---------- card actions ---------- */
let current;   // the card a dialog is about

const listItem = (site) => ({ ...site, name: site.content?.name, accent: site.content?.accent });

async function download(site) {
  const res = await fetch(`/api/sites/${site.id}/export`, { credentials: 'same-origin' });
  if (res.status === 401) { toLogin(); return; }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'The download failed. Please try again.');
  const named = /filename="?([^";]+)"?/i.exec(res.headers.get('content-disposition') || '');
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), {
    href: url, download: named?.[1] || `${titleOf(site).replace(/[^\w-]+/g, '-').toLowerCase()}.zip`,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

grid.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const card = cards.get(Number(button.closest('.card').dataset.id));
  const { site } = card;
  current = card;
  if (button.dataset.act === 'look') {
    look(card);
  } else if (button.dataset.act === 'rename') {
    const dialog = $('rename-dialog');
    openDialog(dialog);
    dialog.querySelector('input').value = titleOf(site);
    dialog.querySelector('input').select();
  } else if (button.dataset.act === 'delete') {
    $('delete-text').textContent = `“${titleOf(site)}” will be deleted for good. This cannot be undone.`;
    openDialog($('delete-dialog'));
  } else {
    button.disabled = true;
    try {
      if (button.dataset.act === 'download') {
        await download(site);
      } else {
        const copy = await call(`/api/sites/${site.id}/duplicate`, { method: 'POST' });
        sites.unshift(listItem(copy));
        $('search').value = '';
        const origin = card.el.getBoundingClientRect(), grown = build(sites[0]);
        grid.insertBefore(grown.el, $('more'));
        grown.el.hidden = true;   // so the move starts from the card it was copied from
        render(new Map([[grown.el, origin]]));
        grown.el.classList.add('fresh');
        setTimeout(() => grown.el.classList.remove('fresh'), 2200);
        grown.el.querySelector('[data-open]').focus({ preventScroll: true });
        grown.el.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
        toast('Copy saved');
      }
    } catch (err) {
      toast(err.message);
    }
    button.disabled = false;
    if (document.activeElement === document.body) button.focus();
  }
});

/* ---------- quick look ---------- */
const lookDialog = $('look-dialog'), lookFrame = $('look-frame'), stage = $('stage');
function fit() {
  const width = Number($('device').querySelector(':checked').value);
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w) return;
  const s = Math.min(1, w / width);
  Object.assign(lookFrame.style, { width: `${width}px`, height: `${h / s}px`, scale: s, left: `${(w - width * s) / 2}px` });
}
new ResizeObserver(fit).observe(stage);
$('device').addEventListener('change', () => {
  fit();
  play(lookFrame, [{ opacity: 0, translate: '0 18px' }, { opacity: 1, translate: '0 0' }], 450);
});
async function look(card) {
  const title = titleOf(card.site);
  $('look-title').textContent = title;
  $('look-open').href = `/builder?id=${card.site.id}`;
  lookFrame.title = `Preview of ${title}`;
  lookFrame.removeAttribute('srcdoc');
  lookFrame.classList.remove('on');
  $('look-state').textContent = 'Drawing preview';
  if (innerWidth <= 700) $('device').querySelector('[value="390"]').checked = true;   // a phone shows the phone layout
  lookDialog.showModal();
  try {
    const page = await html(card);
    if (!lookDialog.open || current !== card) return;
    lookFrame.addEventListener('load', () => { lookFrame.classList.add('on'); $('look-state').textContent = ''; }, { once: true });
    lookFrame.srcdoc = page;
  } catch {
    $('look-state').textContent = 'Preview not available';
  }
}

/* ---------- dialogs and forms ---------- */

onSubmit($('rename-dialog').querySelector('form'), async (fields) => {
  const title = fields.title.value.trim();
  if (!title) throw new Error('Give the site a title.');
  const { site } = current;
  const saved = await call(`/api/sites/${site.id}`, { method: 'PUT', body: { title } });
  Object.assign(site, { title: saved.title, updated_at: saved.updated_at });
  fill(current);
  $('rename-dialog').close();
  render();
  const heading = current.el.querySelector('h2');
  play(heading, [{ clipPath: 'inset(0 100% 0 0)', color: '#ff5a36' }, { clipPath: 'inset(0 0% 0 0)', color: '#ff5a36', offset: 0.6 }, { clipPath: 'inset(0 0% 0 0)', color: '#f2f2f2' }], 1200);
  toast('Renamed');
});

onSubmit($('delete-dialog').querySelector('form'), async () => {
  const { site, el } = current;
  await call(`/api/sites/${site.id}`, { method: 'DELETE' });
  const open = [...grid.querySelectorAll('.card:not([hidden])')];
  const at = open.indexOf(el), neighbour = open[at + 1] || open[at - 1];
  $('delete-dialog').close();
  await banish(el);
  sites = sites.filter((s) => s.id !== site.id);
  cards.delete(site.id);
  flip(grid, () => el.remove());
  render();
  (neighbour?.querySelector('[data-open]') || $('sites-title')).focus();
  toast('Site deleted');
});

// old bookmarks to the account tab
if (location.hash === '#account') location.replace('/account');

follow(grid);
$('search').addEventListener('input', () => render());
$('sort').addEventListener('change', () => render());
$('search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('search').value) { e.preventDefault(); $('search').value = ''; render(); }
});
addEventListener('keydown', (e) => {
  if (e.key !== '/' || $('tools').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('input, textarea, select, dialog')) return;
  e.preventDefault();
  $('search').focus();
});
$('clear').addEventListener('click', () => { $('search').value = ''; render(); $('search').focus(); });
$('retry').addEventListener('click', load);
// coming back with the Back button: the builder may have changed things
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

try {
  await requireUser();
  await load();
} catch (err) {
  $('skeleton').hidden = true;
  $('summary').textContent = '';
  $('failed-text').textContent = err.status ? err.message : 'Could not reach the server. Check your connection and try again.';
  $('failed').hidden = false;
  $('retry').onclick = () => location.reload();
}
