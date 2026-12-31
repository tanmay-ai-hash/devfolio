// The site being edited: content, undo history, autosave and the local safety copy.
import { api } from '/shared/api.js';
import { clone, normalize } from './model.js';

const KEEP = 100;           // undo steps
const site = { id: null, title: '', template: '', content: normalize({}), updated_at: null };
const listeners = new Set();
let userId = 0;
let rev = 0, savedRev = 0;  // dirty when they differ
let status = 'idle', problem = '';
let past = [], future = [], lastKey = null, lastAt = 0;
let saveTimer, draftTimer, inflight = null, failures = 0;

const emit = (type) => listeners.forEach((fn) => fn(type));
const setStatus = (next, message = '') => { status = next; problem = message; emit('status'); };
const snapshot = () => JSON.stringify({ template: site.template, content: site.content });
const draftKey = (id = site.id) => `devfolio:draft:${userId}:${id || 'new'}`;

export const store = {
  get site() { return site; },
  get content() { return site.content; },
  get status() { return status; },
  get problem() { return problem; },
  get dirty() { return rev !== savedRev; },
  get canUndo() { return past.length > 0; },
  get canRedo() { return future.length > 0; },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  setUser(id) { userId = id; },

  /** Starts from a saved site, or from fresh content that is not saved yet. */
  load(next, { dirty = false } = {}) {
    Object.assign(site, { id: null, title: '', template: '', updated_at: null }, next, { content: normalize(next.content) });
    past = []; future = []; lastKey = null;
    rev += 1;
    savedRev = dirty ? rev - 1 : rev;
    status = dirty ? 'waiting' : 'saved';
    emit('reset'); emit('status');
    if (dirty) touch();
  },

  /** The one way to edit. Quick edits that share a `key` (typing in one field) become one undo step. */
  change(fn, { key = null, type = 'content' } = {}) {
    const now = Date.now();
    if (!key || key !== lastKey || now - lastAt > 1200) {
      past.push(snapshot());
      if (past.length > KEEP) past.shift();
    }
    lastKey = key; lastAt = now;
    future = [];
    fn(site.content, site);
    touch();
    emit(type);
  },
  rename(title) { site.title = title; touch(); emit('title'); },
  /** `before` runs once the old content is in place and before anyone redraws. */
  undo(before) { step(past, future, before); },
  redo(before) { step(future, past, before); },

  /** Saves now. Resolves to true once everything typed so far is on the server. */
  save,
  saveAsNew() { site.id = null; touch(0); return save(); },

  readDraft(id) {
    try { return JSON.parse(localStorage.getItem(draftKey(id))); } catch { return null; }
  },
  dropDraft(id) { try { localStorage.removeItem(draftKey(id)); } catch { /* storage is off */ } },
};

function step(from, to, before) {
  if (!from.length) return;
  to.push(snapshot());
  const { template, content } = JSON.parse(from.pop());
  site.template = template; site.content = content;
  lastKey = null;
  before?.();
  touch();
  emit('reset');
}

function touch(wait = 1000) {
  rev += 1;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 300);
  if (!['signedout', 'gone'].includes(status)) {
    setStatus('waiting');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, wait);
  }
}

function writeDraft() {
  if (rev === savedRev || !userId) return;
  const { title, template, content, updated_at } = site;
  try { localStorage.setItem(draftKey(), JSON.stringify({ title, template, content, updated_at, at: Date.now() })); } catch { /* full or off */ }
}
addEventListener('pagehide', writeDraft);
addEventListener('online', () => { if (status === 'error') save(); });

async function save() {
  clearTimeout(saveTimer);
  while (inflight) await inflight;            // one save at a time, in order
  if (rev === savedRev) return true;
  inflight = send();
  const ok = await inflight;
  inflight = null;
  if (ok && rev !== savedRev) return save();  // typed while it was saving
  return ok;
}

async function send() {
  const sending = rev;
  const oldKey = draftKey();
  const body = clone({ title: site.title.trim() || 'Untitled site', template: site.template, content: site.content });
  setStatus('saving');
  try {
    const saved = site.id ? await api(`/api/sites/${site.id}`, { method: 'PUT', body }) : await api('/api/sites', { method: 'POST', body });
    if (!site.id) { site.id = saved.id; emit('created'); }
    site.updated_at = saved.updated_at;
    savedRev = sending;
    failures = 0;
    clearTimeout(draftTimer);
    try { localStorage.removeItem(oldKey); } catch { /* storage is off */ }
    if (rev !== savedRev) writeDraft();
    setStatus(rev === savedRev ? 'saved' : 'waiting');
    return true;
  } catch (err) {
    writeDraft();
    if (err.status === 401) setStatus('signedout');
    else if (err.status === 404 && site.id) setStatus('gone');
    else {
      setStatus('error', err.status ? err.message : 'No connection.');
      // the server being away fixes itself; a refusal waits for the next edit or a click
      if (!err.status || err.status >= 500) {
        failures += 1;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, Math.min(60000, 3000 * 2 ** (failures - 1)));
      }
    }
    return false;
  }
}
