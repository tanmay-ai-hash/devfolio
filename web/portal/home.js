import { requireUser } from '/shared/api.js';
import { call, when, ago, titleOf, sized, freeze, quiet } from '/portal/common.js';
import { BLANK, clone, withSample } from '/builder/model.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props) => Object.assign(document.createElement(tag), props);

/* previews are still pictures, drawn one at a time as they come near */
const jobs = new Map();
let chain = Promise.resolve();
const near = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    near.unobserve(target);
    chain = chain.then(quiet).then(jobs.get(target));
  }
}, { rootMargin: '250px' });

function preview(shot, content) {
  jobs.set(shot, async () => {
    try {
      const { template, data } = await content();
      data.style = { ...data.style, motion: 'off' };
      const html = freeze(await call('/api/preview', { method: 'POST', body: { template, content: data } }));
      const frame = shot.querySelector('iframe');
      frame.addEventListener('load', () => frame.classList.add('on'), { once: true });
      frame.srcdoc = html;
    } catch { /* the empty frame stays */ }
  });
  sized.observe(shot);
  near.observe(shot);
}
const saved = (id) => async () => {
  const site = await call(`/api/sites/${id}`);
  return { template: site.template, data: site.content };
};

function tile(href, name, note, content) {
  const li = make('li'), a = make('a', { className: 'tile', href }), shot = make('span', { className: 'shot' });
  const frame = make('iframe', { tabIndex: -1, scrolling: 'no', title: '' });
  frame.setAttribute('sandbox', 'allow-scripts');
  shot.append(frame);
  a.append(shot, make('b', { textContent: name }), make('small', { textContent: note }));
  li.append(a);
  preview(shot, content);
  return li;
}

// coming back with the Back button: sites may have changed, or you may have signed out
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

try {
  const user = await requireUser();
  const first = user.full_name.trim().split(/\s+/)[0];
  if (first) $('greeting').replaceChildren('Hi, ', make('span', { className: 'accent', textContent: first + '.' }));
  const [sites, templates] = await Promise.all([call('/api/sites'), call('/api/templates').catch(() => [])]);
  const designs = Object.fromEntries(templates.map((t) => [t.slug, t.name]));
  const describe = (site) => `${designs[site.template] || site.template} · Edited ${ago(when(site.updated_at))}`;
  const [latest, ...rest] = sites;   // the server lists the last edited first

  $('summary').textContent = !sites.length ? 'Turn your resume into a website.'
    : `${sites.length} saved ${sites.length === 1 ? 'site' : 'sites'}.`;
  $('start').hidden = sites.length > 0;

  if (latest) {
    $('latest').hidden = false;
    $('latest-title').textContent = titleOf(latest);
    $('latest-meta').textContent = describe(latest);
    $('latest-shot').href = $('latest-go').href = `/builder?id=${latest.id}`;
    preview($('latest-shot'), saved(latest.id));
  }
  $('work').hidden = !rest.length;
  for (const site of rest.slice(0, 3)) $('recent').append(tile(`/builder?id=${site.id}`, titleOf(site), describe(site), saved(site.id)));

  $('looks').hidden = !templates.length;
  for (const t of templates) {
    $('designs').append(tile(`/builder?template=${encodeURIComponent(t.slug)}`, t.name, t.description || '',
      async () => ({ template: t.slug, data: withSample({ ...clone(BLANK), name: user.full_name }) })));
  }
} catch (err) {
  $('summary').textContent = '';
  $('failed').textContent = err.status ? err.message : 'Could not reach the server. Check your connection and reload.';
}
