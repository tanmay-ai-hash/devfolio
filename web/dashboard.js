import * as store from './store.js';
import { TEMPLATES } from './store.js';

const cards = document.getElementById('cards');
const note = document.getElementById('note');
const card = document.getElementById('card').content;
const newCard = cards.querySelector('.new');
const label = (slug) => slug[0].toUpperCase() + slug.slice(1);
const edited = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/* Run a change, redraw, and say so if the browser refuses to save */
function act(fn) {
  try { fn(); draw(); } catch {
    note.textContent = "Your browser didn't let DevFolio save that. Check that site data isn't blocked or full.";
  }
}

function draw() {
  cards.querySelectorAll('.card:not(.new)').forEach(c => c.remove());
  for (const p of store.all()) {
    const el = card.cloneNode(true);
    const $ = (s) => el.querySelector(s);
    $('.open').href = `editor.html?id=${p.id}`;
    $('.open b').textContent = p.title;
    $('.tpl').textContent = `Template: ${label(TEMPLATES.includes(p.template) ? p.template : TEMPLATES[0])}`;
    $('.when').textContent = `Edited ${edited.format(p.updated)}`;
    $('.rn input').value = p.title;
    $('.rn').addEventListener('submit', (e) => { e.preventDefault(); const title = e.target.elements.title.value; act(() => store.rename(p.id, title)); });
    $('.dup').addEventListener('click', () => act(() => store.duplicate(p.id)));
    $('.danger').addEventListener('click', () => { if (confirm(`Delete "${p.title}"? This cannot be undone.`)) act(() => store.remove(p.id)); });
    cards.insertBefore(el, newCard);
  }
}

newCard.addEventListener('submit', (e) => {
  e.preventDefault();
  act(() => { location.href = `editor.html?id=${store.create().id}`; });
});
// Coming back with the browser's Back button should show the latest edits
addEventListener('pageshow', draw);
