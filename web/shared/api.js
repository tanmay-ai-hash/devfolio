// Small helpers shared by the portal and builder pages.
import '/shared/motion.js';

/** Calls the API. Objects are sent as JSON, FormData as it is. Throws Error(message) with .status. */
export async function api(path, { method = 'GET', body } = {}) {
  const form = body instanceof FormData;
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: body && !form ? JSON.stringify(body) : body,
  });
  const type = res.headers.get('content-type') || '';
  const data = res.status === 204 ? null : type.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    const detail = data && typeof data.detail === 'string' ? data.detail
      : res.status === 413 ? 'That is too big to send (4 MB maximum).'  // from the host, before our server saw it
      : 'Something went wrong. Please try again.';
    throw Object.assign(new Error(detail), { status: res.status });
  }
  return data;
}

export const toLogin = () => location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search));

/** The signed-in user; sends visitors to the login page. */
export async function requireUser() {
  try {
    return (await api('/api/auth/me')).user;
  } catch (err) {
    if (err.status === 401) { toLogin(); return new Promise(() => {}); }
    throw err;
  }
}

export function toast(message, ms = 3200) {
  document.querySelector('.toast')?.remove();
  const el = Object.assign(document.createElement('div'), { className: 'toast', textContent: message });
  el.setAttribute('role', 'status');
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}
