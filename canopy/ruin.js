// What years of neglect have done to the basement: split concrete, and vines taking the place back.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spur } from './tree.js?v=2';

const TAU = Math.PI * 2;
let seed = 137;
const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// sheets of paper adrift on the water, placed by studio.js: nothing may stand on them
const SHEETS = [[-5.4, 6.3], [-2.3, 7.1], [2.6, 7.0], [5.6, 6.0], [-6.6, 1.4]];

export function buildRuin(parent, { detail, fade, stone, vine, leaf, free, clear }) {
  const add = (geo, material) => { const m = new THREE.Mesh(geo, material); parent.add(m); return m; };
  const footprints = [];
  const open = (x, z, r) => free(x, z, r)
    && footprints.every((f) => Math.hypot(x - f.x, z - f.z) > f.r + r)
    && SHEETS.every(([sx, sz]) => Math.hypot(x - sx, z - sz) > r + 0.45);

  /* ---------- cracks: jagged, branching splits in the floor and the back wall ---------- */
  function split(out, lip, x, y, heading, length, width, depth) {
    let w = width;
    const steps = Math.ceil(length / 0.28);
    for (let i = 0; i < steps; i++) {
      heading += rand(-0.55, 0.55);
      const nx = x + Math.cos(heading) * 0.28, ny = y + Math.sin(heading) * 0.28, nw = width * (1 - (i + 1) / steps) + 0.004;
      const sx = -Math.sin(heading), sy = Math.cos(heading);
      const quad = (list, a, b) => list.push(
        [x + sx * w * a, y + sy * w * a], [x + sx * w * b, y + sy * w * b], [nx + sx * nw * b, ny + sy * nw * b],
        [x + sx * w * a, y + sy * w * a], [nx + sx * nw * b, ny + sy * nw * b], [nx + sx * nw * a, ny + sy * nw * a]);
      quad(out, -0.5, 0.5);
      quad(lip, 0.5, 1.05);   // the broken edge catches the light
      if (depth < 2 && rand() < 0.16) split(out, lip, nx, ny, heading + (rand() < 0.5 ? -1 : 1) * rand(0.6, 1.3), length * rand(0.2, 0.45), nw * 0.6, depth + 1);
      x = nx; y = ny; w = nw;
    }
  }
  const sheet = (points, place, normal) => {
    const geo = new THREE.BufferGeometry().setFromPoints(points.map(([a, b]) => place(a, b)));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap(() => normal), 3));
    return geo;
  };
  const hollow = fade(new THREE.MeshBasicMaterial({ color: 0x010102, side: THREE.DoubleSide }));
  const edge = fade(new THREE.MeshStandardMaterial({ color: 0x6a707a, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }));
  {
    // on the floor, spreading from where the trunk burst through
    const gap = [], lip = [];
    for (const degrees of [8, 52, 97, 133, 168, 208, 252, 290, 327]) {
      const a = THREE.MathUtils.degToRad(degrees + rand(-8, 8));
      split(gap, lip, Math.sin(a) * 1.1, Math.cos(a) * 1.1, Math.atan2(Math.cos(a), Math.sin(a)), rand(4.5, 9), rand(0.15, 0.24), 0);
    }
    add(sheet(gap, (x, z) => V(x, 0.019, z), [0, 1, 0]), hollow);
    add(sheet(lip, (x, z) => V(x, 0.021, z), [0, 1, 0]), edge);
  }
  {
    const gap = [], lip = [];
    for (const [x, y, heading, length] of [[-9, 7.5, -1.3, 6], [-2.2, 8, -1.8, 5], [2.5, 0.2, 1.3, 6], [7.5, 7, -2.1, 5.5], [10.5, 0.4, 1.9, 4]]) split(gap, lip, x, y, heading, length, rand(0.08, 0.13), 0);
    add(sheet(gap, (x, y) => V(x, y, -12.47), [0, 0, 1]), hollow);
    add(sheet(lip, (x, y) => V(x, y, -12.46), [0, 0, 1]), edge);
  }

  /* ---------- slabs heaved up out of the floor ---------- */
  const rubble = fade(new THREE.MeshStandardMaterial({ map: stone.map, normalMap: stone.normalMap, roughnessMap: stone.roughnessMap, color: 0x6a707c, roughness: 0.85, metalness: 0.15 }));
  {
    const slabs = [];
    for (let tries = 0; tries < 400 && slabs.length < 16; tries++) {
      const a = rand(0, TAU), r = rand(1.6, 5.5), x = Math.sin(a) * r, z = Math.cos(a) * r, size = rand(0.3, 0.7);
      if (!open(x, z, size * 0.8)) continue;
      const corners = Array.from({ length: 6 }, (_, i) => { const t = (i / 6) * TAU, k = size * rand(0.55, 1); return new THREE.Vector2(Math.cos(t) * k, Math.sin(t) * k); });
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(corners), { depth: rand(0.1, 0.18), bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1 });
      geo.rotateX(-Math.PI / 2);
      geo.rotateZ(rand(-0.3, 0.3));
      geo.rotateY(a);
      geo.translate(x, rand(-0.08, 0.02), z);
      slabs.push(geo);
      footprints.push({ x, z, r: size * 0.8 });
    }
    if (slabs.length) add(mergeGeometries(slabs), rubble);
  }

  /* ---------- vines: round the pillars, up the walls, hanging from above, creeping over the floor ---------- */
  const stems = [], sites = [];
  function grow(points, radius, every = 0.2, spread = 0.13) {
    const length = new THREE.CatmullRomCurve3(points).getLength();
    const { geo, curve } = spur(points, radius, radius * 0.25, Math.max(8, Math.ceil(length * (detail ? 9 : 6))), detail ? 7 : 5);
    stems.push(geo);
    const n = Math.floor(length / (detail ? every : every * 1.6));
    for (let i = 1; i <= n; i++) {
      const p = curve.getPointAt(i / (n + 1));
      sites.push(p.add(V(rand(-spread, spread), rand(-spread, spread) * 0.7, rand(-spread, spread))));
    }
    return curve;
  }
  // two stems wind up each pillar, hugging its square sides
  for (const [x, z, top] of [[-8.6, -8, 7], [8.6, -8, 7.5], [-3.8, -10.5, 6], [4.4, -10.5, 6.5]]) {
    for (const start of Array.from({ length: z > -9 ? 2 : 1 }, () => rand(0, TAU))) {
      const turns = rand(1, 1.8) * (rand() < 0.5 ? -1 : 1), high = top * rand(0.7, 1);
      grow(Array.from({ length: 33 }, (_, i) => {
        const t = i / 32, a = start + t * turns * TAU, r = 0.53 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
        return V(x + Math.cos(a) * r, t * high - 0.1, z + Math.sin(a) * r);
      }), rand(0.07, 0.11));
    }
  }
  // creepers on the back wall, forking as they climb
  for (const x of [-11, -7.2, -4.4, -0.6, 3, 7.6, 11.4]) {
    let px = x + rand(-0.3, 0.3);
    const high = rand(3, 7);
    const trail = Array.from({ length: 7 }, (_, i) => V((px += rand(-0.45, 0.45)), (i / 6) * high - 0.1, -12.32 + rand(-0.04, 0.04)));
    const main = grow(trail, rand(0.05, 0.1), 0.17, 0.2);
    for (const f of [0.35, 0.65]) {
      const from = main.getPointAt(f), side = rand() < 0.5 ? -1 : 1;
      grow([from, from.clone().add(V(side * rand(0.4, 0.8), rand(0.3, 0.7), 0)), from.clone().add(V(side * rand(0.9, 1.8), rand(0.4, 1.4), 0))], 0.035, 0.17, 0.18);
    }
  }
  // swags slung between pipes and pillars
  const swag = (a, b, sag, radius) => grow(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return a.clone().lerp(b, t).add(V(rand(-0.05, 0.05), -Math.sin(Math.PI * t) * sag, rand(-0.05, 0.05)));
  }), radius, 0.18);
  swag(V(-8.6, 6.4, -7.5), V(-3.8, 6, -10), 1.7, 0.06);
  swag(V(4.4, 6.2, -10), V(8.6, 6.6, -7.5), 1.9, 0.06);
  swag(V(-3.8, 5.6, -10), V(4.4, 5.9, -10), 2.3, 0.045);
  swag(V(-10.5, 6.2, -11.8), V(-5.8, 5.2, -11.8), 1.1, 0.04);
  // loose ends trailing down out of the dark
  for (const [x, z] of [[-9.5, -11.7], [1.9, -11.7], [9, -11.7], [-7.4, 1.5], [6.9, -1], [7.8, 2.6], [-5.2, -6]]) {
    const end = z < -11 ? rand(1.8, 3.8) : rand(2.6, 4.6), top = z < -11 ? 5.2 : 10;
    for (let k = 0; k < 2; k++) {
      const ox = x + rand(-0.35, 0.35), oz = z + rand(-0.2, 0.2), low = end + k * rand(0.3, 1.2);
      grow(Array.from({ length: 6 }, (_, i) => V(ox + Math.sin(i * 1.3 + x) * 0.12, top + (low - top) * (i / 5), oz + Math.cos(i * 1.1 + z) * 0.1)), 0.028, 0.2, 0.1);
    }
  }
  // runners over the floor, stopping short of anything standing there
  for (const degrees of [38, 100, 128, 200, 238, 298, 322]) {
    let a = THREE.MathUtils.degToRad(degrees), x = Math.sin(a) * 1.3, z = Math.cos(a) * 1.3;
    const trail = [V(x, 0.25, z)];
    for (let i = 0; i < 11; i++) {
      a += rand(-0.6, 0.6);
      x += Math.sin(a) * 0.62; z += Math.cos(a) * 0.62;
      if (!clear(x, z, 0.15) || footprints.some((f) => Math.hypot(x - f.x, z - f.z) < f.r * 0.8)) break;
      trail.push(V(x, rand(0.02, 0.09), z));
    }
    if (trail.length > 3) grow(trail, rand(0.04, 0.07), 0.3, 0.09);
  }
  add(mergeGeometries(stems), vine);

  const blade = new THREE.PlaneGeometry(0.2, 0.3, 2, 4);
  {
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.45 - p.getY(i) ** 2 * 1.1);
    blade.translate(0, 0.15, 0);
    blade.computeVertexNormals();
  }
  const foliage = new THREE.InstancedMesh(blade, leaf, sites.length), dummy = new THREE.Object3D();
  sites.forEach((p, i) => {
    dummy.position.set(p.x, Math.max(0.03, p.y), p.z);
    dummy.rotation.set(rand(-1.2, 1.2), rand(0, TAU), rand(1.6, 4.6));   // tips mostly hang
    dummy.scale.setScalar(rand(0.55, 1.25));
    dummy.updateMatrix();
    foliage.setMatrixAt(i, dummy.matrix);
  });
  parent.add(foliage);

  return { footprints };
}
