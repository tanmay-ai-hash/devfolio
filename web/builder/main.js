// Starts the builder: a new site goes resume -> check -> design -> editor, a saved one opens in the editor.
import { api, requireUser } from '/shared/api.js';
import { h, snack, dropTarget } from './ui.js';
import { store } from './store.js';
import { LABELS, bringIn, clone, found, hex, isEmpty, itemName, normalize, withSample } from './model.js';
import { Preview } from './preview.js';
import * as panels from './panels.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const narrow = matchMedia('(max-width:900px)');
let user, templates = [], preview;
let fresh = null, fromBlank = false;             // the content of a new site before it reaches the editor
let wantedDesign = params.get('template') || '';
const wantedAccent = hex(params.get('accent') || '');
let stopThumbs = () => {};

const ago = (time) => {
  const min = Math.round((Date.now() - time) / 60000);
  if (min < 1) return 'just now';
  const [n, unit] = min < 60 ? [min, 'minute'] : min < 1440 ? [Math.round(min / 60), 'hour'] : [Math.round(min / 1440), 'day'];
  return new Intl.RelativeTimeFormat('en').format(-n, unit);
};

/* ---------- views ---------- */
function view(name) {
  document.body.dataset.view = name;
  const editor = name === 'editor';
  document.querySelectorAll('[data-flow]').forEach((x) => { x.hidden = editor; });
  $('editor').hidden = !editor;
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `v-${name}`; });
  const at = { start: 0, reading: 0, review: 1, design: 2 }[name] ?? -1;
  document.querySelector('.steps').hidden = at < 0;
  document.querySelectorAll('.steps li').forEach((li, i) => {
    li.classList.toggle('done', i < at);
    if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  stopThumbs(); stopThumbs = () => {};
  $('designs').replaceChildren();
  scrollTo(0, 0);
  document.querySelector(`#v-${name} h1`)?.focus({ preventScroll: true });
}

function problem(title, text, retry) {
  $('t-problem').textContent = title;
  $('problem-text').textContent = text;
  $('problem-retry').hidden = !retry;
  $('problem-retry').onclick = retry;
  view('problem');
}

/* ---------- reading a resume ---------- */
/** Lines lift off a resume as it is scanned and land as blocks on a page. */
function scene() {
  const lines = [62, 40, 0, 88, 94, 70, 0, 52, 90, 84, 0, 46, 76];
  return h('div.scene', { 'aria-hidden': 'true' },
    h('div.paper', {}, lines.map((w, i) => h('i', { style: `--w:${w}%;--i:${i}`, class: w ? '' : 'gap' })), h('b.scan')),
    h('div.fly', {}, Array.from({ length: 7 }, (_, i) => h('i', { style: `--i:${i}` }))),
    h('div.page', {}, h('span.dots', {}, h('b'), h('b'), h('b')), ['big', 'mid', 'pic', 'pic', 'line', 'line'].map((kind, i) => h('i', { class: kind, style: `--i:${i}` }))));
}

let reading = 0;                                 // goes up with every read or cancel, so late answers are ignored
/** Sends the PDF. Resolves to { content, keys }; throws an Error with a plain message. */
async function readResume(file) {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') throw new Error('That is not a PDF. Save your resume as a PDF and try again.');
  if (file.size > 4 * 1024 * 1024) throw new Error('That PDF is over 4 MB. Export a smaller one and try again.');
  const form = new FormData();
  form.append('file', file);
  let data;
  try {
    [data] = await Promise.all([api('/api/resume', { method: 'POST', body: form }), sleep(still ? 0 : 1600)]);
  } catch (err) {
    if (err.status === 401) throw new Error('You are signed out. Log in again in another tab, then retry.');
    throw err.status ? err : new Error('We could not reach the server. Check your connection and try again.');
  }
  const keys = found(data.content).filter((k) => !data.filled || data.filled.includes(k));
  if (!keys.length) throw new Error('We could not find resume details in that PDF. If it is a scan, export it from the app you wrote it in, or start blank.');
  return { content: Object.fromEntries(keys.map((k) => [k, data.content[k]])), keys };
}

async function newFromResume(file) {
  const turn = ++reading;
  $('start-error').textContent = '';
  $('reading-file').textContent = file.name;
  $('reading-scene').replaceChildren(scene());
  view('reading');
  try {
    const { content, keys } = await readResume(file);
    if (turn !== reading) return;
    fromBlank = false;
    fresh = normalize({ ...content, name: content.name || user.full_name, email: content.email || user.email });
    review(keys);
  } catch (err) {
    if (turn !== reading) return;
    view('start');
    $('start-error').textContent = err.message;
  }
  $('reading-scene').replaceChildren();
}

function review(keys) {
  const has = new Set(keys);
  const edit = (key, tag, max) => {
    const input = h(tag, { type: tag === 'input' ? 'text' : undefined, value: fresh[key], maxLength: max, rows: tag === 'textarea' ? 2 : undefined, oninput: () => { fresh[key] = input.value; } });
    return h('label.field', {}, LABELS[key], input);
  };
  const row = (key) => {
    const items = fresh[key].map((x) => itemName(key, x)).filter(Boolean);
    const short = (n) => [...items.slice(0, n), ...(items.length > n ? [`and ${items.length - n} more`] : [])];
    return h('div.found-row', {}, h('b', {}, String(fresh[key].length)), h('div', {}, h('h2', {}, LABELS[key]),
      key === 'skills' ? h('p.words', {}, short(14).map((s) => h('span', {}, s))) : h('ul', {}, short(5).map((s) => h('li', {}, s)))));
  };
  const got = ['projects', 'experience', 'education', 'skills', 'achievements', 'custom_sections', 'links'].filter((k) => has.has(k));
  const missing = ['headline', 'about', 'projects', 'experience', 'education', 'skills'].filter((k) => !has.has(k)).map((k) => LABELS[k].toLowerCase());
  const contact = ['email', 'phone', 'location'].map((k) => fresh[k]).filter(Boolean);
  $('found').replaceChildren(
    h('div.found-main.glass.sheet', {}, edit('name', 'input', 120), edit('headline', 'textarea', 240),
      contact.length > 0 && h('p.found-contact', {}, contact.map((x) => h('span', {}, x))),
      missing.length > 0 && h('p.muted', {}, `Not found: ${missing.join(', ')}. You can add ${missing.length > 1 ? 'these' : 'this'} in the editor.`)),
    got.length ? h('div.found-list.glass.sheet', {}, got.map(row)) : '');
  $('found').querySelectorAll('.found-row, .found-main > *').forEach((x, i) => { x.classList.add('rise'); x.style.setProperty('--d', `${0.1 + i * 0.06}s`); });
  view('review');
}

/* ---------- picking a design ---------- */
function pickDesign() {
  const empty = isEmpty(fresh);
  const accent = (slug) => wantedAccent || panels.designAccent(slug);
  $('design-lead').textContent = empty ? 'Shown with sample text, since yours is still blank. You can switch at any time.' : 'These are your own words. You can switch at any time.';
  view('design');
  const { els, thumbs } = panels.designCards(templates, (slug) => ({ ...(empty ? withSample(fresh) : clone(fresh)), accent: accent(slug) }), wantedDesign, (slug) => {
    const name = fresh.name.trim();
    store.dropDraft(null);
    openEditor({ title: name ? `${name}'s site` : 'My site', template: slug, content: { ...clone(fresh), accent: accent(slug) } }, { dirty: true });
    store.save();
  });
  els.forEach((el, i) => { el.classList.add('rise'); el.style.setProperty('--d', `${0.1 + i * 0.06}s`); });
  $('designs').replaceChildren(...els);
  stopThumbs = () => thumbs.forEach((t) => t.stop());
}

/* ---------- a new resume for an existing site ---------- */
let readForSite = () => {};
function resumeDialog() {
  const box = $('redo-resume'), inner = $('rr-body');
  const foot = (...more) => h('div.row', {}, h('button.btn', { type: 'button', onclick: () => box.close() }, 'Cancel'), ...more);
  const title = (text) => h('h2', { id: 'rr-title' }, text);
  const ask = (message = '') => {
    const pick = h('input.sr', { type: 'file', accept: 'application/pdf,.pdf', onchange: () => pick.files[0] && readForSite(pick.files[0]) });
    inner.replaceChildren(title('Fill from a resume'), h('p', {}, 'Choose a PDF, or drop it here. Nothing changes until you say so.'),
      h('p.error', { role: 'alert' }, message), foot(h('label.btn.btn-solid.file', {}, pick, 'Choose a PDF')));
    if (box.open) pick.focus();
  };
  const choose = ({ content, keys }) => {
    const part = normalize(content);
    const boxes = keys.map((key) => h('label.tick', {}, h('input', { type: 'checkbox', checked: true, value: key }), h('b', {}, LABELS[key]), h('span', {}, Array.isArray(part[key]) ? `${part[key].length} found` : part[key])));
    const way = (value, name, text, on) => h('label.way', {}, h('input', { type: 'radio', name: 'rr-mode', value, checked: on }), h('span', {}, h('b', {}, name), h('small', {}, text)));
    const use = () => {
      const picked = boxes.map((b) => b.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
      const mode = inner.querySelector('[name=rr-mode]:checked').value;
      box.close();
      if (!picked.length) return;
      store.change((c) => bringIn(c, content, picked, mode));
      panels.show('content');
      snack(mode === 'replace' ? 'Replaced from your resume' : 'Added from your resume', 'Undo', () => travel('undo'));
    };
    inner.replaceChildren(title('What should change?'),
      h('div.ways', { role: 'radiogroup', 'aria-label': 'How to use it' }, way('merge', 'Add what is new', 'Keeps your edits and fills the gaps', true), way('replace', 'Replace', 'Swaps the ticked parts for the resume')),
      h('div.ticks', {}, boxes), foot(h('button.btn.btn-solid', { type: 'button', onclick: use }, 'Use it')));
    inner.querySelector('input').focus();
  };
  readForSite = async (file) => {
    const turn = ++reading;
    inner.replaceChildren(scene(), title('Reading your resume'), h('p', { role: 'status' }, file.name), foot());
    try {
      const got = await readResume(file);
      if (turn === reading) choose(got);
    } catch (err) { if (turn === reading) ask(err.message); }
  };
  ask();
  box.showModal();
}
$('redo-resume').addEventListener('close', () => { reading += 1; $('rr-body').replaceChildren(); });
dropTarget($('redo-resume'), (file) => readForSite(file));

/* ---------- the editor ---------- */
function openEditor(site, options) {
  view('editor');
  if (!preview) setUpEditor();
  setSide('edit');
  store.load(site, options);
}

function setSide(side) {
  $('editor').dataset.side = side;
  document.querySelectorAll('.flip button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
  preview.setActive(!narrow.matches || side === 'preview');
}

const STATES = { waiting: 'Unsaved changes', saving: 'Saving', saved: 'Saved', idle: '', signedout: 'Not saved. You are signed out.', gone: 'Not saved. This site was deleted.' };
/** Logging in happens in another tab, so nothing typed here is lost; coming back saves. */
function logIn() {
  window.open('/login?next=/dashboard', '_blank', 'noopener');
  addEventListener('focus', () => store.save(), { once: true });
}
function showStatus() {
  const s = store.status;
  $('save').dataset.state = s;
  const text = s === 'error' ? `Not saved. ${store.problem}` : STATES[s];
  if ($('save-text').textContent !== text) { $('save-text').textContent = text; $('save-text').title = text; }
  const act = { error: ['Retry', store.save], signedout: ['Log in', logIn], gone: ['Save as new', () => store.saveAsNew()] }[s];
  $('save-act').hidden = !act;
  if (act) { [$('save-act').textContent] = act; $('save-act').onclick = act[1]; }
  $('undo').disabled = !store.canUndo;
  $('redo').disabled = !store.canRedo;
}

/** Undo or redo, keeping the same cards open. */
function travel(way) {
  const restore = panels.rememberOpen();
  store[way](restore);
}
function markTabs() {
  document.querySelectorAll('.tabs [role=tab]').forEach((t) => {
    const on = t.dataset.tab === panels.currentTab();
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on) $('panel-body').setAttribute('aria-labelledby', t.id);
  });
}

const small = matchMedia('(max-width:640px)');
const HINT = 'devfolio:preview-hint';            // set once someone has clicked a part, so the hint is not shown again
const hintSeen = () => { try { return localStorage.getItem(HINT) === '1'; } catch { return false; } };

/** The pane that shows the site: what it says, its width, and full size. */
function setUpPreview() {
  const note = $('show-note'), retry = $('show-retry'), stage = $('stage'), wide = $('wide');
  let waiting, hint = !hintSeen();
  const say = (text, failed = false) => {
    if (note.textContent !== text) note.textContent = text;
    retry.hidden = !failed;
    stage.classList.toggle('failed', failed);
  };
  const idle = () => say(hint ? `${matchMedia('(hover:hover)').matches ? 'Click' : 'Tap'} any part to edit it` : '');
  const setWide = (on) => {
    if ($('editor').classList.contains('wide') === on) return;
    $('editor').classList.toggle('wide', on);
    const name = on ? 'Back to editing' : 'Full size';
    wide.querySelector('span').textContent = name;
    wide.setAttribute('aria-label', name);
    wide.title = on ? 'Back to editing (Esc)' : 'Full size, played from the start';
    if (on) { wide.focus(); preview.update({ quiet: false, wait: 0, top: true }); }   // seen as a visitor would
  };
  preview = new Preview(stage, {
    read: () => ({ template: store.site.template, content: store.content }),
    nameOf: (id) => {
      if (id === 'you') return 'your intro';
      const own = id.startsWith('custom:') && store.content.custom_sections.find((s) => `custom:${s.id}` === id)?.title;
      return own || store.content.style.section_titles?.[id] || LABELS[id] || { contact: 'Contact' }[id] || 'this part';
    },
    onSection: (id) => {                         // a click in the preview opens the matching fields
      if (hint) { hint = false; try { localStorage.setItem(HINT, '1'); } catch { /* shown again next time */ } if (!stage.classList.contains('failed')) idle(); }
      setWide(false);
      if (narrow.matches) setSide('edit');
      panels.openGroup(id);
      markTabs();
    },
    onEscape: () => setWide(false),
    onState: (state, detail) => {
      if (state === 'link') { snack(`This opens ${detail} on your real site.`); return; }
      clearTimeout(waiting);
      if (state === 'loading') { waiting = setTimeout(() => { stage.classList.add('slow'); if (!stage.classList.contains('ready')) say('Building your preview'); }, 900); return; }
      stage.classList.remove('slow');
      if (state === 'ok') { stage.classList.add('ready'); idle(); return; }
      const why = detail.status ? detail.message.replace(/([^.!?])$/, '$1.') : 'No connection.';
      say(`${stage.classList.contains('ready') ? 'This is not your latest change.' : 'The preview did not load.'} ${why}`, true);
    },
  });

  const again = () => preview.update({ wait: 0 });
  retry.onclick = again;
  addEventListener('online', () => { if (stage.classList.contains('failed')) again(); });

  const widths = [...document.querySelectorAll('[data-width]')];
  const setWidth = (name) => { widths.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.width === name))); preview.setDevice(name); };
  widths.forEach((b) => b.addEventListener('click', () => setWidth(b.dataset.width)));
  const fitScreen = () => setWidth(small.matches ? 'phone' : 'desktop');   // on a phone the choice is made already
  small.addEventListener('change', fitScreen);
  fitScreen();

  wide.onclick = () => setWide(!$('editor').classList.contains('wide'));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setWide(false); });
  narrow.addEventListener('change', () => { setWide(false); setSide($('editor').dataset.side); });

  // a change of movement is played, everything else updates in place
  let motion;
  store.on((type) => {
    if (type === 'status') return;
    const now = store.content.style.motion;
    if (type === 'content') preview.update(now !== motion ? { quiet: false, wait: 0, top: true } : {});
    if (type === 'design') preview.update({ quiet: false, wait: 0, top: true });
    if (type === 'reset') preview.update({ wait: 0 });
    motion = now;
  });
}

function setUpEditor() {
  setUpPreview();
  panels.setup($('panel-body'), templates, {
    resume: resumeDialog,
    undo: () => travel('undo'),
    tabChanged: markTabs,
    groupOpened: (id) => preview.goTo(id),
    designPicked: () => { if (narrow.matches) setSide('preview'); },
  });

  const all = [...document.querySelectorAll('.tabs [role=tab]')];
  all.forEach((t) => t.addEventListener('click', () => { panels.show(t.dataset.tab); markTabs(); }));
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const i = all.indexOf(document.activeElement);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1 + all.length, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined || i < 0) return;
    e.preventDefault();
    const t = all[to % all.length];
    t.click(); t.focus();
  });

  store.on((type) => {
    // an "Undo" on screen belongs to the edit before this one: take it away
    if (type !== 'status') document.querySelector('.snack button')?.parentElement.remove();
    if (type === 'content') panels.touchUp();
    if (type === 'reset') { $('title').value = store.site.title; panels.show(); markTabs(); }
    if (type === 'created') history.replaceState(null, '', `/builder?id=${store.site.id}`);
    if (type === 'title' || type === 'reset') document.title = `${store.site.title || 'Untitled site'} · DevFolio`;
    if (type === 'status') showStatus();
  });

  $('title').addEventListener('input', () => store.rename($('title').value));
  $('title').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('undo').onclick = () => travel('undo');
  $('redo').onclick = () => travel('redo');
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (key === 's') { e.preventDefault(); store.save(); }
    if (e.target === $('title')) return;         // the title keeps the browser's own undo
    if (key === 'z') { e.preventDefault(); travel(e.shiftKey ? 'redo' : 'undo'); }
    if (key === 'y') { e.preventDefault(); travel('redo'); }
  });

  document.querySelectorAll('.flip button').forEach((b) => b.addEventListener('click', () => setSide(b.dataset.side)));

  $('download').onclick = download;
  $('back').addEventListener('click', async (e) => {             // save on the way out instead of warning
    if (!store.dirty || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    await store.save();
    location.href = '/dashboard';
  });
}

async function download() {
  const button = $('download'), label = button.querySelector('span');
  button.disabled = true;
  label.textContent = 'Preparing';
  try {
    if (!await store.save()) throw new Error('Your site has to be saved first, and that did not work. Try again in a moment.');
    const res = await fetch(`/api/sites/${store.site.id}/export`, { credentials: 'same-origin' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'The zip could not be made. Please try again.');
    const name = /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition') || '')?.[1] || 'portfolio.zip';
    const url = URL.createObjectURL(await res.blob());
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    snack(`${name} downloaded. Unzip it and open index.html.`);
  } catch (err) {
    snack(err instanceof TypeError ? 'No connection. Try again in a moment.' : err.message);
  }
  button.disabled = false;
  label.textContent = 'Download zip';
}

/* ---------- start ---------- */
function startNew() {
  const draft = store.readDraft(null);
  $('draft').hidden = !draft;
  if (draft) {
    $('draft-when').textContent = `Last changed ${ago(draft.at)}.`;
    $('draft-open').onclick = () => openEditor(draft, { dirty: true });
    $('draft-drop').onclick = () => { store.dropDraft(null); $('draft').hidden = true; $('t-start').focus(); };
  }
  view('start');
}

async function openSaved(id) {
  const site = await api(`/api/sites/${id}`);
  const draft = store.readDraft(id);
  openEditor(site);
  if (!draft) return;
  const newer = draft.updated_at !== site.updated_at ? ' The site has been saved since then, and bringing them back replaces that.' : '';
  $('rc-text').textContent = `Changes from ${ago(draft.at)} did not reach your account.${newer}`;
  $('rc-keep').onclick = () => { $('recover').close(); store.load({ ...site, title: draft.title, template: draft.template, content: draft.content }, { dirty: true }); };
  $('rc-drop').onclick = () => { store.dropDraft(id); $('recover').close(); };
  $('recover').showModal();
}

async function start() {
  $('loading').hidden = false;
  const id = params.get('id');
  try {
    user = await requireUser();
    store.setUser(user.id);
    templates = await api('/api/templates');
    panels.setup($('panel-body'), templates, {});
    if (!templates.some((t) => t.slug === wantedDesign)) wantedDesign = '';
    if (id) await openSaved(Number(id) || 0); else startNew();
  } catch (err) {
    if (err.status === 404 && id) problem('We could not find that site.', 'It may have been deleted, or it belongs to another account.');
    else problem('That did not load.', err.status ? err.message : 'We could not reach the server. Check your connection.', start);
  }
  $('loading').hidden = true;
}

$('resume').addEventListener('change', (e) => { const [file] = e.target.files; if (file) newFromResume(file); e.target.value = ''; });
dropTarget($('v-start'), newFromResume);
// a file dropped beside a target must not make the browser leave the page
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
$('blank').onclick = () => { fromBlank = true; fresh = normalize({ name: user.full_name, email: user.email }); pickDesign(); };
$('reading-stop').onclick = () => { reading += 1; view('start'); };
$('to-design').onclick = pickDesign;
$('again').onclick = () => view('start');
$('design-back').onclick = () => view(fromBlank ? 'start' : 'review');
addEventListener('beforeunload', (e) => {
  const unsaved = document.body.dataset.view === 'editor' ? store.dirty : ['review', 'design'].includes(document.body.dataset.view) && !fromBlank;
  if (unsaved) { e.preventDefault(); e.returnValue = ''; }
});
start();
