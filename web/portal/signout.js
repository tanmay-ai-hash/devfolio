import { api } from '/shared/api.js';

const $ = (id) => document.getElementById(id);

function done() {
  $('title').textContent = 'You’re signed out.';
  $('text').textContent = 'Your sites are saved and will be here when you come back.';
  $('ask').hidden = true;
  $('done').hidden = false;
  document.title = 'Signed out · DevFolio';
}

$('go').addEventListener('click', async () => {
  $('go').disabled = true;
  $('failed').textContent = '';
  try {
    await api('/api/auth/logout', { method: 'POST' });
    done();
    $('done').querySelector('a').focus();
  } catch (err) {
    $('failed').textContent = err.status ? err.message : 'Could not reach the server. You are still signed in.';
    $('go').disabled = false;
  }
});

// arriving here already signed out
api('/api/auth/me').catch((err) => { if (err.status === 401) done(); });
