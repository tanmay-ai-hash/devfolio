import { api } from '/shared/api.js';
import { startTree } from '/portal/tree.js';
import { showCode } from '/portal/code.js';

const $ = (id) => document.getElementById(id);
const signup = location.pathname.startsWith('/signup');
const form = $('form'), go = $('go');

/** Where to go afterwards: ?next, only if it is a path on this site. */
function destination() {
  const next = new URLSearchParams(location.search).get('next') || '';
  if (/^\/(?![/\\])[^\\\x00-\x1f]*$/.test(next) && !/^\/(login|signup)([/?#]|$)/.test(next)) return next;
  return '/home';
}

const keep = destination() === '/home' ? '' : '?next=' + encodeURIComponent(destination());
const lines = signup ? ['Make it', '<span class="accent">yours.</span>'] : ['Welcome', '<span class="accent">back.</span>'];
$('title').innerHTML = lines.map((text, i) => `<span class="ln"><span style="--d:${i * 0.09}s">${text} </span></span>`).join('');
$('lead').textContent = signup ? 'One account keeps every site you build, until you delete it.' : 'Log in to open your sites and keep editing.';
go.textContent = signup ? 'Create account' : 'Log in';
document.title = (signup ? 'Sign up' : 'Log in') + ' · DevFolio';
$('nav-login').href = '/login' + keep;
$('nav-signup').href = '/signup' + keep;
$(signup ? 'nav-signup' : 'nav-login').setAttribute('aria-current', 'page');
const link = Object.assign(document.createElement('a'), { href: (signup ? '/login' : '/signup') + keep, textContent: signup ? 'Log in' : 'Create an account' });
$('swap').append(signup ? 'Already have an account? ' : 'New here? ', link);
if (!signup) $('swap').append(' · ', Object.assign(document.createElement('a'), { href: '/forgot', textContent: 'Forgot password?' }));
$('f-name').hidden = !signup;
$('h-password').hidden = !signup;
form.password.autocomplete = signup ? 'new-password' : 'current-password';

$('peek').addEventListener('click', () => {
  const show = form.password.type === 'password';
  form.password.type = show ? 'text' : 'password';
  $('peek').textContent = show ? 'Hide' : 'Show';
  $('peek').setAttribute('aria-pressed', String(show));
  $('peek').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

const checks = {
  full_name: ['e-name', (v) => (!signup || v.trim() ? '' : 'Enter your name.')],
  email: ['e-email', (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? '' : 'Enter a valid email address.')],
  password: ['e-password', (v) => (!v ? 'Enter your password.' : signup && v.length < 8 ? 'Use at least 8 characters.' : '')],
};
function check(name) {
  const [slot, rule] = checks[name];
  const message = rule(form[name].value);
  $(slot).textContent = message;
  form[name].setAttribute('aria-invalid', String(Boolean(message)));
  return !message;
}
form.addEventListener('input', (e) => {
  $('e-form').textContent = '';
  if (e.target.getAttribute('aria-invalid') === 'true') check(e.target.name);
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  $('e-form').textContent = '';
  const bad = Object.keys(checks).filter((name) => !check(name));
  if (bad.length) { form[bad[0]].focus(); return; }
  const body = { email: form.email.value.trim(), password: form.password.value };
  if (signup) body.full_name = form.full_name.value.trim();
  go.disabled = true;
  go.textContent = signup ? 'Creating account' : 'Logging in';
  try {
    const made = await api(signup ? '/api/auth/signup' : '/api/auth/login', { method: 'POST', body });
    if (made.recovery_code) await showCode(made.recovery_code, body.email);
    location.replace(destination());
  } catch (err) {
    $('e-form').textContent = err.status ? err.message : 'Could not reach the server. Check your connection and try again.';
    go.disabled = false;
    (err.status === 401 ? form.password : go).focus();
    go.textContent = signup ? 'Create account' : 'Log in';
  }
});

// already signed in: skip the form
api('/api/auth/me').then(() => { if (!document.querySelector('dialog[open]') && !go.disabled) location.replace(destination()); }).catch(() => {});

startTree($('tree'));
