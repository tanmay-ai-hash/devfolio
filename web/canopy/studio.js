// What grows at the foot of the tree: a site being built. A resume flies into the laptop,
// a design is picked on its screen, the site assembles, and the exported files come out.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pageTexture } from './screens.js';

const SANS = '"Switzer", sans-serif';
const ACCENT = '#ff5a36';
const CYCLE = 10.5;   // seconds for one build, start to finish

// Where the resume waits, where the files land, and the laptop (x, z, size). Everything sits well
// forward of the trunk, so the foot of the tree shows behind it. Phones get a tighter arrangement.
const LAYOUTS = {
  wide: { resume: [-2.8, 6.0, 0.8], files: [2.8, 6.0, 0.8], laptop: [0, 5.8, 1.08] },
  narrow: { resume: [-1.95, 6.2, 0.5], files: [1.95, 6.2, 0.5], laptop: [0, 5.95, 0.816] },
};
// the ground the roots must leave clear
export const FOOTPRINTS = [{ x: -2.8, z: 6.0, r: 0.8 }, { x: 2.8, z: 6.0, r: 0.8 }, { x: 0, z: 5.8, r: 1.7 }, { x: -1.4, z: 5.5, r: 1.0 }, { x: 1.4, z: 5.5, r: 1.0 }];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const k = clamp01(v); return k * k * (3 - 2 * k); };

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function resumeTexture(p) {
  return canvasTexture(512, 724, (g) => {
    const text = (s, x, y, size, fill = '#1d2030', weight = 400) => { g.fillStyle = fill; g.font = `${weight} ${size}px ${SANS}`; g.fillText(s, x, y); };
    const rule = (y) => { g.fillStyle = '#c9ccd6'; g.fillRect(40, y, 432, 2); };
    const bars = (x, y, w, n) => { g.fillStyle = '#b9bdc9'; for (let i = 0; i < n; i++) g.fillRect(x, y + i * 18, w * (1 - ((i * 29) % 31) / 100), 7); };
    g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, 512, 724);
    text(p.name, 40, 76, 42, '#15172a', 700);
    text(p.job, 40, 108, 21, '#55596b');
    text('hello@example.com', 40, 136, 17, '#55596b');
    rule(156);
    text('EDUCATION', 40, 194, 19, p.accent, 700);
    text('Your degree', 40, 224, 19, '#1d2030', 700);
    text('Your university, 2023 - 2027', 40, 248, 16, '#55596b');
    rule(272);
    text('SKILLS', 40, 310, 19, p.accent, 700);
    text(p.skills.join('  ·  '), 40, 340, 19);
    rule(364);
    text('PROJECTS', 40, 402, 19, p.accent, 700);
    p.projects.forEach(([title, about], i) => {
      text(title, 40, 436 + i * 108, 20, '#1d2030', 700);
      text(about, 40, 460 + i * 108, 16, '#55596b');
      bars(40, 476 + i * 108, 430, 2);
    });
    bars(40, 660, 430, 2);
  });
}

// What the laptop shows: the three steps of building a site, over and over, a new design each time.
function builder(samples) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
  const g = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const pages = samples.map((p) => pageTexture(p).image);
  const box = (x, y, w, h, fill, r = 10) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const text = (s, x, y, size, fill, weight = 600, align = 'left') => { g.fillStyle = fill; g.font = `${weight} ${size}px ${SANS}`; g.textAlign = align; g.fillText(s, x, y); g.textAlign = 'left'; };

  const paint = (at, k) => {
    const p = samples[k], step = at < 3.6 ? 0 : at < 6 ? 1 : 2;
    box(0, 0, 1024, 640, '#0d0d0e', 0);
    ['1  Resume', '2  Design', '3  Export'].forEach((label, i) => {
      box(24 + i * 330, 20, 316, 62, i === step ? ACCENT : i < step ? '#3a3a3c' : '#1b1b1d', 31);
      text(label, 182 + i * 330, 62, 31, i === step ? '#0d0d0e' : '#e6e6e4', 700, 'center');
    });

    if (step === 0) {
      if (at < 2.1) {
        g.setLineDash([16, 14]); g.lineWidth = 4; g.strokeStyle = '#ffffff60';
        g.beginPath(); g.roundRect(120, 140, 784, 440, 30); g.stroke(); g.setLineDash([]);
        text('Drop your resume', 512, 390, 66, '#f1f1ef', 700, 'center');
      } else {
        text('✓  resume.pdf', 60, 158, 40, ACCENT, 700);
        [['Name', p.name], ['Headline', p.headline], ['Skills', p.skills.join(', ')]].forEach(([label, value], i) => {
          const y = 190 + i * 140;
          text(label, 60, y + 28, 27, '#9b9b99', 500);
          box(60, y + 42, 904, 80, '#1d1d20', 16);
          const typed = value.slice(0, Math.max(0, Math.floor((at - 2.1 - i * 0.35) * 45)));
          text(typed + (typed.length && typed.length < value.length ? '|' : ''), 86, y + 96, 40, '#f4f4f2');
        });
      }
    } else if (step === 1) {
      // the ring hops along the designs and settles on the one for this build
      const hop = Math.min(k + samples.length, Math.floor((at - 3.6) / 1.6 * (k + samples.length + 1))) % samples.length;
      samples.forEach((s, i) => {
        const x = 40 + (i % 3) * 324, y = 110 + Math.floor(i / 3) * 262;
        if (i === hop) box(x - 7, y - 7, 310, 250, ACCENT, 20);
        g.save(); g.beginPath(); g.roundRect(x, y, 296, 236, 14); g.clip();
        g.drawImage(pages[i], 0, 0, 768, 612, x, y, 296, 236);
        box(x, y + 184, 296, 52, '#000000d9', 0);
        g.restore();
        text(s.title, x + 148, y + 221, 32, '#ffffff', 700, 'center');
      });
    } else {
      // the site arrives band by band, then is exported
      const scroll = ease((at - 7) / 1.4) * 150;
      for (let band = 0; band < 6; band++) {
        const shown = ease((at - 6 - band * 0.13) / 0.45);
        if (!shown) continue;
        g.globalAlpha = shown;
        g.drawImage(pages[k], 0, scroll + band * 69, 768, 69, 0, 100 + band * 92 + (1 - shown) * 60, 1024, 92);
        g.globalAlpha = 1;
      }
      const done = at > 8.3, press = at > 8 && at < 8.3 ? 6 : 0;
      box(640 + press, 520 + press, 344 - press * 2, 90 - press * 2, done ? '#f4f4f2' : ACCENT, 45);
      text(done ? '✓  Exported' : 'Export site', 812, 578, 38, '#0d0d0e', 700, 'center');
    }
    texture.needsUpdate = true;
  };
  paint(8.6, 0);
  return { texture, paint };
}

function laptop(screenTexture, fade) {
  const group = new THREE.Group();
  const metal = fade(new THREE.MeshPhysicalMaterial({ color: 0x8f96a6, metalness: 0.95, roughness: 0.34, clearcoat: 0.4, envMapIntensity: 1.25 }));
  const black = fade(new THREE.MeshPhysicalMaterial({ color: 0x07080c, metalness: 0.2, roughness: 0.12, clearcoat: 1, envMapIntensity: 1.1 }));
  const keycap = fade(new THREE.MeshStandardMaterial({ color: 0x15171e, metalness: 0.3, roughness: 0.55 }));
  const mesh = (geo, material, x, y, z, parent = group) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  mesh(new RoundedBoxGeometry(3, 0.11, 2.05, 4, 0.05), metal, 0, 0.055, 0);
  mesh(new THREE.BoxGeometry(2.72, 0.006, 1.02), black, 0, 0.112, -0.33);
  const keys = new THREE.InstancedMesh(new RoundedBoxGeometry(0.158, 0.035, 0.15, 2, 0.016), keycap, 66);
  const dummy = new THREE.Object3D();
  let n = 0;
  const key = (x, z, wide = 1) => { dummy.position.set(x, 0.128, z); dummy.scale.set(wide, 1, 1); dummy.updateMatrix(); keys.setMatrixAt(n++, dummy.matrix); };
  for (let row = 0; row < 4; row++) for (let col = 0; col < 14; col++) key(-1.209 + col * 0.186, -0.73 + row * 0.18);
  for (let col = 0; col < 3; col++) key(-1.209 + col * 0.186, -0.01);
  key(-0.09, -0.01, 5.6);
  for (let col = 0; col < 3; col++) key(0.66 + col * 0.186, -0.01);
  keys.count = n;
  group.add(keys);
  mesh(new RoundedBoxGeometry(1.1, 0.008, 0.66, 2, 0.003), fade(new THREE.MeshStandardMaterial({ color: 0x737a8a, metalness: 0.85, roughness: 0.2 })), 0, 0.113, 0.6);
  mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 16).rotateZ(Math.PI / 2), black, 0, 0.11, -1.0);
  const lid = new THREE.Group();
  lid.position.set(0, 0.12, -1.0);
  lid.rotation.x = -0.3;
  group.add(lid);
  mesh(new RoundedBoxGeometry(3, 1.98, 0.07, 4, 0.03), metal, 0, 0.99, -0.02, lid);
  mesh(new THREE.PlaneGeometry(2.93, 1.91), black, 0, 0.99, 0.017, lid);
  const glass = fade(new THREE.MeshBasicMaterial({ map: screenTexture, color: new THREE.Color(0.95, 0.95, 0.95) }));
  glass.defines = { ACCENT_SCREEN: '' };
  mesh(new THREE.PlaneGeometry(2.8, 1.75), glass, 0, 0.995, 0.019, lid);
  return group;
}

export function buildStudio(parent, { portfolios, fade, stone }) {
  const samples = portfolios.filter((p) => !p.soon);
  const root = new THREE.Group();   // all of it together, so it can come up out of the floor at the very end
  parent.add(root);
  const chrome = fade(new THREE.MeshPhysicalMaterial({ color: 0xd9dcec, metalness: 1, roughness: 0.16, iridescence: 0.55, iridescenceIOR: 1.6, iridescenceThicknessRange: [160, 620], envMapIntensity: 2 }));
  const slab = fade(new THREE.MeshStandardMaterial({ map: stone.map, normalMap: stone.normalMap, roughnessMap: stone.roughnessMap, color: 0x4a505e, roughness: 0.9, metalness: 0.1 }));
  // a flat lit picture that keeps its orange
  const picture = (map, extra) => {
    const material = fade(new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.86, 0.86, 0.86), side: THREE.DoubleSide, ...extra }));
    material.defines = { ACCENT_SCREEN: '' };
    return material;
  };
  const label = (words) => {
    const map = canvasTexture(512, 96, (g) => { g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 66px ${SANS}`; g.fillText(words, 256, 66); });
    return new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), fade(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })));
  };

  /* ---------- the laptop, on its own step of stone ---------- */
  const screen = builder(samples);
  const desk = new THREE.Group();
  const step = new THREE.Mesh(new RoundedBoxGeometry(3.5, 0.3, 2.4, 3, 0.07), slab);
  step.position.y = 0.13;
  const machine = laptop(screen.texture, fade);
  machine.position.y = 0.285;
  desk.add(step, machine);
  root.add(desk);

  /* ---------- going in: your resume. coming out: your site ---------- */
  const plinth = () => { const m = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.2, 0.8, 3, 0.05), slab); m.position.y = 0.09; return m; };
  const inbox = new THREE.Group(), outbox = new THREE.Group();
  const inName = label('Your resume'), outName = label('Your site');
  inName.position.y = 2.22; outName.position.y = 2.22;
  inbox.add(plinth(), inName); outbox.add(plinth(), outName);
  root.add(inbox, outbox);

  // one copy stays on its stand, another flies into the laptop
  const page = new THREE.PlaneGeometry(1.2, 1.7), paged = picture(resumeTexture(samples[0]));
  paged.defines.NO_GLOW = '';   // plain paper: no haze round it (its label keeps the glow)
  const original = new THREE.Mesh(page, paged), resume = new THREE.Mesh(page, paged);
  paged.color.setScalar(0.34);   // paper, not a lamp: the film grade blows white out
  original.position.set(0, 1.12, 0);
  original.rotation.set(-0.16, 0.22, 0);
  inbox.add(original);
  root.add(resume);

  const files = ['index.html', 'style.css', 'motion.js'].map((name, f) => {
    const map = canvasTexture(320, 420, (g) => {
      g.fillStyle = '#17171a'; g.fillRect(0, 0, 320, 420);
      g.fillStyle = ACCENT; g.fillRect(0, 0, 320, 14);
      for (let i = 0; i < 11; i++) { g.fillStyle = i % 4 === f ? ACCENT : '#77777d'; g.fillRect(34 + (i % 3) * 22, 56 + i * 24, 90 + ((i * 67 + f * 41) % 150), 9); }
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 50px ${SANS}`; g.fillText(name, 160, 384);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.0), picture(map));
    root.add(m);
    return m;
  });

  /* ---------- the resumes: some adrift on the water, two on their way up the tree ---------- */
  const sheetGeo = new THREE.PlaneGeometry(0.82, 1.16, 10, 14);
  const pos = sheetGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.07 * (pos.getX(i) / 0.41) ** 4 + 0.05 * Math.max(0, -pos.getY(i) / 0.58) ** 3);
  sheetGeo.computeVertexNormals();
  const paper = fade(new THREE.MeshStandardMaterial({ map: resumeTexture(samples[1]), color: 0x8b8d96, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.25 }));
  const sheet = () => { const m = new THREE.Mesh(sheetGeo, paper); root.add(m); return m; };
  const afloat = [[-5.4, 6.3, 0.5], [-2.3, 7.1, -0.35], [2.6, 7.0, 0.8], [5.6, 6.0, -0.6], [-6.6, 1.4, 1.9]].map(([x, z, turn]) => {
    const m = sheet();
    m.position.set(x, 0.035, z);
    m.rotation.set(-Math.PI / 2, 0, turn);
    m.scale.setScalar(0.85);
    return { m, turn };
  });
  const rising = [0, 1].map(sheet);

  /* ---------- paired wires, like the ones up top, running out from the trunk to each ---------- */
  const live = fade(new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8b6bff).multiplyScalar(1.5) }));
  const pair = (group, x, z) => {
    const a = Math.atan2(x, z), far = Math.hypot(x, z);
    const out = (r, y, bend = 0) => new THREE.Vector3(Math.sin(a + bend) * r, y, Math.cos(a + bend) * r);
    const path = new THREE.CatmullRomCurve3([out(0.8, 1.35), out(1.5, 0.5, 0.06), out(far * 0.62, 0.09, -0.09), out(far - 0.55, 0.14)]);
    const frames = path.computeFrenetFrames(90);
    [chrome, live].forEach((material, strand) => {
      const points = Array.from({ length: 91 }, (_, i) => {
        const turn = (i / 90) * far * 5 + strand * Math.PI, r = 0.05;
        return path.getPointAt(i / 90).addScaledVector(frames.normals[i], Math.cos(turn) * r).addScaledVector(frames.binormals[i], Math.sin(turn) * r);
      });
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 150, strand ? 0.011 : 0.022, 6), material));
    });
  };
  const wiring = {};
  for (const [name, layout] of Object.entries(LAYOUTS)) {
    wiring[name] = new THREE.Group();
    pair(wiring[name], layout.laptop[0], layout.laptop[1]);   // only the laptop is wired to the tree
    root.add(wiring[name]);
  }

  let current = null, layout = null;
  function arrange(name) {
    if (name === current) return;
    current = name;
    layout = LAYOUTS[name];
    for (const [group, [x, z, size]] of [[inbox, layout.resume], [outbox, layout.files], [desk, layout.laptop]]) {
      group.position.set(x, 0, z);
      group.scale.setScalar(size);
    }
    for (const key of Object.keys(wiring)) wiring[key].visible = key === name;
  }
  arrange('wide');

  // the middle of the laptop's screen, where things go in and come out
  const mouth = new THREE.Vector3(), home = new THREE.Vector3();
  let clock = 0, since = 1;

  return {
    // aspect: of the window; stage: 0 kept under the floor, 1 standing on it; a build starts as it arrives
    update(dt, t, aspect, stage) {
      root.visible = stage > 0.001;
      root.position.y = (stage - 1) * 6;
      arrange(aspect < 1.1 ? 'narrow' : 'wide');
      clock = stage > 0.9 ? clock + dt : 0;
      // with motion turned down time stands still: hold the finished site
      const at = t ? clock % CYCLE : 8.6, k = t ? Math.floor(clock / CYCLE) % samples.length : 0;
      if ((since += dt) > 0.08) { since = 0; screen.paint(at, k); }

      const [lx, lz, ls] = layout.laptop;
      mouth.set(lx, 1.36 * ls, lz - 1.25 * ls);

      // a copy of the resume lifts off its stand and goes into the screen
      const [rx, rz, rs] = layout.resume, go = ease((at - 0.9) / 1.2);
      home.set(rx, 1.12 * rs, rz + 0.02);
      resume.position.lerpVectors(home, mouth, go);
      resume.position.y += Math.sin(Math.PI * go) * 0.7;
      resume.scale.setScalar(rs * (1 - go * 0.9));
      resume.rotation.set(-0.16, 0.22 * (1 - go), Math.sin(Math.PI * go) * -0.25);
      resume.visible = go < 1 && go > 0;

      // the exported files come out and stay until the next export replaces them
      const [fx, fz, fs] = layout.files, made = clock >= CYCLE || at > 8.3 || !t;
      files.forEach((m, f) => {
        const out = at > 8.3 && t ? ease((at - 8.3 - f * 0.18) / 0.9) : 1;
        home.set(fx + (f - 1) * 0.66 * fs, (1 + (f === 1 ? 0.42 : 0) + Math.sin(t * 1.4 + f) * 0.04) * fs, fz + f * 0.04);
        m.position.lerpVectors(mouth, home, out);
        m.position.y += Math.sin(Math.PI * out) * 0.6;
        m.rotation.set(-0.16, -0.2, (1 - f) * 0.16);
        m.scale.setScalar(fs * Math.max(0.001, out));
        m.visible = made && out > 0.01;
      });
      outName.visible = made;

      afloat.forEach(({ m, turn }, i) => {
        m.position.y = 0.04 + Math.sin(t * 0.8 + i * 2) * 0.012;
        m.rotation.z = turn + Math.sin(t * 0.21 + i) * 0.12;
      });
      rising.forEach((m, n) => {
        const f = (t * 0.075 + n * 0.5) % 1, a = n * Math.PI + 1.2 + f * 2.4;
        m.position.set(Math.sin(a) * (2.6 - f * 1.3), 0.5 + f * 4.2, Math.cos(a) * (2.6 - f * 1.3));
        m.rotation.set(-0.25 + Math.sin(t + n) * 0.15, a * 0.35, Math.sin(t * 0.7 + n * 2) * 0.2);
        m.scale.setScalar(0.8 * Math.sin(Math.PI * Math.min(1, f * 1.02)));   // lifts off the water and is taken into the tree
      });
    },
  };
}
