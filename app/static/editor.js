// Editor: tabs, live preview through the Python backend, autosave, photos, resume upload.
const form = document.getElementById('panel');
const frame = document.getElementById('preview');
const statusEl = document.getElementById('status');
const photosEl = document.getElementById('photos');
const urlEl = document.getElementById('pUrl');
const pid = form.dataset.pid;
const el = form.elements;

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
let saveTimer, saving = Promise.resolve(), dirty = false;

async function saveNow() {
  clearTimeout(saveTimer);
  await saving;                       // never run two saves at once
  if (!dirty) return true;
  dirty = false;
  setStatus('saving', 'Saving...');
  saving = fetch(`/api/portfolio/${pid}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(readForm()),
  }).then(res => {
    if (!res.ok) throw new Error(res.status);
    if (!dirty) setStatus('', 'Saved');
    return true;
  }).catch(() => { dirty = true; setStatus('fail', 'Not saved. Retrying...'); saveTimer = setTimeout(saveNow, 4000); return false; });
  return saving;
}
function markDirty() {
  dirty = true; setStatus('dirty', 'Unsaved changes');
  clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1200);
}
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); } });

// The zip is built from the saved copy, so save first
document.getElementById('export').addEventListener('click', async (e) => {
  e.preventDefault();
  const href = e.currentTarget.href;
  if (await saveNow()) location.href = href;
});

/* ---------- live preview ---------- */
function updateUrl() {
  const first = (el.name.value.trim().split(/\s+/)[0] || 'you').toLowerCase().replace(/[^a-z0-9]/g, '') || 'you';
  urlEl.textContent = first + '.devfolio.site';
}
async function refresh() {
  updateUrl();
  const res = await fetch('/api/preview', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(readForm()),
  });
  if (res.ok) frame.srcdoc = await res.text();
  else setStatus('fail', 'Preview error ' + res.status);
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
document.querySelectorAll('.tpl').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tpl').forEach(b => b.setAttribute('aria-pressed', b === btn));
  el.template.value = btn.dataset.slug;
  changed();
}));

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
      const img = document.createElement('img'); img.src = '/media/' + p.image; img.alt = '';
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'mini'; rm.textContent = 'Remove';
      rm.addEventListener('click', () => setProjectImage(i, ''));
      row.append(img, rm);
    } else {
      const pick = document.createElement('input'); pick.type = 'file'; pick.id = 'photo-' + i; pick.hidden = true;
      pick.accept = 'image/png,image/jpeg,image/gif,image/webp';
      const add = document.createElement('label'); add.className = 'mini'; add.htmlFor = pick.id; add.textContent = 'Add photo';
      pick.addEventListener('change', async () => {
        if (!pick.files[0]) return;
        setStatus('saving', 'Uploading photo...');
        const body = new FormData(); body.append('file', pick.files[0]);
        const res = await fetch('/api/upload-image', { method: 'POST', body });
        if (!res.ok) { setStatus('fail', (await res.json()).detail || 'Upload failed'); return; }
        setProjectImage(i, (await res.json()).filename);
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
  const body = new FormData(); body.append('file', file);
  const res = await fetch('/api/resume', { method: 'POST', body });
  if (!res.ok) { setStatus('fail', (await res.json()).detail || 'Could not read that PDF'); return; }
  const data = await res.json();
  if (data.name) el.name.value = data.name;
  if (data.email) el.email.value = data.email;
  if (data.skills?.length) el.skills.value = data.skills.join(', ');
  if (data.education?.length) el.education.value = data.education.map(x => `${x.institution} | ${x.degree} | ${x.years}`).join('\n');
  if (data.projects?.length) el.projects.value = data.projects.map(x => `${x.title} | ${x.description} |`).join('\n');
  changed();
});

renderPhotos();
syncAccent();
refresh();
