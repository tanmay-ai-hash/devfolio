// Stands in for app/services/renderer.py and exporter.py. It fills in the same files from site_templates/,
// using Nunjucks, a JavaScript version of Jinja2. nunjucks and JSZip are loaded by editor.html.
import { TEMPLATES, getPhoto, normalise, photoUrl } from './store.js';

const root = new URL('../site_templates/', import.meta.url);
const env = new nunjucks.Environment(null, { autoescape: true });
env.addFilter('map', (items, filter) => items.map(x => env.getFilter(filter)(x)));

const files = new Map();
function file(slug, name) {
  const path = `${slug}/${name}`;
  if (!files.has(path)) {
    files.set(path, fetch(new URL(path, root)).then(r => {
      if (!r.ok) throw new Error(`Could not load ${path}`);
      return r.text();
    }).catch(e => { files.delete(path); throw e; }));
  }
  return files.get(path);
}

export const templateInfo = () => Promise.all(TEMPLATES.map(async slug => ({ slug, ...JSON.parse(await file(slug, 'schema.json')) })));

async function render(slug, content, { inline, imgBase }) {
  if (!TEMPLATES.includes(slug)) throw new Error(`Unknown template: ${slug}`);
  const [layout, css, js] = await Promise.all(['layout.html', 'style.css', 'motion.js'].map(f => file(slug, f)));
  const c = { ...content, name_words: content.name.split(/\s+/).filter(Boolean) };
  // An empty list counts as "nothing" in Python but not in JavaScript
  for (const k of ['skills', 'projects', 'education']) if (!c[k].length) c[k] = null;
  // Python's split() has no direct equivalent in Nunjucks, so the words are passed in ready-made
  return env.renderString(layout.replaceAll('c.name.split()', 'c.name_words'), { c, css, js, inline, img_base: imgBase });
}

/* The page shown in the editor's preview frame: CSS and JS inside, photos from this browser */
export async function previewPage(slug, content) {
  const c = normalise(content);
  for (const p of c.projects) if (p.image) p.image = await photoUrl(p.image);
  return render(slug, c, { inline: true, imgBase: '' });
}

const README = `# My portfolio

Made with DevFolio. To put it online:

- GitHub Pages: create a repo, upload these files, then Settings > Pages > Deploy from branch.
- Netlify: drag this folder onto app.netlify.com/drop.
- Any server: copy the folder into your web root.

Open index.html in a browser to view it locally.
`;

/* The download: index.html + assets/, ready to host anywhere */
export async function buildZip(slug, content) {
  const c = normalise(content);
  const zip = new JSZip();
  for (const p of c.projects) {
    const photo = p.image && await getPhoto(p.image);
    if (photo) zip.file(`assets/img/${p.image}`, photo);
    else p.image = '';
  }
  zip.file('index.html', await render(slug, c, { inline: false, imgBase: 'assets/img/' }));
  zip.file('assets/style.css', await file(slug, 'style.css'));
  zip.file('assets/motion.js', await file(slug, 'motion.js'));
  zip.file('README.md', README);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
