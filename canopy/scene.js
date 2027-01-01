// The camera, the scroll motion, and the journey: emblem, tree with screens, emblem.
import * as THREE from 'three';
import { buildTree } from './tree.js?v=2';
import { buildParticles } from './particles.js';
import { buildWordmark } from './wordmark.js';
import { buildDrips } from './drips.js';
import { buildBasement } from './basement.js?v=3';
import { buildScreens, WIDTH } from './screens.js';
import { backdrop, createPipeline } from './post.js?v=2';

const STEP = 1.32;     // turn between neighbouring screens (radians)
const GAP = 3.1;       // how far the tree climbs from one screen to the next
const DROP = 2.5;      // drop between neighbouring screens
const FLOOR = 2.6;     // how far below the eye the basement floor comes to rest
const RADIUS = 2.75;
const SMOOTH = 0.24;   // seconds the view takes to catch up with the scroll: higher is floatier
const TOP = 5;         // fastest it travels, so a long jump still reads as travel
const FOV = 40;
const LEAD = 3.1;      // scroll distance between an emblem and the nearest screen
const MOTES = -1.2;    // a stop where the tree is still only light, just before the wood fills in
const SHORT = 1.1;     // how far short of the end the view holds on the bare tree and basement

// Black, white and grey: every standard material is drained at source, so only what is
// coloured on purpose (the cables and the particles) can carry the orange
THREE.ShaderChunk.opaque_fragment += `
#ifdef ACCENT_SCREEN
  // a design's screen: greys stay grey, whatever it had picked out in colour turns orange
  float top = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
  float spread = top - min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b));
  float picked = smoothstep(0.25, 0.6, spread / max(top, 0.001)) * smoothstep(0.02, 0.1, spread);
  gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), vec3(1.0, 0.1, 0.037) * top, picked);
#elif !defined(KEEP_COLOUR)
  gl_FragColor.rgb = vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
#endif
#ifdef NO_GLOW
  gl_FragColor.a = -4.0;   // a mark for the film pass: keep this surface's light out of the haze
#endif`;

// A dark studio with a few coloured lamps: this is what the oily bark and glass reflect
function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x04060b);
  const lamp = (hex, k, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  lamp(0xdfe6ff, 1.1, 9, 5, 0, 3, 11);
  lamp(0x4fe0c0, 3.5, 6, 3, -8, 6, 2);
  lamp(0x8a4dff, 2.8, 5, 7, -7, -5, 4);
  lamp(0xbcd4ff, 7, 3, 9, 8, 4, 3);
  lamp(0xff6fbe, 1.6, 2, 6, 7, -3, -6);
  lamp(0xffffff, 2.5, 10, 1, 0, 9, 5);
  lamp(0x2b6cff, 2, 8, 8, 0, -2, -10);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return texture;
}

export function createScene(canvas, { portfolios, fast, still, onFocus, onSelect, onScroll }) {
  const N = portfolios.length;
  const START = -LEAD, END = N - 1 + LEAD, VIEW = END - SHORT;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  // Fast draws no more pixels than it can move: cost here is all pixels, so a big window gets a softer picture
  // the basement is the heavy part, so it gets fewer; `trim` is what the frame rate has taken off since
  let deep = false, trim = 1;
  const sharpest = () => (fast ? Math.max(0.55, Math.min(devicePixelRatio, 1.5, Math.sqrt((deep ? 0.65e6 : 0.93e6) / (innerWidth * innerHeight)))) : Math.min(devicePixelRatio, 1.6));
  const fitted = () => Math.max(Math.min(0.55, sharpest()), sharpest() * trim);
  let ratio = sharpest();
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.fog = new THREE.FogExp2(0x060a10, 0);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  const light = (hex, k, x, y, z) => {
    const l = new THREE.DirectionalLight(hex, k);
    l.position.set(x, y, z); l.layers.enableAll(); scene.add(l);
  };
  light(0xbfd2ff, 1.6, 5, 4, 3);
  light(0x9a5cff, 1.4, -5, -3, 2);
  light(0x55e8c4, 1.0, -3, 5, -4);

  const time = { value: 0 };
  const sky = backdrop(time);
  scene.add(sky.mesh);
  const tree = buildTree(scene, { detail: !fast, time, top: 0.9 * GAP, bottom: -END * GAP - FLOOR - 0.5 });
  const basement = buildBasement(scene, { detail: !fast, time, wood: tree.wood, portfolios });
  const motes = fast ? 17000 : 27000;
  const wordmark = buildWordmark(scene, { count: motes, targets: tree.sample(motes), time });
  const drips = buildDrips(scene, tree.anchors, basement.hits);
  const dust = buildParticles(scene, { count: fast ? 3200 : 6500, time });
  const pipeline = createPipeline(renderer, scene, camera, { time, samples: fast ? 0 : 4, light: fast });
  const screens = buildScreens(portfolios, { time, behind: pipeline.behind, resolution: pipeline.resolution });
  screens.forEach((s) => scene.add(s.group));

  /* ---------- scroll: a critically damped spring chasing a target ---------- */
  let target = START, value = START, velocity = 0, speed = 0, idle = 1, focus = -1, heading = 1;
  const clamp = THREE.MathUtils.clamp;
  const stops = [START, MOTES, ...portfolios.map((_, i) => i), VIEW, END];
  // where an idle scroll comes to rest: the nearest screen, or onwards across the gap to an emblem
  const rest = (t) => {
    if (t < 0) return heading > 0
      ? (t > MOTES + 0.15 ? 0 : t > START + 0.15 ? MOTES : START)
      : (t < MOTES - 0.15 ? START : t < -0.15 ? MOTES : 0);
    if (t > N - 1) return heading > 0
      ? (t > VIEW + 0.15 ? END : t > N - 0.85 ? VIEW : N - 1)
      : (t < VIEW - 0.15 ? N - 1 : t < END - 0.15 ? VIEW : END);
    return Math.round(t);
  };

  /* ---------- pointer ---------- */
  const pointer = new THREE.Vector2(9, 9), smooth = new THREE.Vector2(), ray = new THREE.Raycaster();
  ray.layers.set(1);
  let hovered = -1, below = 0;
  // where a screen sits on the page and what it shows, so a window can grow out of it
  const corner = new THREE.Vector3();
  const onPage = (mesh) => {
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox, r = canvas.getBoundingClientRect(), xs = [], ys = [];
    mesh.updateWorldMatrix(true, false);
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) {
      corner.set(x, y, max.z).applyMatrix4(mesh.matrixWorld).project(camera);
      xs.push(r.left + (corner.x + 1) / 2 * r.width); ys.push(r.top + (1 - corner.y) / 2 * r.height);
    }
    return {
      rect: { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) },
      image: (mesh.material.uniforms?.uPage.value ?? mesh.material.map)?.image,
    };
  };
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(screens.filter((s) => s.group.visible).map((s) => s.front), false)[0];
    hovered = hit ? hit.object.userData.screen : -1;
    canvas.style.cursor = hit ? 'pointer' : 'default';
  };
  let down = null;
  canvas.addEventListener('pointermove', pick);
  canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    pick(e);
    if (hovered >= 0) onSelect(hovered, hovered === focus && Math.abs(hovered - value) < 0.4, onPage(screens[hovered].front));
  });
  addEventListener('pointerleave', () => { pointer.set(9, 9); hovered = -1; });

  /* ---------- size ---------- */
  let distance = 10;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    pipeline.setSize(w, h);
    camera.aspect = w / h;
    if (w > 860) camera.clearViewOffset(); else camera.setViewOffset(w, h, 0, h * 0.11, w, h);   // phones: lift above the text
    camera.updateProjectionMatrix();
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    distance = RADIUS + Math.max(7.7, (WIDTH * 1.1) / (2 * tan * camera.aspect));
    dust.shared.uScale.value = (h * renderer.getPixelRatio()) / (2 * tan);
    dust.shared.uAspect.value = camera.aspect;
  }
  addEventListener('resize', () => sharpness(fitted()));
  resize();

  /* ---------- frame ---------- */
  let last = performance.now(), paused = false, average = 16, slowFor = 0, quickFor = 0, patience = 3, age = 0, raised = false, step = 0, wire = false;
  function frame(now) {
    if (paused) return;
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    average += (Math.min(now - last, 100) - average) * 0.05;
    last = now;
    if (!still) time.value += dt;
    idle += dt;
    // only once the hand has been still a while does it drift to rest
    if (idle > 0.8) target += (rest(target) - target) * Math.min(1, dt * (target < 0 || target > N - 1 ? 2.2 : 3.4));

    // a critically damped spring: it gathers speed, then settles without overshooting
    const before = value, omega = 2 / SMOOTH, x = omega * dt, decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const away = clamp(value - target, -TOP * SMOOTH, TOP * SMOOTH), pull = (speed + omega * away) * dt;
    speed = (speed - omega * pull) * decay;
    value = still ? target : value - away + (away + pull) * decay;
    if (dt > 0) velocity = still ? 0 : velocity + ((value - before) / dt - velocity) * Math.min(1, dt * 9);

    const nearest = clamp(Math.round(value), 0, N - 1);
    if (nearest !== focus) { focus = nearest; onFocus(focus); }

    smooth.lerp(pointer.x > 5 ? new THREE.Vector2() : pointer, Math.min(1, dt * 3));
    // at the end the eye steps back and looks down over the floor
    const down = THREE.MathUtils.smootherstep(value - N + 1, 0, LEAD);
    camera.position.set(smooth.x * 0.45, 0.15 + smooth.y * 0.3 + down * 4.3, distance + down * 4.2);
    camera.lookAt(smooth.x * 0.08, smooth.y * 0.05 - down * 2, 0);

    // the tree turns with the screens, but winds down and stands still before the floor appears
    const ease = clamp(value - (N - 2), 0, 1);
    const turn = -STEP * (value < N - 2 ? value : N - 2 + ease - (ease * ease) / 2);
    tree.update(value * GAP, turn);
    const startY = (value - START) * GAP, floorY = (value - END) * GAP - FLOOR;
    // the headline comes apart into the tree's shape, then the wood fills in from the crown down
    const morph = THREE.MathUtils.smoothstep(value, START + 0.1, -1.45);
    const filled = THREE.MathUtils.smoothstep(value, -0.95, -0.08);
    const solid = filled >= 1 ? -1000 : tree.crown + value * GAP + 0.3 - filled * 13;
    tree.solidFrom(solid);
    // on wide screens the mote tree steps to the right and leaves the rest to the words
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    if (w > 860) {
      const aside = Math.max(w / 2 - h * 0.41 - 24, 0) * morph * (1 - filled);
      camera.setViewOffset(w, h, -aside, 0, w, h);
    }
    wordmark.update({
      // the mote tree waits in view until the real one reaches it
      morph, band: morph * (1 - filled), travel: Math.max(value * GAP, -2.9), angle: turn, solid, camera, distance, pointer,
      pixelHeight: canvas.clientHeight * renderer.getPixelRatio(),
    });
    below = basement.update(floorY, THREE.MathUtils.smoothstep(value, N - 0.85, END - 0.35), dt, time.value, camera.aspect,
      THREE.MathUtils.smoothstep(value, VIEW + 0.05, END - 0.25));   // the laptop arrives on the last leg down
    scene.fog.density = 0.028 * below;
    dust.setFields([startY, 999], THREE.MathUtils.smoothstep(value, START + 0.05, START + 1.45));
    drips.update(still ? 0 : dt, value * GAP, turn, floorY, below);
    dust.tree.uTravel.value = value * GAP;
    dust.tree.uAngle.value = turn;
    dust.tree.uTop.value = (value + 1.6) * GAP;
    dust.tree.uBottom.value = floorY + 1.2;
    dust.shared.uSpeed.value = clamp(velocity, -5, 5);
    dust.shared.uMouse.value.copy(pointer);
    dust.shared.uBand.value = camera.aspect < 1 ? morph * (1 - filled) : 0;
    sky.uniforms.uScroll.value = value;
    sky.uniforms.uFloor.value = THREE.MathUtils.smoothstep(-value, 1.5, 3.4);
    const past = Math.max(-value, value - (N - 1));   // how far beyond the first or last screen
    onScroll(past < 1 ? 'work' : past < 2.5 ? 'between' : value < 0 ? 'start' : 'end', (value - START) / (END - START), value);
    pipeline.finish.uSpeed.value = velocity;
    pipeline.finish.uSoft.value = 0.18 * THREE.MathUtils.smoothstep(value, START + 0.1, -1.45);   // the solid word stays crisp

    screens.forEach((s, i) => {
      const d = i - value, far = Math.abs(d);
      const appear = THREE.MathUtils.smoothstep(value, -0.7, -0.05);   // screens grow out of the crown
      s.group.visible = far < 2.6 && appear > 0.01;
      if (!s.group.visible) return;
      const out = Math.min(far, 1), angle = d * STEP, r = RADIUS + 1.7 * out;
      const bob = Math.sin(time.value * 0.7 + i * 2) * 0.05;
      const hover = hovered === i ? 1 : 0;
      s.uniforms.uHover.value += (hover - s.uniforms.uHover.value) * Math.min(1, dt * 8);
      s.group.position.set(Math.sin(angle) * r - 0.22 * (1 - out), -d * DROP + bob, Math.cos(angle) * r);
      const lean = clamp(velocity, -3, 3);   // panes swing with the speed of the scroll
      s.group.rotation.set(-smooth.y * 0.05 + lean * 0.075, angle * 0.5 + smooth.x * 0.07 - 0.11 + lean * 0.035, bob * 0.12 - 0.012 - lean * 0.018);
      s.group.scale.setScalar((0.55 + 0.45 * appear) * (1 + s.uniforms.uHover.value * 0.025));
      s.uniforms.uGlitch.value = Math.min(1, THREE.MathUtils.smoothstep(far, 0.3, 1.1) + Math.abs(velocity) * 0.07);
      s.uniforms.uDim.value = Math.max(THREE.MathUtils.smoothstep(far, 0.7, 2.4), 1 - appear);
    });

    // out of focus only behind the opening word; it clears as the word turns into the tree
    pipeline.haze.uHaze.value = 1 - morph;

    // change resolution on the way into or out of the basement, with a gap so it cannot flicker
    const low = value > N - (deep ? 0.85 : 0.6);
    if (fast && low !== deep) { deep = low; sharpness(fitted()); }

    pipeline.render(dt);

    // Fast holds its frame rate by giving up sharpness; High gives up the extras first, and later
    age += dt;   // the stutter of the first seconds is loading, not the machine
    slowFor = age > 4 && average > (fast ? 24 : 30) ? slowFor + dt : 0;
    if (slowFor > (fast ? 1 : 2.5)) {
      slowFor = 0;
      if (raised) patience = Math.min(patience * 2, 40);   // it see-sawed: wait longer before trying again
      raised = false;
      if (!fast && step < 2) pipeline.lighten(++step);
      else if (ratio > 0.55) { step++; trim *= 0.87; sharpness(fitted()); }
    }
    // and take the sharpness back once the heavy part is behind
    quickFor = average < (fast ? 17.5 : 20) && trim < 1 ? quickFor + dt : 0;
    if (quickFor > patience) {
      quickFor = 0; raised = true; if (step > 2) step--;
      trim = Math.min(1, trim / 0.87); sharpness(fitted());
    }
  }
  function sharpness(next) { ratio = next; renderer.setPixelRatio(ratio); resize(); }
  // Draw everything once behind the loading screen. Otherwise the whole basement gets its shaders
  // built and textures sent to the graphics card the moment it first appears, and the page freezes.
  function warmUp() {
    const hidden = [], culled = [];
    basement.update(-FLOOR, 1, 1, 0, camera.aspect);
    drips.update(0, 0, 0, -FLOOR, 1);
    scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    });
    camera.position.set(0, 4.45, distance + 4.2);
    camera.lookAt(0, -2, 0);
    // building shaders and sending textures costs the same at any size, so draw it tiny
    const full = ratio;
    sharpness(0.25);
    pipeline.render(0.016);
    sharpness(full);
    hidden.forEach((o) => (o.visible = false));
    culled.forEach((o) => (o.frustumCulled = true));
    last = performance.now();
  }
  // the second, lacquer layer of shine is worked out per pixel: Fast goes without it
  if (fast) scene.traverse((o) => { if (o.material?.isMeshPhysicalMaterial) o.material.clearcoat = 0; });
  warmUp();
  renderer.setAnimationLoop(frame);

  let held = false;
  return {
    scroll(delta) {
      if (held && idle < 0.25) { idle = 0; return; }   // the same gesture, still running
      held = false;
      if (delta) heading = Math.sign(delta);
      if (target < 0 || target > N - 1) delta *= 1.5;   // the stretches without screens pass a little quicker
      const next = clamp(target + delta, START, END);
      const gate = (delta > 0 ? [MOTES, VIEW] : [VIEW, MOTES]).find((g) => Math.abs(g - target) > 0.05 && (g - target) * (g - next) <= 0);
      held = gate !== undefined;
      target = held ? gate : next;
      idle = 0;
    },
    // hold the journey at one point, for checking it frame by frame
    seek(v) { target = value = v; velocity = speed = 0; idle = -1e9; },
    step(n) {
      const here = stops.reduce((best, s, k) => (Math.abs(s - target) < Math.abs(stops[best] - target) ? k : best), 0);
      target = stops[clamp(here + n, 0, stops.length - 1)];
      heading = n; idle = 1;
    },
    // i: a screen; below 0 the start, past the last the end
    goTo(i, instant) {
      const next = i === 'about' ? MOTES : i < 0 ? START : i >= N ? END : i;
      heading = Math.sign(next - target) || heading;
      target = next;
      idle = 1;
      if (instant) { value = still ? target : Math.max(START, target - 1.4); velocity = speed = 0; }
    },
    setPaused(v) { paused = v; last = performance.now(); },
    origin: (i) => onPage(screens[i].front),
    toggleWireframe() {
      wire = !wire;
      scene.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.wireframe = wire; });
      return wire;
    },
    stats: () => ({ programs: renderer.info.programs.length, textures: renderer.info.memory.textures, fps: Math.round(1000 / average), pixelRatio: +ratio.toFixed(2), lightened: step, fast, focus, value: +value.toFixed(2), ...basement.counts }),
  };
}
