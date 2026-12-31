// The ending: a flooded, abandoned basement. The tree has grown up through the floor,
// its roots spreading round a student's laptop, the four designs and the resumes they came from.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spur, gloss, dim } from './tree.js?v=2';
import { buildStudio, FOOTPRINTS } from './studio.js?v=2';
import { fbm, leafShape } from './textures.js?v=2';
import { concretePixels } from './pixels.js?v=3';
import { made } from './pixelstore.js?v=3';
import { buildRuin } from './ruin.js';

const SIZE = 36, TAU = Math.PI * 2;
let seed = 71;
const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = THREE.MathUtils.smoothstep;

/* ---------- concrete, with water standing in the hollows ---------- */
function concrete(wet) {
  const { n, layers } = made.get(wet ? 'wet' : 'dry') ?? concretePixels(wet);
  const [colour, rough, bump, mask] = layers.map((pixels) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    c.getContext('2d').putImageData(new ImageData(pixels, n, n), 0, 0);
    return c;
  });
  const [map, roughnessMap, normalMap, puddles] = [colour, rough, bump, mask].map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, roughnessMap, normalMap, puddles };
}

const HITS = 12;   // drops whose rings are still travelling
const WATER = {
  name: 'Puddles',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uMask: { value: null }, uTime: { value: 0 }, uShow: { value: 0 }, uFloorY: { value: 0 }, uHits: { value: null } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix; varying vec4 vProj; varying vec2 vUv; varying vec3 vWorld;
    void main() {
      vUv = uv; vProj = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, uMask; uniform float uTime, uShow, uFloorY;
    uniform vec4 uHits[${HITS}];   // x, z, seconds since it landed, strength
    varying vec4 vProj; varying vec2 vUv; varying vec3 vWorld;
    float hash(float n) { return fract(sin(n) * 43758.5453); }

    // the slope of the water round one drop: a train of waves running outwards, with finer
    // ripples racing ahead of it, both thinning as the circle grows and dying with time
    vec2 ring(vec2 p, vec2 c, float age, float power) {
      vec2 d = p - c; float r = length(d) + 1e-4;
      if (age > 1.9 || r > age * 1.5 + 0.4) return vec2(0.0);
      float main = r - age * 0.75, fine = r - age * 1.2;
      float slope = cos(main * 34.0) * exp(-main * main * 30.0) + 0.45 * cos(fine * 70.0) * exp(-fine * fine * 90.0);
      return d / r * slope * power * exp(-age * 1.3) * (1.0 - smoothstep(1.4, 1.9, age)) / (1.0 + r * 2.2);
    }

    void main() {
      float wet = texture2D(uMask, vUv).r;
      if (wet < 0.03) discard;
      vec2 p = vWorld.xz, slope = vec2(0.0);

      // the ceiling leaks all over: rings from neighbouring drops cross and add up
      vec2 home = floor(p / 2.6 - 0.5);   // the four cells nearest this spot
      for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
        vec2 cell = home + vec2(float(i), float(j));
        float key = cell.x * 17.0 + cell.y * 53.0;
        float beat = uTime * (0.22 + 0.2 * hash(key + 4.0)) + hash(key + 2.0), turn = floor(beat);
        vec2 c = (cell + 0.15 + 0.7 * vec2(hash(key + turn), hash(key + turn + 1.3))) * 2.6;
        slope += ring(p, c, fract(beat) / (0.22 + 0.2 * hash(key + 4.0)), 0.55);
      }
      // the drops you can see falling from the leaves
      for (int i = 0; i < ${HITS}; i++) slope += ring(p, uHits[i].xy, uHits[i].z, uHits[i].w);
      // a slow swell, so it is never a sheet of glass
      slope += 0.018 * (vec2(0.8, 0.6) * cos(dot(p, vec2(2.6, 1.95)) + uTime * 1.4)
                      + vec2(-0.5, 0.87) * cos(dot(p, vec2(-2.6, 4.5)) + uTime * 1.9)
                      + vec2(0.97, -0.24) * 0.6 * cos(dot(p, vec2(9.2, -2.3)) + uTime * 2.7));

      vec3 n = normalize(vec3(-slope.x * 0.55, 1.0, -slope.y * 0.55));
      vec3 v = normalize(cameraPosition - vWorld);
      float grazing = pow(1.0 - max(dot(n, v), 0.0), 3.0);   // Fresnel: a mirror at a low angle, darker from above

      // the reflection, bent by the waves and drawn out a little up and down as on real water
      vec2 uv = vProj.xy / vProj.w + n.xz * 0.11;
      vec3 mirror = texture2D(tDiffuse, uv).rgb * 0.36
        + (texture2D(tDiffuse, uv + vec2(0.0, 0.004)).rgb + texture2D(tDiffuse, uv - vec2(0.0, 0.004)).rgb) * 0.21
        + (texture2D(tDiffuse, uv + vec2(0.0011, 0.011)).rgb + texture2D(tDiffuse, uv - vec2(0.0011, 0.011)).rgb) * 0.11;

      // hard glints where a wave tips a lamp into view
      float glint = 0.0;
      vec3 lamps[3];
      lamps[0] = vec3(2.5, 8.0, 3.0); lamps[1] = vec3(-4.2, 1.8, -4.0); lamps[2] = vec3(0.6, 3.6, -8.0);
      for (int i = 0; i < 3; i++) {
        vec3 h = normalize(normalize(lamps[i] + vec3(0.0, uFloorY, 0.0) - vWorld) + v);
        glint += pow(max(dot(n, h), 0.0), 420.0);
      }

      float rim = smoothstep(0.05, 0.3, wet) * smoothstep(0.75, 0.35, wet);   // the meniscus catches light
      vec3 colour = mirror * mix(1.15, 2.5, grazing) + vec3(0.006, 0.011, 0.016) + rim * vec3(0.06, 0.08, 0.1)
        + glint * 0.55 + smoothstep(0.02, 0.5, slope.x - slope.y) * 0.11;
      gl_FragColor = vec4(colour * uShow, wet * mix(0.9, 0.98, grazing) * uShow);
    }`,
};

// Fast: fewer drops remembered at once, and the reflection smeared with three looks instead of five
const FEW = 6;
function lighter(shader) {
  const fragmentShader = shader.fragmentShader
    .replace(`uHits[${HITS}]`, `uHits[${FEW}]`)
    .replace(`i < ${HITS};`, `i < ${FEW};`)
    .replace(/vec3 mirror = [\s\S]*?\* 0\.11;\n/, `vec3 mirror = texture2D(tDiffuse, uv).rgb * 0.44
        + (texture2D(tDiffuse, uv + vec2(0.0008, 0.008)).rgb + texture2D(tDiffuse, uv - vec2(0.0008, 0.008)).rgb) * 0.28;\n`);
  return { ...shader, fragmentShader };
}

export function buildBasement(scene, { detail, time, wood, portfolios }) {
  const group = new THREE.Group(), lamps = new THREE.Group();
  scene.add(group, lamps);
  const add = (geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  const dummy = new THREE.Object3D();
  const instances = (geo, material, list) => {
    const m = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((matrix, i) => m.setMatrixAt(i, matrix));
    group.add(m);
    return m;
  };
  const matrix = (x, y, z, rx, ry, rz, s) => {
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.setScalar(s); dummy.updateMatrix();
    return dummy.matrix.clone();
  };

  // Everything down here dissolves in from the dark, and melts away with height,
  // so no wall or pipe ever appears at once.
  const rise = { uShow: { value: 0 }, uFloorY: { value: -99 } };
  const fade = (material) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, rise);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uFloorY; varying float vHigh;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 here = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            here = instanceMatrix * here;
          #endif
          vHigh = (modelMatrix * here).y - uFloorY;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uShow; varying float vHigh;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (dither >= uShow * 1.6 * (1.0 - smoothstep(6.0, 10.5, vHigh))) discard;`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          gl_FragColor.rgb *= uShow * uShow * (1.0 - 0.85 * smoothstep(3.5, 9.5, vHigh));`);
    };
    material.customProgramCacheKey = () => 'rise';
    return material;
  };
  // the trunk's wet finish, on top of dissolving in
  const full = { value: 0 };
  const finish = (material, calm) => {
    fade(material);
    const rising = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => { rising(shader); gloss(shader, calm); };
    material.customProgramCacheKey = () => 'rise-gloss';
    return material;
  };
  // roots and the things among them: fixed to the floor, like the trunk above them
  const heap = new THREE.Group();
  group.add(heap);

  /* ---------- floor, water, walls ---------- */
  const ground = concrete(true), stone = concrete(false);
  const floorMat = new THREE.MeshStandardMaterial({ map: ground.map, roughnessMap: ground.roughnessMap, normalMap: ground.normalMap, color: 0x767c88, roughness: 1, metalness: 0.1, envMapIntensity: 0.35 });
  fade(floorMat);
  add(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), floorMat);

  const water = new Reflector(new THREE.PlaneGeometry(SIZE, SIZE), {
    textureWidth: detail ? 1152 : 384, textureHeight: detail ? 768 : 256, clipBias: 0.003, multisample: 0, shader: detail ? WATER : lighter(WATER),
  });
  if (!detail) {   // redraw the reflection every other frame
    const mirror = water.onBeforeRender;
    let odd = false;
    water.onBeforeRender = (...args) => { if ((odd = !odd)) mirror.apply(water, args); };
  }
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.015;
  water.material.transparent = true;
  water.material.depthWrite = false;
  water.material.uniforms.uMask.value = ground.puddles;
  water.material.uniforms.uTime = time;
  water.material.uniforms.uShow = rise.uShow;
  water.material.uniforms.uFloorY = rise.uFloorY;
  const hits = Array.from({ length: detail ? HITS : FEW }, () => new THREE.Vector4(0, 0, 99, 0));
  water.material.uniforms.uHits.value = hits;
  group.add(water);

  for (const t of [stone.map, stone.normalMap, stone.roughnessMap]) t.repeat.set(3, 1.6);
  const wallMat = new THREE.MeshStandardMaterial({ map: stone.map, roughnessMap: stone.roughnessMap, normalMap: stone.normalMap, color: 0x565c6a, roughness: 1, envMapIntensity: 0.2 });
  fade(wallMat);
  add(new THREE.PlaneGeometry(28, 16), wallMat, 0, 8, -12.5);
  add(new THREE.PlaneGeometry(28, 16).rotateY(Math.PI / 2), wallMat, -13.5, 8, 0);
  add(new THREE.PlaneGeometry(28, 16).rotateY(-Math.PI / 2), wallMat, 13.5, 8, 0);

  const pillar = new RoundedBoxGeometry(0.95, 14, 0.95, 3, 0.07);
  for (const [x, z] of [[-8.6, -8], [8.6, -8], [-3.8, -10.5], [4.4, -10.5]]) add(pillar, wallMat, x, 7, z);

  const iron = new THREE.MeshStandardMaterial({ color: 0x3a2e2a, roughness: 0.55, metalness: 0.75, envMapIntensity: 0.5 });
  fade(iron);
  const pipe = (r, length, x, y, z, axis) => {
    const geo = new THREE.CylinderGeometry(r, r, length, 14);
    if (axis === 'x') geo.rotateZ(Math.PI / 2);
    add(geo, iron, x, y, z);
    for (let k = -2; k <= 2; k++) add(axis === 'x' ? new THREE.TorusGeometry(r * 1.2, r * 0.25, 8, 16).rotateY(Math.PI / 2) : new THREE.TorusGeometry(r * 1.2, r * 0.25, 8, 16).rotateX(Math.PI / 2),
      iron, axis === 'x' ? x + (k * length) / 5 : x, axis === 'x' ? y : y + (k * length) / 5, z);
  };
  pipe(0.2, 27, 0, 5.2, -12, 'x'); pipe(0.11, 27, 0, 4.6, -12.1, 'x');
  pipe(0.16, 12, -10.5, 6, -12, 'y'); pipe(0.16, 12, 6.8, 6, -12, 'y'); pipe(0.1, 12, 10.2, 6, -12.1, 'y');

  // high slit windows and a doorway with a light still on
  const glow = (hex, k) => fade(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }));
  for (const x of [-8.5, -2.5, 3.5, 9]) add(new THREE.PlaneGeometry(2.2, 0.5), glow(0x7fa6c8, 0.55), x, 7.6, -12.44);
  add(new THREE.PlaneGeometry(2.1, 3.9), glow(0x0f2e38, 1), -5.8, 1.95, -12.44);
  for (const x of [-6.95, -4.65]) add(new THREE.BoxGeometry(0.18, 4, 0.2), iron, x, 2, -12.35);
  add(new THREE.BoxGeometry(2.5, 0.18, 0.2), iron, -5.8, 4.05, -12.35);

  /* ---------- big roots spreading from the trunk ---------- */
  const at = (a, r, y) => V(Math.sin(a) * r, y, Math.cos(a) * r);
  const obstacles = [];   // where the roots lie, so nothing gets placed inside one
  const clear = (x, z, r) => FOOTPRINTS.every((f) => Math.hypot(x - f.x, z - f.z) > r + f.r);
  const block = (curve, r0, r1, steps) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = curve.getPointAt(t);
      obstacles.push({ x: p.x, z: p.z, r: (r0 * Math.pow(1 - t, 0.8) + r1) * 1.2 });
    }
  };
  const roots = [spur([V(0, -0.5, 0), V(0.05, 0.8, 0), V(0, 2.1, 0.05), V(0, 3.8, 0)], 0.98, 0.45, 60, 28).geo];
  // chosen headings, so the big roots run between the things standing on the floor
  const HEADINGS = [24, -24, 76, -76, 112, -112, 148, -148, 180];
  HEADINGS.forEach((degrees, k) => {
    const near = Math.abs(degrees) < 40;
    const a = THREE.MathUtils.degToRad(degrees), sway = () => rand(-0.07, 0.07);
    const length = near ? rand(3.9, 4.5) : rand(6, 10.5), thick = near ? rand(0.3, 0.38) : rand(0.3, 0.48);
    const arch = k % 3 === 2 ? rand(0.6, 1.2) : rand(0.1, 0.3);
    const main = spur([at(a, 0.15, rand(1.5, 2.6)), at(a + sway(), 1.25, 0.8), at(a + sway(), near ? 1.9 : 2.5, 0.28),
      at(a + sway() * 2, length * (near ? 0.78 : 0.52), near ? 0.12 : arch), at(a + sway() * 2, length * (near ? 0.9 : 0.76), 0.1), at(a + sway() * 3, length, -0.08)], thick, 0.035, detail ? 90 : 56, detail ? 18 : 11);
    roots.push(main.geo);
    block(main.curve, thick, 0.035, 48);
    for (const f of [0.4, 0.68]) {
      const from = main.curve.getPointAt(f), turn = a + (rand() < 0.5 ? -1 : 1) * rand(0.5, 1.2), reach = rand(1.2, 3.2);
      const end = from.clone().add(at(turn, reach, 0)).setY(-0.06);
      const bend = from.clone().lerp(end, 0.4).add(V(rand(-0.3, 0.3), rand(0, 0.35), rand(-0.3, 0.3)));
      // a side root that would run into something simply does not grow
      if (![from, bend, end, bend.clone().lerp(end, 0.5)].every((p) => clear(p.x, p.z, 0.12))) continue;
      const side = spur([from, bend, end], 0.17 * (1 - f * 0.5), 0.012, 26, 8);
      roots.push(side.geo);
      block(side.curve, 0.17 * (1 - f * 0.5), 0.012, 14);
    }
  });
  // the same bark and finish as the trunk, a shade darker
  const bark = wood.clone();
  bark.clippingPlanes = null;
  bark.color.set(0x88888c);
  bark.envMapIntensity = 0.95;
  finish(bark, dim);
  heap.add(new THREE.Mesh(mergeGeometries(roots), bark));

  /* ---------- the student's corner: a site being built ---------- */
  const studio = buildStudio(heap, { portfolios, fade, stone });

  /* ---------- years of neglect: cracks and vines ---------- */
  const leaf = finish(new THREE.MeshPhysicalMaterial({ color: 0x3d6b5c, map: leafShape(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.3, metalness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  // the vines and their leaves are chrome: nearly all metal, and close to a mirror
  const vine = bark.clone();
  vine.color.set(0xc2c2c8);
  Object.assign(vine, { metalness: 0.88, roughness: 0.3, envMapIntensity: 1.9, clearcoat: 1, clearcoatRoughness: 0.08 });
  finish(vine, full);
  const vineLeaf = finish(new THREE.MeshPhysicalMaterial({ color: 0xc4ccc0, map: leafShape(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.18, metalness: 0.85, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.1 }), full);
  const free = (x, z, r) => clear(x, z, r) && obstacles.every((o) => Math.hypot(x - o.x, z - o.z) > r + o.r);
  const ruin = buildRuin(heap, { detail, fade, stone, vine, leaf: vineLeaf, free, clear });

  /* ---------- rubble, fallen leaves ---------- */
  const chunk = new THREE.DodecahedronGeometry(0.16, 1);
  const lump = chunk.attributes.position;
  for (let i = 0; i < lump.count; i++) {
    const x = lump.getX(i), y = lump.getY(i), z = lump.getZ(i);
    const k = 1 + Math.sin(x * 31 + y * 17) * Math.sin(y * 23 + z * 29) * 0.45;
    lump.setXYZ(i, x * k, y * k * 0.65, z * k);
  }
  chunk.computeVertexNormals();
  instances(chunk, wallMat, Array.from({ length: 70 }, () => {
    const a = rand(0, TAU), r = rand(3, 12);
    return { x: Math.sin(a) * r, z: Math.cos(a) * r };
  }).filter(({ x, z }) => clear(x, z, 0.2) && ruin.footprints.every((f) => Math.hypot(x - f.x, z - f.z) > f.r + 0.2)).map(({ x, z }) => matrix(x, rand(-0.02, 0.05), z, rand(0, 3), rand(0, 3), rand(0, 3), rand(0.2, 1) ** 2 + 0.15)));
  instances(new THREE.PlaneGeometry(0.2, 0.32).rotateX(-Math.PI / 2), leaf, Array.from({ length: 150 }, () => {
    const a = rand(0, TAU), r = Math.abs(rand(-1, 1)) * 9 + 1;
    return matrix(Math.sin(a) * r, rand(0.02, 0.07), Math.cos(a) * r, rand(-0.2, 0.2), rand(0, TAU), rand(-0.2, 0.2), rand(0.5, 1.3));
  }));

  /* ---------- a shaft of light through the broken ceiling ---------- */
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 4.2, 13, 40, 1, true), new THREE.ShaderMaterial({
    uniforms: { uTime: time, uShow: rise.uShow }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 v = modelViewMatrix * vec4(position,1.0); vV = -v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uShow; varying vec2 vUv; varying vec3 vN, vV;
      void main() {
        float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        // whole turns only (10 and 4), so the streaks meet where the cylinder wraps round: no seam
        float rays = 0.65 + 0.35 * sin(vUv.x * 62.831853 + uTime * 0.4) * sin(vUv.x * 25.132741 - uTime * 0.25);
        gl_FragColor = vec4(vec3(0.45, 0.62, 0.85) * soft * rays * smoothstep(0.0, 0.35, vUv.y) * 0.09 * uShow * uShow, 1.0);
      }`,
  }));
  shaft.position.set(1.2, 6.5, -0.5);
  shaft.rotation.z = -0.12;
  group.add(shaft);

  // Walls, pipes and frames never move: welded together, each material costs one draw
  // (and one more in the water's reflection) instead of one per piece.
  for (const parent of [group, heap]) {
    const same = new Map();
    for (const mesh of parent.children) {
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh === water || mesh.children.length) continue;
      const key = `${mesh.material.uuid}|${mesh.layers.mask}|${mesh.renderOrder}|${Object.keys(mesh.geometry.attributes).sort()}`;
      if (!same.has(key)) same.set(key, []);
      same.get(key).push(mesh);
    }
    for (const meshes of same.values()) {
      if (meshes.length < 2) continue;
      const parts = meshes.map((mesh) => {
        mesh.updateMatrix();
        const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        return part.applyMatrix4(mesh.matrix);
      });
      const welded = new THREE.Mesh(mergeGeometries(parts), meshes[0].material);
      welded.layers.mask = meshes[0].layers.mask;
      welded.renderOrder = meshes[0].renderOrder;
      parent.remove(...meshes);
      parent.add(welded);
    }
  }

  /* ---------- lamps stay in the scene all the time, so no shader has to be rebuilt ---------- */
  // every lamp is paid for on every pixel of the whole journey: Fast makes do with one
  const lights = (detail ? [[0xaac8ff, 80, 2.5, 8, 3], [0x2fe6c4, 30, -4.2, 1.8, 4], [0xffe6d2, 34, 0.6, 3.6, 8]] : [[0xd4e2ff, 125, 1.6, 6, 5]]).map(([hex, power, x, y, z]) => {
    const l = new THREE.PointLight(hex, 0, 24, 1.8);
    l.position.set(x, y, z);
    lamps.add(l);
    return { l, power };
  });

  return {
    hits,
    // roots running into anything that stands on the floor (should always be none)
    counts: { clashes: obstacles.filter((o) => !clear(o.x, o.z, o.r * 0.6)).length },
    // y: height of the floor on screen; show: 0 unseen to 1 fully there
    update(y, show, dt, t, aspect, stage = 1) {
      const near = show;
      group.visible = show > 0.001;
      group.position.y = lamps.position.y = y;
      rise.uShow.value = show;
      dim.value = show;
      rise.uFloorY.value = y;
      lights.forEach(({ l, power }) => (l.intensity = power * near));
      if (group.visible) { studio.update(dt, t, aspect, stage); }
      return near;
    },
  };
}
