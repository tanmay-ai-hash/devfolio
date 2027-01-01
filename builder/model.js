// What a site's content looks like, every style option on offer, and the pure functions that work on them.
// Mirrors app/schemas.py and site_templates/OPTIONS.md.

export const SECTIONS = {
  about: 'About', projects: 'Projects', skills: 'Skills', experience: 'Experience',
  education: 'Education', achievements: 'Achievements', contact: 'Contact',
};
const BUILT_IN = Object.keys(SECTIONS);

export const STYLE = {
  mode: 'design', background: '', text: '', heading_font: 'design', body_font: 'design',
  heading_scale: 1, text_scale: 1, heading_weight: 'design', heading_case: 'design',
  radius: 'design', spacing: 'regular', hero_align: 'design', project_layout: 'design',
  photo_place: 'about', photo_shape: 'design', motion: 'full', effects: 'full',
  show_nav: true, nav_cta: '', hero_button: '', footer_text: '', show_credit: true,
  page_title: '', page_description: '', custom_css: '',
  section_order: [], hidden_sections: [], section_titles: {},
};

const EMPTY = {
  name: '', headline: '', intro: '', about: '', email: '', phone: '', location: '', photo: '',
  links: [], skills: [], projects: [], experience: [], education: [], achievements: [], custom_sections: [],
  accent: '#ff5a36', show_projects: true, show_education: true, show_skills: true, style: STYLE,
};

export const BLANK = {
  links: { label: '', url: '' },
  projects: { title: '', description: '', link: '', image: '', tags: [] },
  experience: { role: '', place: '', years: '', description: '' },
  education: { institution: '', degree: '', years: '' },
  achievements: { title: '', detail: '', years: '', link: '' },
  items: { title: '', subtitle: '', text: '', link: '' },
};
export const MAX = { links: 12, skills: 60, projects: 40, experience: 30, education: 20, achievements: 40, custom_sections: 12, items: 40, tags: 12 };

export const clone = (x) => JSON.parse(JSON.stringify(x));
const drop = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== null && v !== undefined));
export const makeId = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');

/** Fills every missing field, so the forms never meet an undefined. Keys it does not know are kept. */
export function normalize(raw) {
  const c = { ...clone(EMPTY), ...clone(drop(raw)) };
  c.style = { ...clone(STYLE), ...drop(raw?.style) };
  c.style = clone(c.style);
  for (const key of ['links', 'projects', 'experience', 'education', 'achievements']) {
    c[key] = (c[key] || []).map((x) => ({ ...clone(BLANK[key]), ...drop(x) }));
  }
  c.custom_sections = (c.custom_sections || []).map((s) => ({
    ...s, id: s.id || makeId(), title: s.title || '', items: (s.items || []).map((x) => ({ ...BLANK.items, ...drop(x) })),
  }));
  // older sites switched sections off with show_*; the builder has one way to hide
  for (const key of ['projects', 'education', 'skills']) {
    if (c[`show_${key}`] === false) {
      c[`show_${key}`] = true;
      if (!c.style.hidden_sections.includes(key)) c.style.hidden_sections.push(key);
    }
  }
  return c;
}

/** Every section key in the order the site shows them. */
export function sectionOrder(c) {
  const customs = c.custom_sections.map((s) => `custom:${s.id}`);
  const all = [...BUILT_IN.slice(0, -1), ...customs, 'contact'];
  const order = [...new Set(c.style.section_order)].filter((k) => all.includes(k));
  if (!order.length) return all;
  for (const key of all) {
    if (order.includes(key)) continue;
    const before = all.slice(0, all.indexOf(key)).reverse().find((k) => order.includes(k));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, key);
  }
  return order;
}

export function sectionFilled(c, key) {
  if (key.startsWith('custom:')) return c.custom_sections.some((s) => `custom:${s.id}` === key && s.items.length > 0);
  if (key === 'about') return !!(c.about || c.photo);
  if (key === 'contact') return !!(c.email || c.phone || c.location || c.links.length);
  return c[key].length > 0;
}

/* ---------- a resume into content ---------- */
const TEXT = ['name', 'headline', 'intro', 'about', 'email', 'phone', 'location', 'photo'];
export const LABELS = {
  name: 'Name', headline: 'Headline', intro: 'Intro', about: 'About', email: 'Email', phone: 'Phone', location: 'Location', photo: 'Photo',
  links: 'Links', skills: 'Skills', projects: 'Projects', experience: 'Experience', education: 'Education',
  achievements: 'Achievements', custom_sections: 'Other sections',
};
export const itemName = (key, x) => (typeof x === 'string' ? x
  : key === 'links' ? x.label || x.url
  : key === 'experience' ? [x.role, x.place].filter(Boolean).join(', ')
  : key === 'education' ? x.institution || x.degree
  : x.title) || '';

/** The keys of a partial content that actually hold something. */
export const found = (partial) => Object.keys(LABELS).filter((k) => {
  const v = partial?.[k];
  return Array.isArray(v) ? v.length > 0 : typeof v === 'string' && v.trim() !== '';
});

/** Brings chosen keys of `incoming` into `c`. replace: takes the new value. merge: keeps what is there and adds what is missing. */
export function bringIn(c, incoming, keys, mode) {
  const fresh = normalize(incoming);
  const same = (key, x) => JSON.stringify(itemName(key, x).toLowerCase().replace(/\s+/g, ' ').trim());
  for (const key of keys) {
    if (TEXT.includes(key)) { if (mode === 'replace' || !c[key].trim()) c[key] = fresh[key]; continue; }
    if (mode === 'replace') { c[key] = fresh[key]; continue; }
    const have = new Set(c[key].map((x) => same(key, x)));
    c[key].push(...fresh[key].filter((x) => !have.has(same(key, x))));
  }
}

/** Stands in while a new site is still empty, so the designs have something to show. Never saved. */
export function withSample(c) {
  const s = clone(c);
  const fill = (k, v) => { if (!s[k]?.length) s[k] = v; };
  fill('name', 'Your Name'); fill('headline', 'Your headline goes here.'); fill('intro', 'One line about what you do.');
  fill('about', 'A few sentences about you: what you make, how you like to work and what you want to do next.');
  fill('email', 'you@example.com');
  fill('skills', ['Skill one', 'Skill two', 'Skill three', 'Skill four']);
  fill('projects', ['one', 'two', 'three'].map((n) => ({ title: `Project ${n}`, description: 'A short line about what it does.', link: '', image: '', tags: [] })));
  fill('experience', [{ role: 'Role title', place: 'Company name', years: '2026', description: 'What you did there.' }]);
  fill('education', [{ institution: 'Your university', degree: 'Your degree', years: '2023 - 2027' }]);
  return s;
}
export const isEmpty = (c) => !c.projects.length && !c.experience.length && !c.education.length && !c.skills.length && !c.about;

/* ---------- style options ---------- */
const own = ['design', "Design's own"];
export const FONTS = [
  ['Sans', [['archivo', 'Archivo'], ['bricolage', 'Bricolage Grotesque'], ['general-sans', 'General Sans'], ['switzer', 'Switzer'], ['satoshi', 'Satoshi'],
    ['cabinet-grotesk', 'Cabinet Grotesk'], ['inter-tight', 'Inter Tight'], ['familjen', 'Familjen Grotesk'], ['space-grotesk', 'Space Grotesk'], ['manrope', 'Manrope']]],
  ['Display', [['clash-display', 'Clash Display'], ['big-shoulders', 'Big Shoulders Display'], ['syne', 'Syne'], ['unbounded', 'Unbounded'], ['doto', 'Doto']]],
  ['Serif', [['boska', 'Boska'], ['zodiak', 'Zodiak'], ['fraunces', 'Fraunces'], ['instrument-serif', 'Instrument Serif'], ['playfair', 'Playfair Display'], ['newsreader', 'Newsreader']]],
  ['Mono', [['jetbrains-mono', 'JetBrains Mono'], ['dm-mono', 'DM Mono'], ['space-mono', 'Space Mono']]],
];
export const PAIRS = [
  ["Design's own", 'design', 'design'], ['Clash and Satoshi', 'clash-display', 'satoshi'], ['Boska and Switzer', 'boska', 'switzer'],
  ['Instrument and Inter', 'instrument-serif', 'inter-tight'], ['Syne and Manrope', 'syne', 'manrope'], ['Cabinet and General', 'cabinet-grotesk', 'general-sans'],
  ['Fraunces and DM Mono', 'fraunces', 'dm-mono'], ['Unbounded and Manrope', 'unbounded', 'manrope'], ['Space Grotesk and Mono', 'space-grotesk', 'space-mono'],
];
// name, accent, background, text
export const PALETTES = [
  ['Ember', '#ff5a36', '#0c0c0c', '#f2f2f2'], ['Paper', '#c93c17', '#f5f3ee', '#1a1a1a'], ['Ink', '#7aa2ff', '#0b1020', '#e9edf7'],
  ['Moss', '#9fd356', '#0f1511', '#e8efe6'], ['Lemon', '#f2e14c', '#111111', '#f4f4ee'], ['Rose', '#b82b47', '#fbf4f4', '#2a1618'],
  ['Lagoon', '#0a6f8d', '#f1f6f8', '#10212b'], ['Dusk', '#b79bff', '#120e1c', '#efeaf8'], ['Mono', '#ffffff', '#000000', '#f5f5f5'],
];
export const STYLE_GROUPS = [
  { id: 'colours', title: 'Colours', keys: ['mode', 'background', 'text'], rows: [
    { key: 'mode', label: 'Theme', choices: [own, ['dark', 'Dark'], ['light', 'Light']] }, { kind: 'palettes' },
    { key: 'accent', label: 'Accent', kind: 'colour', top: true },
    { key: 'background', label: 'Background', kind: 'colour' }, { key: 'text', label: 'Text', kind: 'colour' }, { kind: 'contrast' }] },
  { id: 'type', title: 'Type', keys: ['heading_font', 'body_font', 'heading_scale', 'text_scale', 'heading_weight', 'heading_case'], rows: [
    { kind: 'pairs' }, { key: 'heading_font', label: 'Heading font', kind: 'font' }, { key: 'body_font', label: 'Text font', kind: 'font' },
    { key: 'heading_scale', label: 'Heading size', kind: 'range', min: 0.7, max: 1.35 }, { key: 'text_scale', label: 'Text size', kind: 'range', min: 0.85, max: 1.25 },
    { key: 'heading_weight', label: 'Heading weight', choices: [own, ['regular', 'Regular'], ['bold', 'Bold'], ['black', 'Heavy']] },
    { key: 'heading_case', label: 'Heading case', choices: [own, ['normal', 'As typed'], ['upper', 'Capitals']] }] },
  { id: 'layout', title: 'Layout', keys: ['radius', 'spacing', 'hero_align', 'project_layout', 'photo_place', 'photo_shape'], rows: [
    { key: 'spacing', label: 'Spacing', choices: [['compact', 'Compact'], ['regular', 'Regular'], ['airy', 'Airy']] },
    { key: 'radius', label: 'Corners', choices: [own, ['sharp', 'Sharp'], ['soft', 'Soft'], ['round', 'Round']] },
    { key: 'hero_align', label: 'Opening text', choices: [own, ['left', 'Left'], ['center', 'Centred']] },
    { key: 'project_layout', label: 'Projects', choices: [own, ['grid', 'Two columns'], ['list', 'One column']] },
    { key: 'photo_place', label: 'Photo position', choices: [['about', 'Beside About'], ['hero', 'In the opening'], ['both', 'Both']] },
    { key: 'photo_shape', label: 'Photo shape', choices: [own, ['circle', 'Circle'], ['square', 'Square'], ['portrait', 'Portrait']] }] },
  { id: 'motion', title: 'Motion', keys: ['motion', 'effects'], rows: [
    { key: 'motion', label: 'Movement', choices: [['full', 'Full'], ['calm', 'Calm'], ['off', 'Off']] },
    { key: 'effects', label: 'Background effects', choices: [['full', 'Full'], ['subtle', 'Subtle'], ['off', 'Off']] }] },
  { id: 'menu', title: 'Menu, buttons and footer', keys: ['show_nav', 'nav_cta', 'hero_button', 'footer_text', 'show_credit'], rows: [
    { key: 'show_nav', label: 'Show the menu', kind: 'switch' }, { key: 'nav_cta', label: 'Menu button', kind: 'text', max: 40, placeholder: 'Contact' },
    { key: 'hero_button', label: 'Opening button', kind: 'text', max: 40, placeholder: 'See the work' },
    { key: 'footer_text', label: 'Footer line', kind: 'text', max: 200, placeholder: 'Your name' },
    { key: 'show_credit', label: 'Show "Made with Devfolio"', kind: 'switch' }] },
  { id: 'search', title: 'Browser tab and search', keys: ['page_title', 'page_description'], rows: [
    { key: 'page_title', label: 'Browser tab title', kind: 'text', max: 120, placeholder: 'Your name' },
    { key: 'page_description', label: 'Search description', kind: 'area', max: 300, placeholder: 'Your intro' }] },
  { id: 'css', title: 'Custom CSS', keys: ['custom_css'], rows: [{ key: 'custom_css', label: 'CSS', kind: 'code', max: 4000 }] },
];
export const LOOK_KEYS = STYLE_GROUPS.flatMap((g) => g.keys);

const light = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** "#abc", "aabbcc" or "#AABBCC" to "#aabbcc"; anything else to null. */
export function hex(value) {
  const v = value.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(v)) return `#${[...v].map((d) => d + d).join('')}`;
  return /^[0-9a-f]{6}$/.test(v) ? `#${v}` : null;
}
