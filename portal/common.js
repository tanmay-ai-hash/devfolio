// Shared by the signed-in pages.
import { api, toLogin } from '/shared/api.js';

/** api() that sends an expired session back to the login page. */
export async function call(path, options) {
  try {
    return await api(path, options);
  } catch (err) {
    if (err.status === 401) {
      // a wrong password may also answer 401, so ask whether we are still signed in
      const signedIn = await api('/api/auth/me').then(() => true, (e) => e.status !== 401);
      if (!signedIn) { toLogin(); return new Promise(() => {}); }
    }
    if (!err.status) throw new Error('Could not reach the server. Check your connection and try again.');
    throw err;
  }
}

// the server may send times without a zone; they are UTC
export const when = (iso) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z');
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function ago(date) {
  const seconds = (date - Date.now()) / 1000;
  for (const [unit, size] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}
export const titleOf = (site) => site.title?.trim() || 'Untitled site';

/* ---------- previews ---------- */
// A preview card shows a picture, so the page's own drawing loops stop once it has settled.
// window.__frame keeps the real one for anything that has to move later.
const FREEZE = '<script>{const r=window.__frame=requestAnimationFrame.bind(window),t=performance.now();window.requestAnimationFrame=(f)=>performance.now()-t<1500?r(f):0}<\/script>';
export const freeze = (html) => html.replace('<head>', () => `<head>${FREEZE}`);

/** Resolves when the page is at rest: not scrolled for a moment, and the browser has time to spare. */
let moved = -1000;
addEventListener('scroll', () => { moved = performance.now(); }, { passive: true, capture: true });
export const quiet = () => new Promise((done) => {
  const look = () => (performance.now() - moved < 250 ? setTimeout(look, 150) : window.requestIdleCallback ? requestIdleCallback(done, { timeout: 800 }) : setTimeout(done, 60));
  look();
});
export const sized = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) if (contentRect.width) target.style.setProperty('--s', contentRect.width / 1280);
});

/* ---------- dialogs and forms ---------- */
export function openDialog(dialog) {
  dialog.querySelector('form').reset();
  dialog.querySelector('.error').textContent = '';
  dialog.showModal();
}
for (const button of document.querySelectorAll('dialog [data-close]')) button.addEventListener('click', () => button.closest('dialog').close());

/** Runs a form's work once at a time and shows what went wrong inside it. */
export function onSubmit(form, work) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('[type=submit]'), error = form.querySelector('.error');
    if (button.disabled) return;
    error.textContent = '';
    const focused = document.activeElement;
    button.disabled = true;
    try { await work(form.elements); } catch (err) { error.textContent = err.message; }
    button.disabled = false;
    if (document.activeElement === document.body && focused?.isConnected) focused.focus();
  });
}

