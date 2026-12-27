// The editor from app/static/editor.js, with the server calls replaced by the modules in this folder.
import * as store from './store.js';
import { buildZip, previewPage, templateInfo } from './site.js';
import { parseResume } from './resume.js';

const form = document.getElementById('panel');
const frame = document.getElementById('preview');
const statusEl = document.getElementById('status');
const photosEl = document.getElementById('photos');
const urlEl = document.getElementById('pUrl');
const pid = Number(new URLSearchParams(location.search).get('id'));
const el = form.elements;
const portfolio = store.get(pid);

/* ---------- tabs ---------- */
const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
function showTab(tab) {
  tabs.forEach(t => {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
}
tabs.forEach(t => t.addEventListener('click', () => showTab(t)));
document.querySelector('.tabs').addEventListener('keydown', (e) => {
  const i = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    showTab(next); next.focus();
  }
});

/* ---------- one-line-per-item boxes <-> data ---------- */
const lines = (text) => text.split('\n').map(l => l.trim()).filter(Boolean);
const cells = (line) => line.split('|').map(x => x.trim());

function parseProjects(text) {
  return lines(text).map(l => {
    const [title, description, link, image] = cells(l);
    return { title, description: description || '', link: link || '', image: image || '' };
  });
}
function parseEducation(text) {
  return lines(text).map(l => {
    const [institution, degree, years] = cells(l);
    return { institution, degree: degree || '', years: years || '' };
  });
}
const projectLine = (p) => [p.title, p.description, p.link].concat(p.image ? [p.image] : []).join(' | ');

function readForm() {
  const f = new FormData(form);
  return {
    template: f.get('template'),
    content: {
      name: f.get('name'), headline: f.get('headline'), intro: f.get('intro'),
      email: f.get('email'), accent: f.get('accent'),
      skills: f.get('skills').split(',').map(s => s.trim()).filter(Boolean),
      projects: parseProjects(f.get('projects')),
      education: parseEducation(f.get('education')),
      show_projects: f.get('show_projects') === 'on',
      show_education: f.get('show_education') === 'on',
      show_skills: f.get('show_skills') === 'on',
    },
  };
}

/* ---------- save status + autosave ---------- */
function setStatus(kind, text) { statusEl.className = 'saved ' + kind; statusEl.textContent = text; }
let saveTimer, dirty = false;

async function saveNow() {
  clearTimeout(saveTimer);
  if (!dirty) return true;
  try {
    const { template, content } = readForm();
    store.save(pid, template, content);
    dirty = false;
    setStatus('', 'Saved');
    return true;
  } catch (e) {
    setStatus('fail', store.get(pid) ? 'Not saved. Browser storage is full or blocked' : 'This portfolio was deleted');
    return false;
  }
}
function markDirty() {
  dirty = true; setStatus('dirty', 'Unsaved changes');
  clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600);
}
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); } });

document.getElementById('export').addEventListener('click', async () => {
  saveNow();
  try {
    const { template, content } = readForm();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await buildZip(template, content));
    a.download = `portfolio-${pid}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { console.error(e); setStatus('fail', 'Could not build the zip'); }
});

/* ---------- live preview ---------- */
function updateUrl() {
  const first = (el.name.value.trim().split(/\s+/)[0] || 'you').toLowerCase().replace(/[^a-z0-9]/g, '') || 'you';
  urlEl.textContent = first + '.devfolio.site';
}
let previewRun = 0;
async function refresh() {
  updateUrl();
  const run = ++previewRun;
  try {
    const { template, content } = readForm();
    const page = await previewPage(template, content);
    if (run === previewRun) frame.srcdoc = page;   // skip it if a newer change is already on its way
  } catch (e) { console.error(e); setStatus('fail', 'Preview error'); }
}
let previewTimer;
function changed() { renderPhotos(); syncAccent(); clearTimeout(previewTimer); previewTimer = setTimeout(refresh, 250); markDirty(); }
form.addEventListener('input', changed);
form.addEventListener('change', (e) => { if (e.target.type === 'checkbox') changed(); });

/* ---------- accent swatches ---------- */
const swatches = [...document.querySelectorAll('.sw[data-c]')];
const custom = document.querySelector('.sw.custom');
function syncAccent() {
  const cur = el.accent.value.toLowerCase();
  let match = false;
  swatches.forEach(s => { const on = s.dataset.c === cur; s.setAttribute('aria-pressed', on); match = match || on; });
  custom.classList.toggle('on', !match);
}
swatches.forEach(s => s.addEventListener('click', () => { el.accent.value = s.dataset.c; changed(); }));

/* ---------- template picker ---------- */
async function showTemplates() {
  const grid = document.getElementById('tplgrid');
  for (const t of await templateInfo()) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tpl'; btn.dataset.slug = t.slug; btn.title = t.description;
    btn.setAttribute('aria-pressed', t.slug === el.template.value);
    const thumb = document.createElement('span'); thumb.className = `thumb th-${t.slug}`;
    btn.append(thumb, t.name);
    btn.addEventListener('click', () => {
      grid.querySelectorAll('.tpl').forEach(b => b.setAttribute('aria-pressed', b === btn));
      el.template.value = t.slug;
      changed();
    });
    grid.append(btn);
  }
}

/* ---------- project photos: one row per project line ---------- */
function setProjectImage(index, filename) {
  const all = parseProjects(el.projects.value);
  all[index].image = filename;
  el.projects.value = all.map(projectLine).join('\n') + '\n';
  changed();
}
function renderPhotos() {
  const projects = parseProjects(el.projects.value);
  const sig = JSON.stringify(projects.map(p => [p.title, p.image]));
  if (sig === renderPhotos.last) return;       // do not rebuild (and lose focus) when nothing relevant changed
  renderPhotos.last = sig;
  photosEl.textContent = '';
  projects.forEach((p, i) => {
    const row = document.createElement('div'); row.className = 'photo-row';
    const name = document.createElement('span'); name.textContent = p.title || '(untitled)';
    row.appendChild(name);
    if (p.image) {
      const img = document.createElement('img'); img.alt = ''; store.photoUrl(p.image).then(u => { img.src = u; });
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'mini'; rm.textContent = 'Remove';
      rm.addEventListener('click', () => setProjectImage(i, ''));
      row.append(img, rm);
    } else {
      const pick = document.createElement('input'); pick.type = 'file'; pick.id = 'photo-' + i; pick.hidden = true;
      pick.accept = 'image/png,image/jpeg,image/gif,image/webp';
      const add = document.createElement('label'); add.className = 'mini'; add.htmlFor = pick.id; add.textContent = 'Add photo';
      pick.addEventListener('change', async () => {
        if (!pick.files[0]) return;
        setStatus('saving', 'Adding photo...');
        try { setProjectImage(i, await store.addPhoto(pick.files[0])); } catch (e) { setStatus('fail', e.message || 'Could not add that photo'); }
      });
      row.append(pick, add);
    }
    photosEl.appendChild(row);
  });
}

/* ---------- resume upload ---------- */
document.getElementById('resume').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  setStatus('saving', 'Reading your resume...');
  let data;
  try { data = await parseResume(file); } catch (err) { setStatus('fail', err.message); return; } finally { e.target.value = ''; }
  if (data.name) el.name.value = data.name;
  if (data.email) el.email.value = data.email;
  if (data.skills?.length) el.skills.value = data.skills.join(', ');
  if (data.education?.length) el.education.value = data.education.map(x => `${x.institution} | ${x.degree} | ${x.years}`).join('\n');
  if (data.projects?.length) el.projects.value = data.projects.map(x => `${x.title} | ${x.description} |`).join('\n');
  changed();
});

/* ---------- start ---------- */
function fillForm({ template, content }) {
  const c = store.normalise(content);
  el.template.value = template;
  for (const k of ['name', 'headline', 'intro', 'email', 'accent']) el[k].value = c[k];
  for (const k of ['show_projects', 'show_education', 'show_skills']) el[k].checked = c[k];
  el.skills.value = c.skills.join(', ');
  el.projects.value = c.projects.map(projectLine).join('\n');
  el.education.value = c.education.map(x => [x.institution, x.degree, x.years].join(' | ')).join('\n');
}
if (portfolio) {
  fillForm(portfolio);
  showTemplates();
  renderPhotos();
  syncAccent();
  refresh();
} else location.replace('dashboard.html');
