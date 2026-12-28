// The opening: the Devfolio wordmark, solid, which breaks into motes of light that gather into the tree.
import * as THREE from 'three';

// one long line across a wide screen, two shorter ones on an upright screen
const WIDE = { lines: ['Devfolio'], cw: 2048 };
const TALL = { lines: ['Dev', 'folio'], cw: 1200 };
// a high-contrast italic serif, leant a little further for movement
const SLANT = 0.12;
const font = (size) => `italic 700 ${size}px "Boska", "Playfair Display", Georgia, serif`;

// when each part of the word lets go, left to right with a ragged edge; the solid letters
// and the motes share this, so one turns into the other exactly where it breaks
const FRAY = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float letsGo(vec2 p) { return 0.03 + clamp(p.x + 0.5, 0.0, 1.0) * 0.22 + (noise(p * 26.0) * 0.65 + noise(p * 90.0) * 0.35) * 0.18; }`;

// draws the word once, and hands back both the picture and points spread over its letters
function lettering(count, rand, { lines, cw }) {
  const c = document.createElement('canvas');
  let g = c.getContext('2d', { willReadFrequently: true });
  g.font = font(400);
  // how far each line really reaches once it is slanted, at the measuring size
  const boxes = lines.map((line) => {
    const m = g.measureText(line);
    const up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
    const left = -m.actualBoundingBoxLeft - SLANT * down, right = m.actualBoundingBoxRight + SLANT * up;
    return { line, up, down, left, width: right - left };
  });
  const k = (cw * 0.96) / Math.max(...boxes.map((b) => b.width));
  const lead = 400 * k * 0.86, pad = 400 * k * 0.05, first = pad + boxes[0].up * k;
  c.width = cw; c.height = Math.ceil(first + (lines.length - 1) * lead + boxes.at(-1).down * k + pad);
  g = c.getContext('2d', { willReadFrequently: true });   // resizing cleared its state
  g.fillStyle = '#fff';
  boxes.forEach((b, i) => {
    g.setTransform(1, 0, -SLANT, 1, (cw - b.width * k) / 2 - b.left * k, first + i * lead);
    g.font = font(400 * k);
    g.fillText(b.line, 0, 0);
  });

  const ch = c.height, data = g.getImageData(0, 0, cw, ch).data, inked = [];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (data[(y * cw + x) * 4 + 3] > 140) inked.push(y * cw + x);
  const points = new Float32Array(count * 3), stride = inked.length / count;
  for (let i = 0; i < count; i++) {
    const at = inked[Math.floor((i + rand()) * stride)] ?? 0;   // jittered, so the sampling leaves no bands
    points.set([((at % cw) + rand() - cw / 2) / cw, (ch / 2 - Math.floor(at / cw) - rand()) / cw, 0], i * 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.anisotropy = 8;
  return { points: new THREE.BufferAttribute(points, 3), map, ratio: ch / cw };
}

export function buildWordmark(scene, { count, targets, time }) {
  let seed = 37;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wide = lettering(count, rand, WIDE), tall = lettering(count, rand, TALL);
  const uniforms = {
    uTime: time, uMorph: { value: 0 }, uTravel: { value: 0 }, uAngle: { value: 0 }, uSolid: { value: 99 },
    uWidth: { value: 9 }, uScale: { value: 1000 }, uBand: { value: 0 }, uMap: { value: wide.map }, uRatio: { value: wide.ratio },
  };

  // the solid word
  const solidWord = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: /* glsl */ `
      uniform float uWidth, uRatio; varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = vec3(position.x * uWidth, position.y * uWidth * uRatio + 0.72, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: FRAY + /* glsl */ `
      uniform sampler2D uMap; uniform float uMorph, uRatio; varying vec2 vUv;
      void main() {
        float ink = texture2D(uMap, vUv).a;
        float left = letsGo(vec2(vUv.x - 0.5, (vUv.y - 0.5) * uRatio)) - uMorph;
        if (ink < 0.01 || left < 0.0) discard;
        vec3 col = mix(vec3(0.86, 0.76, 0.72), vec3(0.99, 0.93, 0.87), smoothstep(0.05, 0.85, vUv.y));
        col = mix(col, vec3(0.42, 0.75, 1.45), smoothstep(0.035, 0.0, left));   // the edge where it is coming apart
        gl_FragColor = vec4(col, ink);
      }`,
  }));
  solidWord.renderOrder = 5;

  // the motes it becomes
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', wide.points);
  geo.setAttribute('aTree', new THREE.BufferAttribute(targets, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: count }, rand), 1));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: FRAY + /* glsl */ `
      attribute vec3 aTree; attribute float aSeed;
      uniform float uTime, uMorph, uTravel, uAngle, uSolid, uWidth, uScale, uBand;
      varying vec3 vColour; varying float vAlpha, vAccent;
      void main() {
        vec3 word = position * uWidth + vec3(0.0, 0.72, 0.0);
        // where it belongs on the tree, which is climbing and turning
        float c = cos(uAngle), s = sin(uAngle);
        vec3 bark = vec3(c * aTree.x + s * aTree.z, aTree.y + uTravel, -s * aTree.x + c * aTree.z);
        float start = letsGo(position.xy);
        float m = smoothstep(start, start + 0.55, uMorph);
        float loose = sin(m * 3.14159);
        vec3 p = mix(word, bark, m);
        float turn = aSeed * 31.0 + m * 5.0;
        p += vec3(cos(turn), sin(aSeed * 77.0) * 0.6, sin(turn)) * loose * (0.25 + aSeed * 0.75);
        p += vec3(sin(uTime * 0.9 + aSeed * 41.0), cos(uTime * 0.7 + aSeed * 57.0), 0.0) * 0.012 * m;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = uScale * (0.018 + aSeed * 0.016 + loose * 0.012) * mix(clamp(uWidth / 8.6, 0.55, 1.65), 1.0, m) / -view.z;
        vAccent = step(0.93, fract(aSeed * 13.7));   // about one mote in fourteen is orange
        vec3 glow = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.62) + aSeed * 0.5 + 0.35));
        vColour = mix(vec3(0.95, 0.87, 0.82), glow, m * 0.85);
        // unseen until the solid letter here breaks, and gone once the solid wood has arrived
        float born = smoothstep(start - 0.025, start + 0.015, uMorph);
        float solid = smoothstep(uSolid - 0.3, uSolid + 0.9, p.y) * m;
        vAlpha = born * (1.0 - solid) * mix(0.95, 0.55, m);
        // on upright screens the words sit above and below, so the motes there make way
        float high = gl_Position.y / gl_Position.w;
        vAlpha *= 1.0 - uBand * max(smoothstep(0.36, 0.48, high), smoothstep(0.24, 0.38, -high));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColour; varying float vAlpha, vAccent;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5 || vAlpha < 0.01) discard;
        float lit = max(vColour.r, max(vColour.g, vColour.b));
        gl_FragColor = vec4(mix(vec3(lit), vec3(1.0, 0.1, 0.037) * lit * 1.3, vAccent), smoothstep(0.5, 0.18, d) * vAlpha);
      }`,
  }));
  // drawn after the background has been blurred, so they stay sharp
  for (const o of [points, solidWord]) { o.frustumCulled = false; o.layers.set(1); scene.add(o); }

  return {
    uniforms,
    // morph: 0 is the solid word, 1 sits on the tree; solid: height above which the real tree stands
    update({ band, morph, travel, angle, solid, camera, distance, pixelHeight }) {
      uniforms.uMorph.value = morph;
      uniforms.uBand.value = camera.aspect < 1 ? band : 0;
      uniforms.uTravel.value = travel;
      uniforms.uAngle.value = angle;
      uniforms.uSolid.value = solid;
      points.visible = solid > -20;
      solidWord.visible = morph < 0.5;
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const across = 2 * half * distance * camera.aspect;
      const word = camera.aspect < 1 ? tall : wide;
      geo.setAttribute('position', word.points);
      uniforms.uMap.value = word.map;
      uniforms.uRatio.value = word.ratio;
      // as wide as the window allows, but never so tall that it crowds the text below
      uniforms.uWidth.value = Math.min(across * (camera.aspect < 1 ? 0.9 : 0.86), (2 * half * distance * 0.44) / word.ratio);
      uniforms.uScale.value = pixelHeight / (2 * half);
    },
  };
}
