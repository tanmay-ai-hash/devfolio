import { requireUser } from '/shared/api.js';
import { call, when, ago, titleOf, openDialog, onSubmit } from '/portal/common.js';
import { showCode } from '/portal/code.js';

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const me = $('me'), nameForm = $('name-form'), pwForm = $('pw-form');
const nameInput = nameForm.elements.full_name, newInput = pwForm.elements.new;
let user, sites = null;

/* ---------- who you are ---------- */
const initials = (name) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return [words[0], words.length > 1 ? words.at(-1) : ''].map((w) => Array.from(w || '')[0] || '').join('').toUpperCase();
};

/** The big name: its letters rise one by one when it arrives or is saved, and change quietly while typing. */
function drawName(name, animate) {
  const el = $('me-name');
  $('initials').textContent = initials(name);
  el.classList.toggle('long', name.length > 22);
  if (!animate || still) { el.textContent = name; return; }
  let i = 0;
  el.replaceChildren(...name.split(/(\s+)/).filter(Boolean).map((part) => {
    if (!part.trim()) return ' ';
    const word = document.createElement('span');
    word.className = 'word';
    for (const letter of part) {
      const span = Object.assign(document.createElement('span'), { textContent: letter });
      span.style.setProperty('--i', Math.min(i++, 30));
      word.append(span);
    }
    return word;
  }));
}

function showUser(animate) {
  $('who').textContent = `Signed in as ${user.email}`;
  nameInput.value = user.full_name;
  pwForm.elements.username.value = user.email;
  drawName(user.full_name, animate);
  $('unsaved').hidden = true;
  me.classList.remove('loading');
}

function showSites() {
  const n = sites.length;
  $('facts').hidden = false;
  $('count').textContent = n;
  $('count-label').textContent = n === 1 ? 'Saved site' : 'Saved sites';
  if (n) {
    $('last').hidden = false;
    $('last-when').textContent = ago(when(sites[0].updated_at));   // the server lists the last edited first
  }
  $('delete-what').textContent = n
    ? `This removes your account and ${n === 1 ? 'the site' : `all ${n} sites`} in it. It cannot be undone.`
    : 'This removes your account. You have no saved sites. It cannot be undone.';
  const shown = sites.slice(0, 5).map(titleOf);
  if (n > 5) shown.push(`and ${n - 5} more`);
  $('doomed').replaceChildren(...shown.map((textContent) => Object.assign(document.createElement('li'), { textContent })));
  $('doomed').hidden = $('keep').hidden = !n;
}

/* ---------- feedback ---------- */
const timers = new WeakMap();
function succeed(form) {
  form.classList.add('done');
  const said = form.querySelector('[data-say]');
  said.textContent = said.dataset.say;
  clearTimeout(timers.get(form));
  timers.set(form, setTimeout(() => quiet(form), 4000));
}
function quiet(form) {
  form.classList.remove('done');
  form.querySelector('[data-say]').textContent = '';
}
const unmark = (form) => { for (const input of form.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid'); };

/** Like onSubmit, with a busy label, and a nudge toward the field that is wrong. */
function save(form, busy, work, culprit) {
  const button = form.querySelector('[type=submit]'), label = button.textContent.trim();
  onSubmit(form, async (fields) => {
    unmark(form);
    quiet(form);
    button.textContent = busy;
    try {
      await work(fields);
      succeed(form);
    } catch (err) {
      const input = culprit(fields, err.message);
      input?.setAttribute('aria-invalid', 'true');
      if (!still) form.animate({ translate: ['0', '-9px', '7px', '-4px', '2px', '0'] }, { duration: 420, easing: 'ease-out' });
      throw err;
    } finally {
      button.textContent = label;
    }
  });
  form.addEventListener('input', () => { unmark(form); quiet(form); form.querySelector('.error').textContent = ''; });
}

save(nameForm, 'Saving…', async (fields) => {
  const full_name = fields.full_name.value.trim();
  if (!full_name) throw new Error('Enter your name.');
  ({ user } = await call('/api/auth/me', { method: 'PATCH', body: { full_name } }));
  showUser(true);
  me.classList.remove('saved');
  void me.offsetWidth;   // restarts the ring's ripple
  me.classList.add('saved');
}, (fields) => fields.full_name);

save(pwForm, 'Changing…', async (fields) => {
  const current_ = fields.current.value, next = fields.new.value;
  if (!current_) throw new Error('Enter your current password.');
  if (next.length < 8) throw new Error('Use at least 8 characters for the new password.');
  await call('/api/auth/password', { method: 'POST', body: { current: current_, new: next } });
  pwForm.reset();
  showUser();
  meter();
  for (const button of pwForm.querySelectorAll('[data-show]')) reveal(button, false);
}, (fields, message) => (!fields.current.value || /not right/.test(message) ? fields.current : fields.new));

nameInput.addEventListener('input', () => {
  if (!user) return;
  const typed = nameInput.value.trim();
  drawName(typed || user.full_name);
  $('unsaved').hidden = !typed || typed === user.full_name;
});

function meter() {
  const n = newInput.value.length, long = new TextEncoder().encode(newInput.value).length > 72;
  $('meter').style.transform = `scaleX(${Math.min(n / 8, 1)})`;
  $('meter').parentElement.classList.toggle('full', n >= 8 && !long);
  $('pw-hint').textContent = long ? 'Too long. Use 72 characters or fewer.'
    : !n ? 'At least 8 characters.'
    : n < 8 ? `${8 - n} more ${8 - n === 1 ? 'character' : 'characters'} to go.`
    : 'Long enough.';
}
newInput.addEventListener('input', meter);

function reveal(button, show) {
  $(button.dataset.show).type = show ? 'text' : 'password';
  button.textContent = show ? 'Hide' : 'Show';
  button.setAttribute('aria-pressed', show);
}
for (const button of pwForm.querySelectorAll('[data-show]')) {
  button.addEventListener('click', () => reveal(button, $(button.dataset.show).type === 'password'));
}

/* ---------- recovery code ---------- */
onSubmit($('code-form'), async (fields) => {
  if (!fields.password.value) throw new Error('Enter your password.');
  const { recovery_code } = await call('/api/auth/recovery-code', { method: 'POST', body: { password: fields.password.value } });
  $('code-form').reset();
  await showCode(recovery_code, user.email);
});

/* ---------- deleting ---------- */
$('close-account').addEventListener('click', () => openDialog($('close-dialog')));
onSubmit($('close-dialog').querySelector('form'), async (fields) => {
  if (!fields.password.value) throw new Error('Enter your password.');
  await call('/api/auth/account', { method: 'DELETE', body: { password: fields.password.value } });
  location.replace('/');
});

/* ---------- motion ---------- */
if (!still) {
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.remove('wait');
      seen.unobserve(target);
    }
  }, { rootMargin: '0px 0px -40px' });
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.classList.add('wait');
    el.style.transitionDelay = `${i < 2 ? 0.16 + i * 0.08 : 0}s`;
    seen.observe(el);
  });
  // keyboard users may reach a section before it has scrolled far enough
  addEventListener('focusin', (e) => e.target.closest('.reveal')?.classList.remove('wait'));
  new IntersectionObserver(([entry]) => me.classList.toggle('away', !entry.isIntersecting)).observe(me);
}

// coming back with the Back button after signing out
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

try {
  user = await requireUser();
  showUser(true);
  sites = await call('/api/sites').catch(() => null);
  if (sites) showSites();
} catch (err) {
  me.classList.remove('loading');
  me.classList.add('broken');
  $('who').textContent = err.status ? err.message : 'Could not reach the server. Check your connection and reload.';
}
