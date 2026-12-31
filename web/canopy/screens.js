// The floating glass screens: clear rimless panes that frost what is behind them,
// each showing one design and its name.
import * as THREE from 'three';

export const WIDTH = 4.5, HEIGHT = 2.9;
const CORNER = 0.3;

export function rounded(path, w, h, r) {
  const x = -w / 2, y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y); path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r); path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h); path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r); path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

// The picture inside each screen: a sketch of that portfolio's own site, in its template's design
export function pageTexture(p) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 1024;
  const g = c.getContext('2d');
  const accent = '#ff5a36', sans = '"Switzer", sans-serif', serif = 'Georgia, serif', mono = '"Share Tech Mono", monospace';
  const box = (x, y, w, h, fill, r = 0) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const dot = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); };
  const text = (t, x, y, size, fill, family = sans, weight = 700, slant = '') => { g.fillStyle = fill; g.font = `${slant} ${weight} ${size}px ${family}`; g.fillText(t, x, y); };
  // words onto as many lines as they need; returns where the next thing can go
  const wrap = (t, x, y, width, size, fill, family = sans, weight = 700, slant = '', lead = 1) => {
    g.font = `${slant} ${weight} ${size}px ${family}`;
    let line = '';
    for (const word of t.split(' ')) {
      if (line && g.measureText(`${line} ${word}`).width > width) { text(line, x, y, size, fill, family, weight, slant); y += size * lead; line = word; }
      else line = line ? `${line} ${word}` : word;
    }
    text(line, x, y, size, fill, family, weight, slant);
    return y + size * lead;
  };
  const initials = p.name.split(' ').map((w) => w[0]).join('');
  const fit = (t, width, size, family, weight) => { g.font = `${weight} ${size}px ${family}`; return Math.min(size, size * width / g.measureText(t).width); };

  if (p.template === 'soon') {
    // empty frames waiting to be filled; the pane drifts past them
    box(0, 0, 768, 1024, '#0b0b0c');
    ['In the works', 'Sketching', 'Up next', 'Up next'].forEach((state, i) => {
      const y = 34 + i * 250;
      g.setLineDash([14, 12]); g.lineWidth = 3; g.strokeStyle = i ? '#ffffff45' : accent;
      g.beginPath(); g.roundRect(40, y, 688, 222, 22); g.stroke(); g.setLineDash([]);
      text('+', 82, y + 138, 96, i ? '#ffffff70' : accent, sans, 400);
      text(`Design ${String(7 + i).padStart(2, '0')}`, 190, y + 108, 52, '#f1f1ef');
      text(state, 190, y + 154, 26, '#9a9a98', sans, 500);
      box(190, y + 178, 460, 6, '#ffffff1c', 3); box(190, y + 178, [300, 150, 60, 30][i], 6, accent, 3);
    });
  }
  else if (p.template === 'velocity') {
    box(0, 0, 768, 1024, '#0a0a0a');
    for (let i = 0; i < 70; i++) { g.strokeStyle = i % 6 ? '#ffffff38' : accent; g.lineWidth = 2; const x = (i * 271) % 760, y = (i * 149) % 620, l = 20 + (i * 37) % 70; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.12); g.stroke(); }
    box(34, 26, 70, 38, accent); text(initials, 46, 55, 28, '#0a0a0a', sans, 800, 'italic');
    box(560, 26, 174, 38, '#f2f2f0', 19); text('Contact', 612, 52, 19, '#0a0a0a');
    text(p.name.toUpperCase(), 34, 150, 26, accent, sans, 800, 'italic');
    wrap(p.headline.toUpperCase(), 30, 248, 700, 100, '#f2f2f0', sans, 800, 'italic', 0.92);
    g.save(); g.translate(384, 590); g.rotate(-0.06);
    box(-460, -40, 920, 80, accent);
    text(p.skills.concat(p.skills).join('  \u25a0  ').toUpperCase(), -440, 13, 38, '#0a0a0a', sans, 800, 'italic');
    g.restore();
    p.projects.forEach(([title, about], i) => {
      const y = 680 + i * 170, light = i % 2;
      box(34, y, 700, 154, light ? '#f2f2f0' : '#171717', 20);
      text(`0${i + 1}`, 60, y + 40, 22, light ? '#777' : '#888', sans, 800, 'italic');
      text(title.toUpperCase(), 60, y + 100, 38, light ? '#0a0a0a' : '#f2f2f0', sans, 800, 'italic');
      text(about, 60, y + 132, 18, light ? '#444' : '#aaa', sans, 500);
    });
  } else if (p.template === 'vinyl') {
    box(0, 0, 768, 1024, '#0c0b0d');
    const haze = g.createRadialGradient(680, 0, 0, 680, 0, 620); haze.addColorStop(0, `${accent}55`); haze.addColorStop(1, 'transparent'); box(0, 0, 768, 640, haze);
    text(p.name, 34, 48, 20, '#f3f0ea'); box(522, 22, 214, 40, '#ffffff18', 20); text('Tracks  Notes  Contact', 544, 48, 17, '#f3f0ea', sans, 500);
    const cx = 548, cy = 312;
    dot(cx, cy, 178, '#0a0a0b');
    g.strokeStyle = '#ffffff17'; g.lineWidth = 1.5;
    for (let r = 72; r < 172; r += 6) { g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.stroke(); }
    g.strokeStyle = '#ffffff55'; g.lineWidth = 26; [[-1.25, -0.75], [1.9, 2.4]].forEach(([a, b]) => { g.globalAlpha = 0.25; g.beginPath(); g.arc(cx, cy, 130, a, b); g.stroke(); g.globalAlpha = 1; });
    dot(cx, cy, 62, accent); dot(cx, cy - 34, 7, '#0c0b0d'); g.textAlign = 'center'; text(initials, cx, cy + 26, 38, '#0b0b0b', sans, 800); g.textAlign = 'left';
    text(`${p.name}, the album`, 34, 140, 20, accent);
    const next = wrap(p.headline, 34, 222, 340, 66, '#f3f0ea', sans, 800, '', 1);
    box(34, next - 18, 186, 52, accent, 26); text('Play side A', 68, next + 15, 20, '#0b0b0b');
    for (let i = 0; i < 64; i++) { const h = 14 + Math.abs(Math.sin(i * 0.37) * Math.sin(i * 0.11 + 1)) * 74; box(34 + i * 11, 600 - h, 6, h, i % 5 ? '#f3f0ea48' : accent); }
    box(0, 602, 768, 1, '#ffffff24');
    text('Tracklist', 34, 676, 46, '#f3f0ea', sans, 800);
    p.projects.concat(p.projects).slice(0, 3).forEach(([title, about], i) => {
      const y = 704 + i * 104;
      box(34, y, 700, 1, '#ffffff24');
      text(`${i < 2 ? 'A' : 'B'}${i + 1}`, 34, y + 62, 24, accent, sans, 800);
      box(100, y + 14, 78, 78, '#17161a', 8); g.save(); g.beginPath(); g.roundRect(100, y + 14, 78, 78, 8); g.clip();
      if (i === 1) dot(139, y + 50, 24, accent); else for (let r = 4; r > 0; r--) dot(178, y + 92, r * 22, r % 2 ? accent : '#17161a');
      g.restore();
      text(title, 204, y + 52, fit(title, 420, 34, sans, 800), '#f3f0ea', sans, 800); text(about, 204, y + 80, 16, '#a29d99', sans, 400);
      [16, 28, 20, 34, 12].forEach((h, k) => box(670 + k * 11, y + 68 - h, 6, h, accent, 2));
    });
  } else if (p.template === 'orbit') {
    box(0, 0, 768, 1024, '#07070a');
    for (let i = 0; i < 170; i++) box((i * 271) % 768, (i * 149) % 1024, 2, 2, i % 11 ? '#ffffff77' : accent);
    box(214, 24, 340, 46, '#ffffff16', 23); text(p.name, 238, 54, 20, '#f4f4f6'); text('Work  About', 434, 54, 17, '#a4a4ad', sans, 500);
    const cx = 570, cy = 330, R = 150;
    const halo = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 2);
    halo.addColorStop(0, `${accent}55`); halo.addColorStop(1, `${accent}00`);
    box(0, 0, 768, 700, halo);
    for (let i = 0; i < 700; i++) {
      const y = 1 - 2 * (i + 0.5) / 700, s = Math.sqrt(1 - y * y), a = i * 2.39996, x = Math.cos(a) * s, z = Math.sin(a) * s;
      if (z < 0) continue;
      const light = Math.max(0.12, x * -0.55 + y * -0.5 + z * 0.66);
      g.globalAlpha = light; dot(cx + x * R, cy + y * R, 1.4 + light * 1.8, Math.sin(y * 11 + a) > 0.3 ? accent : '#f4f4f6');
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 320; i++) {
      const a = i * 0.61, r = R * (1.45 + ((i * 37) % 30) / 100);
      const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.3;
      if (py < 0 && Math.abs(px) < R) continue;
      box(cx + px * 0.96 + py * 0.28, cy + py * 0.96 - px * 0.28, 2.4, 2.4, i % 3 ? '#e9e9f0' : accent);
    }
    const next = wrap(p.headline, 40, 240, 330, 62, '#f4f4f6', sans, 700, '', 1);
    wrap(p.tagline, 40, next + 6, 300, 18, '#a4a4ad', sans, 500, '', 1.45);
    box(40, next + 66, 170, 48, '#f4f4f6', 24); text('See the work', 68, next + 97, 18, '#07070a');
    p.projects.forEach(([title, about], i) => {
      const x = 40 + i * 352;
      box(x, 600, 336, 300, '#ffffff14', 26); box(x + 10, 610, 316, 196, '#030305', 20);
      const world = g.createRadialGradient(x + 190, 670, 4, x + 220, 720, 100);
      world.addColorStop(0, '#fff'); world.addColorStop(0.22, accent); world.addColorStop(1, '#07070a');
      dot(x + 216, 716, 84, world);
      g.lineWidth = 2; g.strokeStyle = '#ffffff99'; g.beginPath(); g.ellipse(x + 216, 716, 122, 28, -0.3, 0, 6.3); g.stroke();
      text(title, x + 26, 850, 28, '#f4f4f6'); text(about, x + 26, 880, 15, '#a4a4ad', sans, 500);
    });
  } else if (p.template === 'reel') {
    const tall = 'Impact, "Arial Narrow", sans-serif';
    box(0, 0, 768, 1024, '#09090a');
    const glow = (x, y, r, colour) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, colour); s.addColorStop(1, 'transparent'); box(0, 0, 768, 640, s); };
    glow(110, 180, 440, `${accent}70`); glow(690, 470, 380, `${accent}48`);
    box(0, 0, 768, 54, '#000'); box(0, 586, 768, 54, '#000');
    text(p.name, 34, 36, 20, '#f1eee8', sans, 600); text('Scenes   Cast   Fin', 572, 36, 18, '#f1eee8', sans, 600);
    g.textAlign = 'center';
    text(`${p.name} presents`, 384, 140, 24, accent, sans, 600);
    const words = p.headline.toUpperCase().split(' ');
    const half = Math.ceil(words.length / 2);
    [words.slice(0, half).join(' '), words.slice(half).join(' ')].forEach((line, i) => text(line, 384, 270 + i * 128, fit(line, 690, 132, tall, 400), '#f1eee8', tall, 400));
    g.textAlign = 'left';
    box(284, 490, 200, 58, '#f1eee8', 29); dot(314, 519, 21, accent); text('Roll film', 348, 527, 22, '#0b0b0b', sans, 600);
    box(0, 660, 768, 364, '#000');
    for (let x = 6; x < 768; x += 46) { box(x, 674, 24, 14, '#ffffff30', 3); box(x, 994, 24, 14, '#ffffff30', 3); }
    p.projects.forEach(([title, about], i) => {
      const x = 34 + i * 372, y = 712;
      g.save(); g.beginPath(); g.roundRect(x, y, 350, 190, 8); g.clip();
      box(x, y, 350, 190, '#1b181d');
      dot(x + 110 + i * 120, y + 82, 52, accent);
      ['#3a363a', '#0b0b0c'].forEach((colour, k) => { g.fillStyle = colour; g.beginPath(); g.moveTo(x, y + 190); for (let px = 0; px <= 350; px += 10) g.lineTo(x + px, y + 120 + k * 30 + Math.sin(px / (52 - k * 14) + i * 2 + k) * 14); g.lineTo(x + 350, y + 190); g.fill(); });
      g.restore();
      text(title.toUpperCase(), x, y + 236, fit(title.toUpperCase(), 345, 40, tall, 400), '#f1eee8', tall, 400); text(about, x, y + 262, 15, '#a19d96', sans, 400);
    });
  } else if (p.template === 'blueprint') {
    box(0, 0, 768, 1024, '#101215');
    for (let x = 0; x < 768; x += 24) box(x, 0, 1, 1024, x % 120 ? '#ffffff0a' : '#ffffff1c');
    for (let y = 0; y < 1024; y += 24) box(0, y, 768, 1, y % 120 ? '#ffffff0a' : '#ffffff1c');
    const edge = (x, y, w, h, colour = '#cfd8e355') => { g.strokeStyle = colour; g.lineWidth = 2; g.strokeRect(x, y, w, h); };
    box(0, 0, 768, 62, '#101215'); box(0, 62, 768, 1, '#cfd8e355');
    text(p.name, 30, 39, 19, '#e9ecef', mono, 400); edge(520, 16, 218, 32); text('Sheets  Contact', 546, 38, 17, '#e9ecef', mono, 400);
    text('Drawing 00: overview', 34, 140, 18, accent, mono, 400);
    const next = wrap(p.headline, 34, 220, 410, 70, '#e9ecef', sans, 700, '', 1.02);
    box(34, next - 24, 190, 54, accent); text('Open the sheets', 52, next + 10, 18, '#0b0b0b', mono, 400);
    edge(460, 110, 276, 370);
    g.lineWidth = 1.4;
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = k ? '#e9ecef70' : accent; g.beginPath();
      for (let i = 0; i <= 160; i++) {
        const t = (i / 160) * 6.283, a = (k / 9) * 6.283, r = 1 + 0.45 * Math.cos(3 * t) + 0.3 * Math.cos(a);
        const px = 598 + r * Math.cos(2 * t) * 76, py = 290 + (r * Math.sin(2 * t) * 0.8 + (0.55 * Math.sin(3 * t) + 0.3 * Math.sin(a)) * 0.6) * 76;
        g[i ? 'lineTo' : 'moveTo'](px, py);
      }
      g.stroke();
    }
    edge(34, 540, 700, 74); [320, 460, 600].forEach((x) => box(x, 540, 2, 74, '#cfd8e355'));
    [['Drawn by', p.name, 50], ['Projects', '04', 336], ['Skills', '07', 476], ['Scale', '1:1', 616]].forEach(([k, v, x]) => { text(k, x, 566, 13, '#98a0a8', mono, 400); text(v, x, 598, 22, '#e9ecef'); });
    p.projects.forEach(([title, about], i) => {
      const y = 650 + i * 178;
      box(34, y, 700, 156, '#101215'); edge(34, y, 700, 156); box(394, y, 2, 156, '#cfd8e355');
      g.strokeStyle = '#e9ecef'; g.lineWidth = 1.6; g.beginPath();
      if (i) { g.rect(120, y + 30, 190, 96); g.moveTo(120, y + 80); g.lineTo(215, y + 80); g.lineTo(215, y + 30); } else { g.arc(214, y + 78, 52, 0, 6.283); g.moveTo(244, y + 78); g.arc(214, y + 78, 30, 0, 6.283); }
      g.stroke(); box(70, y + 140, 290, 1.5, accent);
      text(`Sheet 0${i + 1}`, 420, y + 40, 15, accent, mono, 400); text(title, 420, y + 82, fit(title, 290, 34, sans, 700), '#e9ecef'); wrap(about, 420, y + 112, 290, 16, '#98a0a8', sans, 400, '', 1.35);
    });
  } else {
    box(0, 0, 768, 1024, '#080808');
    for (let i = 0; i < 520; i++) text('01+*=-:.<>/#'[i % 12], (i * 271) % 760, (i * 149) % 640, 15, '#ffffff1c', mono, 400);
    const m = document.createElement('canvas'); m.width = 28; m.height = 30;
    const mg = m.getContext('2d'); mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.font = '800 21px monospace'; mg.fillText(initials, 14, 16);
    const ink = mg.getImageData(0, 0, 28, 30).data;
    for (let y = 0; y < 30; y++) for (let x = 0; x < 28; x++)
      if (ink[(y * 28 + x) * 4 + 3] > 110) text('01+*=<>#'[(x * 7 + y * 3) % 8], 420 + x * 12, 150 + y * 13, 17, (x + y) % 5 ? accent : '#ececea', mono, 400);
    box(0, 62, 768, 1, '#ffffff30');
    text(`~/${p.name.toLowerCase().replace(' ', '-')}`, 34, 40, 22, '#ececea', mono, 400); text('work  about  contact', 500, 40, 19, '#8f8f8b', mono, 400);
    text('$ whoami', 34, 170, 22, '#8f8f8b', mono, 400); text(p.name, 34, 214, 30, accent, mono, 400);
    const next = wrap(p.headline, 34, 300, 440, 68, '#ececea', mono, 400, '', 1.04);
    box(34, next - 20, 170, 46, accent, 7); text('> ls ./work', 54, next + 11, 21, '#0b0b0b', mono, 400);
    const trace = (y, amp, seed) => { g.strokeStyle = accent; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= 700; x += 4) g.lineTo(34 + x, y + (Math.sin(x / (23 + seed * 4)) * 0.6 + Math.sin(x / (7 + seed)) * 0.4) * amp * Math.sin(x / 700 * Math.PI)); g.stroke(); };
    box(0, 580, 768, 1, '#ffffff30'); trace(640, 34, 1); box(0, 702, 768, 1, '#ffffff30');
    p.projects.forEach(([title, about], i) => {
      const y = 732 + i * 132;
      box(34, y, 700, 116, '#111111', 12);
      text(`0${i + 1}`, 56, y + 34, 18, accent, mono, 400); text(title, 56, y + 76, 38, '#ececea', mono, 400); text(about, 56, y + 101, 16, '#8f8f8b', mono, 400);
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function titleTexture(p) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 660;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.globalAlpha = 0.72; g.font = '500 32px "Switzer", sans-serif'; g.fillText(p.role, 66, 508);
  g.globalAlpha = 1; g.font = '700 108px "Switzer", sans-serif'; g.fillText(p.title, 60, 604);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const FRAGMENT = /* glsl */ `
  uniform sampler2D uBehind, uTitle, uPage; uniform vec2 uRes; uniform vec3 uAccent;
  uniform float uTime, uGlitch, uHover, uDim, uSeed;
  varying vec2 vUv; varying vec3 vNormal, vView;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    float t = uTime + uSeed * 17.0;
    vec2 size = vec2(${WIDTH.toFixed(2)}, ${HEIGHT.toFixed(2)});
    vec2 q = abs((vUv - 0.5) * size) - (size * 0.5 - ${CORNER});
    float inset = ${CORNER} - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);   // distance in from the edge
    float edge = smoothstep(0.2, 0.0, inset);

    // a soft frost over whatever is behind, bent where the pane rounds off
    vec2 screen = gl_FragCoord.xy / uRes;
    vec2 bend = -vNormal.xy * 0.018 + normalize(vUv - 0.5) * edge * edge * 0.05;
    float turn = hash(gl_FragCoord.xy) * 6.283;
    vec3 frost = vec3(0.0);
    for (int i = 0; i < 24; i++) {
      float k = sqrt((float(i) + 0.5) / 24.0), a = float(i) * 2.39996 + turn;
      frost += texture2D(uBehind, screen + bend + vec2(cos(a) * uRes.y / uRes.x, sin(a)) * k * 0.028).rgb;
    }
    frost = frost / 24.0 * 1.08 + 0.012;

    // the design scrolls slowly inside, melting into clear glass towards the edges
    vec2 uv = (vUv - 0.5) * (1.0 - uHover * 0.03) + 0.5;
    float pan = 0.5 * (0.5 - 0.5 * cos(t * 0.16));
    vec3 picture = texture2D(uPage, vec2(uv.x, 1.0 - ((1.0 - uv.y) * 0.49 + pan))).rgb;
    float show = smoothstep(0.02, 0.3, inset) * smoothstep(0.28, 0.46, vUv.y) * (0.8 + uHover * 0.18);
    vec3 col = mix(frost, picture, show);
    float foot = smoothstep(0.48, 0.02, vUv.y);
    col *= 1.0 - 0.6 * foot;   // the name sits on plain, shaded glass

    float split = 0.0004 + uGlitch * 0.004;
    vec3 ink = vec3(texture2D(uTitle, vUv + vec2(split, 0.0)).a, texture2D(uTitle, vUv).a, texture2D(uTitle, vUv - vec2(split, 0.0)).a);
    col = mix(col, vec3(1.06), ink);

    // light only: a whisper at the edge, brightest from above, and a little grazing reflection
    float above = 0.35 + 0.65 * smoothstep(0.1, 1.1, vUv.y + (1.0 - vUv.x) * 0.25);
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.0);
    col += vec3(pow(edge, 4.0) * 0.11 * above + fresnel * 0.07);
    if (!gl_FrontFacing) col = frost;
    col = mix(col, frost * 0.75, uDim * 0.82);

    // grey, with the accent kept where the design uses it and a faint glow in one corner
    float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float chroma = max(picture.r, max(picture.g, picture.b)) - min(picture.r, min(picture.g, picture.b));
    float low = smoothstep(0.7, 0.0, length((vUv - vec2(1.0, 0.0)) * vec2(1.25, 1.0)));
    vec3 orange = vec3(1.0, 0.1, 0.037);
    float paint = clamp(smoothstep(0.12, 0.5, chroma) * show * 0.8 * (1.0 - foot) + low * 0.22, 0.0, 1.0) * (1.0 - ink.g);
    vec3 tinted = orange * (grey * 2.4 + 0.012 + low * 0.02);
    gl_FragColor = vec4(mix(vec3(grey), tinted, paint * (1.0 - uDim * 0.7)), 1.0);
  }`;

export function buildScreens(portfolios, { time, behind, resolution }) {
  // the face bulges very slightly, like a curved pane
  const face = new THREE.PlaneGeometry(WIDTH, HEIGHT, 48, 32);
  {
    const pos = face.attributes.position, uv = face.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i);
      // pull the corners of the grid in to the rounded outline
      const cx = WIDTH / 2 - CORNER, cy = HEIGHT / 2 - CORNER, dx = Math.abs(x) - cx, dy = Math.abs(y) - cy;
      if (dx > 0 && dy > 0) {
        const k = CORNER / Math.hypot(dx, dy) * Math.max(dx, dy) / CORNER;
        x = Math.sign(x) * (cx + dx * k); y = Math.sign(y) * (cy + dy * k);
        pos.setXY(i, x, y);
        uv.setXY(i, x / WIDTH + 0.5, y / HEIGHT + 0.5);
      }
      pos.setZ(i, 0.12 * (1 - (x / (WIDTH / 2)) ** 2) * (1 - (y / (HEIGHT / 2)) ** 2) + 0.045);
    }
    face.computeVertexNormals();
  }
  return portfolios.map((p, i) => {
    const accent = new THREE.Color(p.accent);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uBehind: behind, uRes: resolution, uTime: time, uTitle: { value: titleTexture(p) }, uAccent: { value: accent }, uPage: { value: pageTexture(p) },
        uGlitch: { value: 0 }, uHover: { value: 0 }, uDim: { value: 0 }, uSeed: { value: i * 0.73 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vNormal, vView;
        void main() {
          vUv = uv;
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalMatrix * normal; vView = -view.xyz;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: FRAGMENT,
      side: THREE.DoubleSide,
    });
    const group = new THREE.Group();
    const front = new THREE.Mesh(face, material);
    front.userData.screen = i;
    group.add(front);
    group.traverse((o) => o.layers.set(1));      // drawn after the tree, so they can look through to it
    return { group, front, uniforms: material.uniforms, portfolio: p };
  });
}
