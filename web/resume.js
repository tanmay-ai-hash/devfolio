// Stands in for app/services/resume_parser.py. The rules are the same; pdf.js reads the text instead of pdfplumber.
// The PDF is read in the browser and never uploaded.
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const HEADING_RE = /^\s*(skills|technical skills|projects|academic projects|education|experience|work experience|internships|achievements|certifications|summary|objective)\s*:?\s*$/i;
const YEARS_RE = /((?:19|20)\d{2})\s*(?:[-–—to]+\s*((?:19|20)\d{2}|present|ongoing|current))?/i;
const INSTITUTION_RE = /university|college|institute|school|academy|iit|nit|polytechnic/i;
const DEGREE_RE = /b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|m\.?\s?sc|bca|mca|bba|mba|bachelor|master|diploma|class\s+(x|xi|xii|10|11|12)|higher secondary|senior secondary|cbse|icse/i;
const BULLET_RE = /^\s*[•·▪●○\-–*]\s*/;

/* Puts the pieces of text pdf.js finds back into lines, top to bottom and left to right */
function pageLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str) continue;
    const [x, y] = [it.transform[4], it.transform[5]];
    const size = Math.abs(it.transform[3]) || it.height || 10;
    let row = rows.find(r => Math.abs(r.y - y) < 3);
    if (!row) rows.push(row = { y, parts: [] });
    row.parts.push({ x, end: x + it.width, size, str: it.str });
  }
  return rows.sort((a, b) => b.y - a.y).map(r => {
    let line = '', end = null;
    for (const p of r.parts.sort((a, b) => a.x - b.x)) {
      if (end !== null && p.x - end > p.size * 0.15) line += ' ';
      line += p.str;
      end = p.end;
    }
    return line.replace(/\s+/g, ' ').trim();
  });
}

async function extractText(file) {
  const pdfjs = await import(`${PDFJS}pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  const lines = [];
  for (let n = 1; n <= pdf.numPages; n++) lines.push(...pageLines((await (await pdf.getPage(n)).getTextContent()).items));
  return lines.join('\n');
}

function splitSections(lines) {
  const sections = {};
  let current = null;
  for (const line of lines) {
    const m = HEADING_RE.exec(line);
    if (m) { current = m[1].toLowerCase(); sections[current] ||= []; }
    else if (current) sections[current].push(line);
  }
  return sections;
}

function findYears(text) {
  const m = YEARS_RE.exec(text);
  if (!m) return ['', text];
  const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();
  const years = m[1] + (m[2] ? ` - ${cap(m[2])}` : '');
  const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/^[ ,;|\-–—()]+|[ ,;|\-–—()]+$/g, '');
  return [years, rest];
}

function parseEducation(lines) {
  const entries = [];
  for (const line of lines) {
    const [years, rest] = findYears(line);
    const hasInst = INSTITUTION_RE.test(rest), hasDeg = DEGREE_RE.test(rest);
    // A new entry starts at an institution line, or when we have none yet.
    if (!entries.length || (hasInst && entries.at(-1).institution)) entries.push({ institution: '', degree: '', years: '' });
    const cur = entries.at(-1);
    if (years && !cur.years) cur.years = years;
    if (hasInst && !cur.institution) {
      // "IIT Delhi, B.Tech CSE" on one line: split at the comma if a degree is also there
      const comma = rest.indexOf(',');
      if (hasDeg && comma >= 0 && INSTITUTION_RE.test(rest.slice(0, comma))) {
        cur.institution = rest.slice(0, comma).trim();
        cur.degree = rest.slice(comma + 1).trim();
      } else cur.institution = rest;
    } else if (rest && !cur.degree) cur.degree = rest;
  }
  return entries.filter(e => e.institution || e.degree).slice(0, 5);
}

function parseProjects(lines) {
  const projects = [];
  for (const line of lines) {
    const clean = line.replace(BULLET_RE, '').trim();
    if (BULLET_RE.test(line) && projects.length) {
      const p = projects.at(-1);
      p.description = `${p.description} ${clean}`.trim();
    } else {
      // "Title - one line description" on one line
      const dash = clean.indexOf(' - ');
      projects.push({ title: (dash < 0 ? clean : clean.slice(0, dash)).trim(), description: dash < 0 ? '' : clean.slice(dash + 3).trim(), link: '' });
    }
  }
  return projects.filter(p => p.title).slice(0, 6);
}

export function parseResumeText(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const data = { name: lines[0] || '', email: EMAIL_RE.exec(text)?.[0] || '', skills: [], education: [], projects: [] };
  const sections = splitSections(lines.slice(1));
  for (const [key, body] of Object.entries(sections)) {
    if (!key.includes('skill')) continue;
    for (const line of body) {
      const colon = line.indexOf(':');
      data.skills.push(...line.slice(colon + 1).replace(BULLET_RE, '').split(/[,|•·;]/).map(s => s.trim()).filter(Boolean));
    }
  }
  data.skills = data.skills.slice(0, 15);
  if (sections.education) data.education = parseEducation(sections.education);
  const projects = sections.projects || sections['academic projects'];
  if (projects) data.projects = parseProjects(projects);
  return data;
}

export async function parseResume(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) throw new Error('Please upload a PDF');
  let text;
  try { text = await extractText(file); } catch (e) {
    console.error(e);
    throw new Error("We couldn't read that PDF. Is it a scanned image or password-protected?");
  }
  return parseResumeText(text);
}
