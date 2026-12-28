// Hexagonal confetti: clusters drifting round the tree, flowing fields under the
// start and end emblems, and large soft bokeh discs. All movement happens on the GPU.
import * as THREE from 'three';

const PALETTE = [0xc98bd9, 0x8f7ae0, 0x6d9fe0, 0x7fd6c8, 0xd9c47a, 0xe58fb0, 0x9fb48a, 0x5c5f8f];
const FIELD = [0xe9e2ff, 0xb9aee0, 0x8d88b5, 0xa8a54c, 0xd2b45c, 0x565a34, 0x2a2b33];
export const SPAN = 14;   // clusters repeat over this height

let seed = 23;
const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;

function geometry(count, fill) {
  const home = new Float32Array(count * 3), offset = new Float32Array(count * 3), colour = new Float32Array(count * 3), extra = new Float32Array(count * 2);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const p = fill(i);
    home.set(p.home, i * 3); offset.set(p.offset, i * 3);
    c.set(p.colour).multiplyScalar(p.light).toArray(colour, i * 3);
    extra.set([p.size, rand()], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(home, 3));
  geo.setAttribute('aOffset', new THREE.BufferAttribute(offset, 3));
  geo.setAttribute('aColour', new THREE.BufferAttribute(colour, 3));
  geo.setAttribute('aExtra', new THREE.BufferAttribute(extra, 2));   // size, random
  return geo;
}

const HEAD = /* glsl */ `
  varying float vAccent;
  attribute vec3 aOffset, aColour; attribute vec2 aExtra;
  uniform float uTime, uSpeed, uScale, uAspect, uBand; uniform vec2 uMouse;
  varying vec3 vColour; varying float vSpin;
`;
// push chips away from the pointer, then size them for the distance
const TAIL = /* glsl */ `
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * view;
  vec2 away = (clip.xy / clip.w - uMouse) * vec2(uAspect, 1.0);
  float push = smoothstep(0.34, 0.0, length(away));
  view.xy += normalize(away + 0.0001) * push * (0.35 + aExtra.y * 0.5);
  gl_Position = projectionMatrix * view;
  // on upright screens the words sit above and below the tree: chips there drop out, a few at a time
  float high = gl_Position.y / gl_Position.w;
  if (uBand * max(smoothstep(0.36, 0.48, high), smoothstep(0.24, 0.38, -high)) > fract(aExtra.y * 7.31)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vAccent = step(0.93, fract(aExtra.y * 13.7));
  vColour = aColour * (0.75 + 0.45 * sin(uTime * 2.0 * aExtra.y + aExtra.y * 60.0));
  vSpin = uTime * (aExtra.y - 0.5) * 3.0 + aExtra.y * 6.28;
`;
const CHIP = /* glsl */ `
  varying vec3 vColour; varying float vSpin, vAccent;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float s = sin(vSpin), c = cos(vSpin);
    q = abs(mat2(c, -s, s, c) * q);
    float hex = max(q.x * 0.866 + q.y * 0.5, q.y);
    if (hex > 0.42) discard;
    float bevel = 0.7 + 0.6 * (0.5 - gl_PointCoord.y) + smoothstep(0.3, 0.42, hex) * 0.35;
    float lit = max(vColour.r, max(vColour.g, vColour.b));
    gl_FragColor = vec4(mix(vec3(lit), vec3(1.0, 0.1, 0.037) * lit * 1.3, vAccent) * bevel, 1.0);
  }`;
const BOKEH = /* glsl */ `
  varying vec3 vColour; varying float vSpin, vAccent;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float disc = smoothstep(1.0, 0.86, r) * (0.55 + 0.45 * smoothstep(0.55, 0.95, r));
    float lit = max(vColour.r, max(vColour.g, vColour.b));
    gl_FragColor = vec4(mix(vec3(lit) * 0.22, vec3(1.0, 0.1, 0.037) * lit * 0.3, vAccent) * disc, 1.0);
  }`;

export function buildParticles(scene, { count, time }) {
  const shared = {
    uTime: time, uSpeed: { value: 0 }, uBand: { value: 0 }, uScale: { value: 600 }, uMouse: { value: new THREE.Vector2(9, 9) }, uAspect: { value: 1.6 },
  };
  const points = (geo, uniforms, vertexShader, fragmentShader, extra) => {
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader: HEAD + vertexShader, fragmentShader, ...extra }));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };

  /* ---------- three ribbons that pour down round the tree ---------- */
  const tree = { uTravel: { value: 0 }, uAngle: { value: 0 }, uTop: { value: 0 }, uBottom: { value: 0 } };
  points(geometry(count, (i) => {
    const lane = i % 3, loose = i % 9 === 0, k = loose ? 0.55 : 0.17;
    return {
      home: [lane * 2.094, 1.45 + lane * 0.55, rand()],   // angle, radius, place along the fall
      offset: [gauss() * k, gauss() * k * 2.2, gauss() * k],
      colour: PALETTE[[0, 1, 2, 1, 4, 0, 5, 2][(lane * 2 + Math.floor(rand(0, 3))) % 8]], light: rand(0.55, 1.35),
      size: rand(0.024, 0.066) * (loose ? 0.65 : 1),
    };
  }), tree, /* glsl */ `
    uniform float uTravel, uAngle, uTop, uBottom;
    void main() {
      float s = fract(position.z + uTime * (0.028 + aExtra.y * 0.006) - uTravel / ${SPAN.toFixed(1)});
      float y = ${(SPAN / 2).toFixed(1)} - s * ${SPAN.toFixed(1)};
      float along = y - uTravel;
      float a = position.x + along * 0.5 + uAngle;
      float r = position.y + sin(along * 0.7 + position.x) * 0.22;
      vec3 p = vec3(sin(a) * r, y, cos(a) * r) + aOffset;
      p += 0.05 * vec3(sin(uTime + aExtra.y * 40.0), 0.0, cos(uTime * 0.8 + aExtra.y * 23.0));
      p.y -= uSpeed * aExtra.y * 0.3;
      ${TAIL}
      float within = smoothstep(uTop + 1.0, uTop - 1.0, p.y) * smoothstep(uBottom - 1.0, uBottom + 1.0, p.y);
      gl_PointSize = aExtra.x * uScale / -view.z * within;
    }`, CHIP);

  /* ---------- a flowing field under each emblem ---------- */
  const fieldGeo = geometry(Math.round(count * 1.9), (i) => {
    const arm = i % 7, along = rand();
    // chips gather along spiral ribbons, with a loose scatter between them
    const loose = i % 4 === 0;
    const r = 0.9 + Math.pow(along, 0.8) * 9;
    const a = loose ? rand(0, 6.28) : arm * 0.9 + along * 4.2 + gauss() * 0.22;
    const falling = i % 9 === 1;   // a thin stream pouring past the emblem into the field
    const tint = loose ? Math.floor(rand(2, 7)) : (arm % 2 ? Math.floor(rand(0, 3)) : Math.floor(rand(3, 6)));
    return {
      home: [a, r + gauss() * 0.3, gauss() * (loose ? 1.4 : 0.22)],   // angle, radius, lift
      offset: [falling ? 1 : 0, rand(), 0], colour: FIELD[tint], light: rand(0.3, 1.05),
      size: rand(0.018, 0.058) * (loose || falling ? 0.75 : 1),
    };
  });
  const FIELD_VERTEX = /* glsl */ `
    uniform float uAnchor, uLeave;
    void main() {
      float r = position.y * mix(1.0, 0.16, uLeave);
      float a = position.x + uTime * (0.22 / (0.6 + position.y * 0.35)) + uLeave * 2.6;
      float swell = sin(r * 1.5 - uTime * 0.9 + a * 2.0) * 0.28 + sin(a * 3.0 + uTime * 0.4) * 0.16;
      vec3 p = vec3(sin(a) * r, uAnchor + position.z + swell, cos(a) * r * 0.72);
      p.y += sin(uTime * 0.7 + aExtra.y * 30.0) * 0.07 - uSpeed * aExtra.y * 0.3;
      if (aOffset.x > 0.5) {
        float s = fract(aOffset.y + uTime * 0.045);
        float w = 1.15 + s * s * 2.2 + position.z * 0.5;
        float b = position.x + s * 5.0;
        p = vec3(sin(b) * w, uAnchor + 7.0 - s * 7.0, cos(b) * w * 0.6 - 0.8);
      }
      p.y -= uLeave * uLeave * (1.0 + aExtra.y * 3.5);
      ${TAIL}
      gl_PointSize = aExtra.x * uScale / -view.z * (1.0 - smoothstep(0.3 + aExtra.y * 0.3, 0.95, uLeave));
    }`;
  const bokehGeo = geometry(26, () => ({
    home: [rand(-8, 8), rand(-3.6, 3.4), rand(-4, 4)], offset: [0, 0, 0],
    colour: FIELD[Math.floor(rand(0, 5))], light: rand(0.2, 0.7), size: rand(0.07, 0.34),
  }));
  const BOKEH_VERTEX = /* glsl */ `
    uniform float uAnchor, uLeave;
    void main() {
      vec3 p = position + vec3(sin(uTime * 0.2 + aExtra.y * 20.0) * 0.4, uAnchor + 2.9 + cos(uTime * 0.17 + aExtra.y * 33.0) * 0.35, 0.0);
      ${TAIL}
      gl_PointSize = aExtra.x * uScale / -view.z * (1.0 - uLeave);
    }`;
  const fields = [0, 1].map(() => {
    const anchor = { uAnchor: { value: -99 }, uLeave: { value: 0 } };
    return {
      anchor: anchor.uAnchor,
      leave: anchor.uLeave,
      meshes: [
        points(fieldGeo, anchor, FIELD_VERTEX, CHIP),
        points(bokehGeo, anchor, BOKEH_VERTEX, BOKEH, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      ],
    };
  });

  return {
    shared, tree,
    // y: where each emblem sits; its field lies just below
    setFields(ys, leave) {
      fields.forEach((f, i) => {
        f.anchor.value = ys[i] - 2.9;
        f.leave.value = leave;
        f.meshes.forEach((m) => (m.visible = Math.abs(ys[i]) < 11));
      });
    },
  };
}
