// Stands in for the database. Portfolios live in localStorage, project photos in IndexedDB.
// Nothing leaves the visitor's browser.
const KEY = 'devfolio.portfolios';
export const TEMPLATES = ['velocity', 'grain', 'orbit', 'signal'];

const text = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
const list = (v) => (Array.isArray(v) ? v : []);

/* Same fields and defaults as PortfolioContent in app/schemas.py */
export function normalise(c = {}) {
  return {
    name: text(c.name, 'Your Name'),
    headline: text(c.headline, 'I build things people remember.'),
    intro: text(c.intro),
    email: text(c.email),
    skills: list(c.skills).map(s => text(s)),
    projects: list(c.projects).map(p => ({ title: text(p.title), description: text(p.description), link: text(p.link), image: text(p.image) })),
    education: list(c.education).map(e => ({ institution: text(e.institution), degree: text(e.degree), years: text(e.years) })),
    accent: text(c.accent, '#ff5a36'),
    show_projects: c.show_projects !== false,
    show_education: c.show_education !== false,
    show_skills: c.show_skills !== false,
  };
}

/* The same three samples as the demo account in app/main.py */
const COLLEGE = { institution: 'Example Institute of Technology', degree: 'B.Tech, Computer Science', years: '2023 - 2027' };
const SAMPLES = [
  ["Tanmay's main portfolio", {
    name: 'Tanmay Sahoo', headline: 'Designs that move people.', intro: 'Product designer and developer. CS student, class of 2027.',
    email: 'tanmay@example.com', skills: ['Python', 'Figma', 'React', 'Motion'],
    projects: [
      { title: 'Campus Navigator', description: 'A mobile app that guides freshers around campus.' },
      { title: 'Study Buddy', description: 'Matches students into study groups by subject.' },
      { title: 'Eco Tracker', description: "Tracks a hostel's weekly energy use." },
    ],
    education: [COLLEGE, { institution: 'Example Public School', degree: 'Class XII, Science', years: '2021 - 2023' }],
  }],
  ['Hackathon showcase', {
    name: 'Tanmay Sahoo', headline: 'Built in 24 hours.', intro: 'Three hackathons, three shipped prototypes, zero sleep.',
    email: 'tanmay@example.com', skills: ['Python', 'FastAPI', 'Flutter', 'Pitching'], accent: '#d9ff3f',
    projects: [
      { title: 'Ration Radar', description: 'Live stock tracking for local ration shops. Won 1st place.' },
      { title: 'SafeWalk', description: 'Shares your route with trusted friends at night.' },
    ],
    education: [COLLEGE],
  }],
  ['Internship application', {
    name: 'Tanmay Sahoo', headline: 'Backend developer in the making.', intro: 'Looking for a summer internship in backend or data engineering.',
    email: 'tanmay@example.com', skills: ['Python', 'SQL', 'FastAPI', 'Docker', 'Git'], accent: '#7f7bff',
    projects: [
      { title: 'Library API', description: 'REST API with login, search and overdue reminders.' },
      { title: 'Marks Analyser', description: 'Turns exam PDFs into class-level charts.' },
    ],
    education: [COLLEGE],
  }],
];

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && Array.isArray(data.items)) return data;
  } catch { /* unreadable or blocked storage: start again from the samples */ }
  const now = Date.now();
  return {
    next: SAMPLES.length + 1,
    items: SAMPLES.map(([title, content], i) => ({ id: i + 1, title, template: TEMPLATES[0], content: normalise(content), updated: now + i })),
  };
}

/* Always re-read first, so two open tabs don't undo each other's work. Throws if the browser refuses to save. */
function change(fn) {
  const data = load();
  const result = fn(data);
  localStorage.setItem(KEY, JSON.stringify(data));
  return result;
}
const byId = (data, id) => data.items.find(p => p.id === Number(id));

export const all = () => load().items.sort((a, b) => b.updated - a.updated);
export const get = (id) => byId(load(), id);
export const create = () => change(d => {
  const p = { id: d.next++, title: 'My portfolio', template: TEMPLATES[0], content: normalise(), updated: Date.now() };
  d.items.push(p);
  return p;
});
export const save = (id, template, content) => change(d => {
  const p = byId(d, id);
  if (!p) throw new Error('This portfolio was deleted');
  Object.assign(p, { template: TEMPLATES.includes(template) ? template : p.template, content: normalise(content), updated: Date.now() });
});
export const rename = (id, title) => change(d => {
  const p = byId(d, id);
  title = title.trim().split(/\s+/).join(' ').slice(0, 120);
  if (p && title) Object.assign(p, { title, updated: Date.now() });
});
export const duplicate = (id) => change(d => {
  const p = byId(d, id);
  if (p) d.items.push({ ...structuredClone(p), id: d.next++, title: `${p.title} (copy)`.slice(0, 120), updated: Date.now() });
});
export const remove = (id) => change(d => { d.items = d.items.filter(p => p.id !== Number(id)); });

/* ---------- project photos ---------- */
const MAX_IMAGE = 3 * 1024 * 1024;
const IMAGE_NAME = /^[a-f0-9]{32}\.(png|jpg|gif|webp)$/;
let opening;

function photos(mode, fn) {
  opening ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('devfolio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return opening.then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('photos', mode);
    const r = fn(tx.objectStore('photos'));
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }));
}

/* Checks the real file contents, not just the name, like image_extension() in app/main.py */
function imageExtension(bytes) {
  const s = String.fromCharCode(...bytes.slice(0, 12));
  if (s.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (s.startsWith('\xff\xd8\xff')) return 'jpg';
  if (s.startsWith('GIF87a') || s.startsWith('GIF89a')) return 'gif';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'webp';
  return null;
}

export async function addPhoto(file) {
  if (file.size > MAX_IMAGE) throw new Error('Image is too big (3 MB maximum)');
  const ext = imageExtension(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!ext) throw new Error('Please upload a PNG, JPG, GIF or WebP image');
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const name = `${id}.${ext}`;
  await photos('readwrite', s => s.put(file, name));
  return name;
}
export async function getPhoto(name) {
  if (!IMAGE_NAME.test(name)) return undefined;
  try { return await photos('readonly', s => s.get(name)); } catch { return undefined; }
}
const urls = new Map();
export async function photoUrl(name) {
  if (!urls.has(name)) {
    const blob = await getPhoto(name);
    if (!blob) return '';
    urls.set(name, URL.createObjectURL(blob));
  }
  return urls.get(name);
}
