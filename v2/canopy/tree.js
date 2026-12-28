// The tree that stands where the spine would be: one segment that repeats for ever,
// with furrowed bark, gnarled branch spurs, tangled wires, leaves and glow berries.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { barkSurface, leafShape, fbm } from './textures.js?v=2';

export const SEGMENT = 11.4;      // height of one repeat
const NODES = 7;                  // knots per segment, like vertebrae
const TAU = Math.PI * 2;

let seed = 11;
const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

// Gentle S-bend that repeats every segment
const centre = (y) => new THREE.Vector3(Math.sin((y / SEGMENT) * TAU) * 0.16, y, Math.cos((y / SEGMENT) * TAU) * 0.12);

// old scars where boughs broke off: [angle, height as a share of the segment, size]
const SCARS = [[0.6, 0.11, 1], [2.9, 0.34, 0.7], [5.1, 0.52, 1.15], [1.7, 0.71, 0.8], [4.0, 0.9, 0.9]];

function radius(a, y) {
  const h = y / SEGMENT, around = a / TAU;
  const swell = Math.pow(0.5 + 0.5 * Math.cos((((h * NODES) % 1) - 0.5) * TAU), 3);   // thickening where boughs leave
  const spiral = around + h;                                                          // the grain winds once per segment
  const buttress = fbm(spiral * 6, h * 3, 6, 3) - 0.47;
  const lumps = fbm(around * 9, h * 17, 9, 17) - 0.47;
  const wander = fbm(around * 7, h * 26, 7, 26) * 1.6;
  const furrow = 1 - Math.min(1, Math.abs(fbm(spiral * 17 + wander, h * 7, 17, 7) - 0.47) * 11);
  const crumb = fbm(around * 56, h * 96, 56, 96) - 0.47;
  let scar = 0;
  for (const [sa, sh, size] of SCARS) {
    const across = Math.atan2(Math.sin(a - sa), Math.cos(a - sa)) * 0.5;
    let up = Math.abs(h - sh);
    up = Math.min(up, 1 - up) * SEGMENT * 0.7;
    const d = Math.hypot(across, up) / size;
    if (d < 0.4) scar += (Math.exp(-(((d - 0.15) / 0.055) ** 2)) * 0.065 - Math.exp(-((d / 0.085) ** 2)) * 0.09) * size;
  }
  return 0.46 + swell * 0.055 + buttress * 0.24 + lumps * 0.1 - furrow * furrow * 0.042 + crumb * 0.034 + scar;
}

function trunkGeometry(radial, rows) {
  const geo = new THREE.CylinderGeometry(1, 1, SEGMENT, radial, rows, true);
  const pos = geo.attributes.position, normal = geo.attributes.normal, across = radial + 1;
  for (let j = 0; j <= rows; j++) {
    const y = SEGMENT * (1 - j / rows), c = centre(y);
    for (let i = 0; i <= radial; i++) {
      const a = ((i % radial) / radial) * TAU, r = radius(a, j === 0 ? 0 : y);
      pos.setXYZ(j * across + i, c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r);
    }
  }
  // normals from the neighbouring points, wrapping round and (the shape repeats) from end to end
  const p = new THREE.Vector3(), da = new THREE.Vector3(), dy = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= radial; i++) {
    da.fromBufferAttribute(pos, j * across + ((i + 1) % radial)).sub(p.fromBufferAttribute(pos, j * across + ((i + radial - 1) % radial)));
    dy.fromBufferAttribute(pos, (j === 0 ? rows - 1 : j - 1) * across + i);
    if (j === 0) dy.y += SEGMENT;
    p.fromBufferAttribute(pos, (j === rows ? 1 : j + 1) * across + i);
    if (j === rows) p.y -= SEGMENT;
    da.cross(dy.sub(p)).normalize();
    normal.setXYZ(j * across + i, da.x, da.y, da.z);
  }
  return geo;
}

// The finish on the wood and leaves, all in greys: shadows pushed down and highlights up, a bright
// edge where the surface turns away, and bands of sheen that slide across it like an oil film
// 0 among the screens, 1 down in the basement, where the lamps would otherwise make the chrome glare
export const dim = { value: 0 };
export function gloss(shader, calm = dim) {
  shader.uniforms.uDim = calm;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDim;').replace('#include <opaque_fragment>', `
    {
      float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      float film = 0.5 + 0.5 * sin(edge * 10.0 + diffuseColor.r * 22.0 - vViewPosition.y * 1.6);
      float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight *= mix(0.55, 1.55, smoothstep(0.01, 0.32, lum));
      outgoingLight += vec3(pow(edge, 3.0) * (0.08 + 0.3 * film) + pow(film, 6.0) * edge * 0.07) * (1.0 - 0.85 * uDim);
      // down below: take the whole stump down a step, and flatten its highlights hardest
      outgoingLight *= 1.0 - 0.06 * uDim;
      outgoingLight /= 1.0 + outgoingLight * 1.8 * uDim;
    }
    #include <opaque_fragment>`);
}

// A tube that narrows to a point, with knuckles
export function spur(points, r0, r1, seg, sides) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, seg, 1, sides);
  const pos = geo.attributes.position, uv = geo.attributes.uv, p = new THREE.Vector3();
  const length = curve.getLength();
  // bark runs along the limb, at the same scale as on the trunk (whose maps repeat 3 by 5)
  const tiles = Math.max(1, Math.round((TAU * r0) / 1.05));
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t);
    const collar = 1 + 0.35 * Math.exp(-t * 12);   // flares where it leaves its parent
    const r = (r0 * Math.pow(1 - t, 0.8) + r1 + Math.sin(t * 9) * r0 * 0.09 * (1 - t)) * collar;
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j, round = (j % sides) / sides;
      const rough = 0.78 + 0.46 * fbm(round * 5, t * 9 + r0 * 20, 5, 64);
      const furrow = 1 - Math.min(1, Math.abs(fbm(round * 9, t * length * 3 + r0 * 31, 9, 64) - 0.47) * 9);
      p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r * rough * (1 - furrow * furrow * 0.13)).add(c);
      pos.setXYZ(k, p.x, p.y, p.z);
      uv.setXY(k, (j / sides) * (tiles / 3), (t * length) / 11.4);
    }
  }
  geo.computeVertexNormals();
  // a tube's two long edges are separate points in the same place, so each was lit on its own and
  // showed as a straight line. Give every such pair the same normal
  const normal = geo.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const first = i * (sides + 1), last = first + sides;
    a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize();
    normal.setXYZ(first, a.x, a.y, a.z);
    normal.setXYZ(last, a.x, a.y, a.z);
  }
  return { geo, curve };
}

// A loop that closes over one segment, so wires continue into the next copy
class Winding extends THREE.Curve {
  constructor(start, turns, offset, wobble, waves) { super(); Object.assign(this, { start, turns, offset, wobble, waves }); }
  getPoint(t, target = new THREE.Vector3()) {
    const y = t * SEGMENT, a = this.start + this.turns * TAU * t, c = centre(y);
    const r = this.offset + Math.sin(t * TAU * this.waves + this.start) * this.wobble;
    return target.set(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r);
  }
}

export function buildTree(scene, { detail, time, top, bottom: floor }) {
  // dry, matte bark: no metal and no lacquer, so the relief does the talking
  const skin = barkSurface();
  const wood = new THREE.MeshPhysicalMaterial({
    color: 0xaaaaae, ...skin, roughness: 0.62, metalness: 0.3, normalScale: new THREE.Vector2(1.3, 1.3), envMapIntensity: 1.25,
    clearcoat: 0.6, clearcoatRoughness: 0.2, clearcoatNormalMap: skin.normalMap,   // the wet lacquer over the ridges
  });
  wood.onBeforeCompile = (shader) => gloss(shader);
  wood.customProgramCacheKey = () => 'gloss';

  /* ---------- trunk and spurs ---------- */
  const woodGeos = [trunkGeometry(detail ? 230 : 190, detail ? 500 : 420)];
  const tips = [];
  for (let n = 0; n < NODES; n++) {
    const y = ((n + 0.5) / NODES) * SEGMENT;
    for (let k = 0; k < 2; k++) {
      const a = n * 1.25 + k * (TAU / 2) + rand(-0.35, 0.35);
      const reach = n % 3 === 0 ? rand(1.3, 1.8) : rand(0.85, 1.25);
      const lift = rand(0.35, 1.25);   // boughs reach upwards, like a tree
      const at = (angle, r, dy) => centre(y + dy).add(new THREE.Vector3(Math.sin(angle) * r, 0, Math.cos(angle) * r));
      const points = [at(a, 0.35, -0.1), at(a + 0.05, reach * 0.55, lift * 0.2), at(a + rand(-0.2, 0.3), reach * 0.85, lift * 0.55), at(a + rand(-0.3, 0.45), reach, lift + 0.15)];
      const main = spur(points, rand(0.16, 0.25), 0.01, detail ? 60 : 48, detail ? 22 : 18);
      woodGeos.push(main.geo);
      tips.push(main.curve.getPointAt(1), main.curve.getPointAt(0.8));
      // limbs forking off the bough, each splitting once more into a fine twig
      for (const f of [0.4, 0.62, 0.82]) {
        const fork = (from, spread, rise, r0, seg, sides) => {
          const tip = from.clone().add(new THREE.Vector3(rand(-spread, spread), rand(rise * 0.35, rise), rand(-spread, spread)));
          const mid = from.clone().lerp(tip, 0.5).add(new THREE.Vector3(rand(-0.1, 0.1), rand(-0.05, 0.08), rand(-0.1, 0.1)));
          const made = spur([from, mid, tip], r0, 0.004, seg, sides);
          woodGeos.push(made.geo);
          tips.push(tip);
          return made.curve;
        };
        const limb = fork(main.curve.getPointAt(f), 0.5, 0.65, 0.07 * (1.25 - f * 0.5), detail ? 24 : 16, detail ? 10 : 7);
        fork(limb.getPointAt(0.55), 0.3, 0.35, 0.022, 10, 5);
      }
    }
  }
  const woodGeo = mergeGeometries(woodGeos);

  /* ---------- wires ---------- */
  const dark = [], lit = [], loops = [];
  for (let i = 0; i < 5; i++) {
    const curve = new Winding(i * 2.39, (i % 2 ? 1 : -1) * (1 + (i % 3 === 0 ? 1 : 0)), rand(0.66, 0.84), rand(0.02, 0.08), 2 + (i % 4));
    loops.push(curve);
    const thick = i % 5 === 0 ? 0.06 : rand(0.014, 0.032);
    dark.push(new THREE.TubeGeometry(curve, detail ? 220 : 130, thick, detail ? 8 : 6));
    if (i % 3 === 1) lit.push(new THREE.TubeGeometry(new Winding(i * 2.39 + 0.12, curve.turns, curve.offset + 0.05, curve.wobble, curve.waves), 220, 0.009, 5));
  }
  // loose ends that have slipped off and hang in loops
  for (let i = 0; i < 3; i++) {
    const y = rand(0, SEGMENT), a = rand(0, TAU), b = a + rand(-1.4, 1.4);
    const p = centre(y).add(new THREE.Vector3(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95));
    const q = centre(y - rand(0.6, 2.4)).add(new THREE.Vector3(Math.sin(b) * 1.05, 0, Math.cos(b) * 1.05));
    const mid = p.clone().lerp(q, 0.5).add(new THREE.Vector3(Math.sin((a + b) / 2) * rand(0.6, 1.5), -rand(0.3, 1.2), Math.cos((a + b) / 2) * rand(0.6, 1.5)));
    (i % 5 === 0 ? lit : dark).push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, mid, q), 50, i % 5 === 0 ? 0.01 : rand(0.014, 0.032), 6));
  }
  const darkGeo = mergeGeometries(dark), litGeo = mergeGeometries(lit);
  const cable = new THREE.MeshPhysicalMaterial({ color: 0x0b0a12, metalness: 0.7, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6 });
  // pulses of data travelling along the thin glowing wires
  const data = new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv; varying vec3 vP;
      void main() {
        float pulse = pow(fract(vUv.x * 2.0 - uTime * 0.35 + vP.x), 14.0);
        vec3 colour = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.62) + vP.y * 0.09 + 0.15));
        gl_FragColor = vec4(vec3(dot(colour, vec3(0.2126, 0.7152, 0.0722))) * (0.07 + pulse * 2.0), 1.0);
      }`,
  });

  /* ---------- leaves and berries at the spur tips ---------- */
  const leafGeo = new THREE.PlaneGeometry(0.2, 0.3, 4, 6);
  {
    const p = leafGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.45 - p.getY(i) ** 2 * 1.1 + Math.sin(p.getY(i) * 40) * Math.abs(p.getX(i)) * 0.06);
    leafGeo.translate(0, 0.15, 0);
    leafGeo.computeVertexNormals();
  }
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: 0x9db88a, map: leafShape(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.3, metalness: 0.35, envMapIntensity: 1.25,
    clearcoat: 0.6, clearcoatRoughness: 0.2,
  });
  leafMat.onBeforeCompile = (shader) => gloss(shader);
  leafMat.customProgramCacheKey = () => 'gloss';
  const perTip = detail ? 17 : 11, dummy = new THREE.Object3D();
  const foliage = (ends) => {
    const matrices = [], berries = [];
    ends.forEach((tip, t) => {
      for (let k = 0; k < perTip; k++) {
        dummy.position.copy(tip).add(new THREE.Vector3(rand(-0.28, 0.28), rand(-0.3, 0.2), rand(-0.28, 0.28)));
        dummy.rotation.set(rand(-1.4, 1.4), rand(0, TAU), rand(-1.4, 1.4));
        dummy.scale.setScalar(rand(0.5, 1.25));
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
      if (t % 10 === 0) for (let k = 0; k < 3; k++) berries.push([tip.clone().add(new THREE.Vector3(rand(-0.16, 0.16), rand(-0.4, -0.05), rand(-0.16, 0.16))), rand(0.5, 1.2), t]);
    });
    return { matrices, berries };
  };
  const berryGeo = new THREE.IcosahedronGeometry(0.032, 2);
  const berryMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const hues = [0x5ef2c8, 0xb98cff, 0xff7ac8, 0x6fc8ff].map((h) => new THREE.Color(h).multiplyScalar(1.7));

  /* ---------- the tree has a crown, a trunk of whole segments, and roots ---------- */
  const count = Math.ceil((top - floor) / SEGMENT), bottom = top - SEGMENT * count;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ring = (a, r, y) => V(Math.sin(a) * r, y, Math.cos(a) * r + 0.12);

  // an end of the tree: boughs growing away from the trunk (dir 1 = up, -1 = down)
  function cap(y, dir) {
    const geos = [], ends = [], wires = [];
    const bough = (points, r0, seg, sides) => {
      const made = spur(points, r0, 0.008, seg, sides);
      geos.push(made.geo);
      return made.curve;
    };
    // one tapering tip for the chain to run into
    const leader = bough([V(0, y - dir * 0.3, 0.12), V(0.05, y + dir * 0.7, 0.08), V(-0.03, y + dir * 1.55, 0.03), V(0, y + dir * 2.3, 0)], 0.47, 96, 48);
    // five boughs, evenly set, curling up round it like a cup
    for (let k = 0; k < 5; k++) {
      const a = k * (TAU / 5), lift = (k % 2) * 0.18;
      const main = bough([ring(a, 0.22, y - 0.25 + lift), ring(a + 0.2, 0.82, y + 0.35 + lift), ring(a + 0.45, 1.12, y + 1.05 + lift), ring(a + 0.72, 0.92, y + 1.6 + lift)], 0.17, 64, 22);
      ends.push(main.getPointAt(1), main.getPointAt(0.72));
    }
    // the trunk wires slip quietly into the tip
    loops.forEach((loop, i) => {
      const p = loop.getPoint(1).setY(y);
      const q = leader.getPointAt(0.3 + (i % 3) * 0.1);
      wires.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, V(p.x * 0.75, y + 0.45, p.z * 0.75), q), 30, 0.014, 6));
    });
    return { wood: mergeGeometries(geos), wire: mergeGeometries(wires), ends };
  }

  const root = new THREE.Group();
  const anchors = [];   // leaf tips, where water gathers
  function greenery(ends) {
    const { matrices, berries } = foliage(ends);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, matrices.length);
    const shade = new THREE.Color();
    matrices.forEach((m, i) => {
      leaves.setMatrixAt(i, m);
      leaves.setColorAt(i, shade.setScalar(0.45 + ((i * 0.618) % 1) * 0.75));   // some older, some catching light
    });
    const fruit = new THREE.InstancedMesh(berryGeo, berryMat, berries.length);
    berries.forEach(([p, s, t], i) => {
      dummy.position.copy(p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
      fruit.setMatrixAt(i, dummy.matrix);
      fruit.setColorAt(i, hues[t % 4]);
    });
    return [leaves, fruit];
  }
  for (let k = 0; k < count; k++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(woodGeo, wood), new THREE.Mesh(darkGeo, cable), new THREE.Mesh(litGeo, data), ...greenery(tips));
    g.position.y = top - SEGMENT * (k + 1);
    anchors.push(...tips.map((tip) => tip.clone().setY(tip.y + g.position.y)));
    root.add(g);
  }
  for (const [y, dir] of [[top, 1]]) {   // the roots live in the basement
    const end = cap(y, dir);
    root.add(new THREE.Mesh(end.wood, wood), new THREE.Mesh(end.wire, cable), ...greenery(end.ends));
  }
  scene.add(root);

  // the tree can be drawn from the crown downwards: only what is above this height shows
  const cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1000);
  for (const material of [wood, cable, leafMat, berryMat]) material.clippingPlanes = [cut];
  const pulses = root.children.flatMap((part) => part.children.filter((m) => m.material === data));
  const crown = top + 2.6;

  // points on the upper tree (bark and leaves), for the opening lettering to gather onto
  function sample(count) {
    root.updateMatrixWorld(true);
    const bark = [], leaves = [], v = new THREE.Vector3(), m = new THREE.Matrix4();
    const keep = (list) => { if (v.y > top - 8 && v.y < crown) list.push(v.x, v.y, v.z); };
    root.traverse((o) => {
      if (o.isInstancedMesh && o.material === leafMat) {
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); keep(leaves); }
      } else if (o.isMesh && o.material === wood) {
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); keep(bark); }
      }
    });
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const list = i % 5 < 2 ? leaves : bark, at = Math.floor(rand(0, list.length / 3)) * 3;
      for (let k = 0; k < 3; k++) out[i * 3 + k] = list[at + k] + (list === leaves ? rand(-0.12, 0.12) : 0);
    }
    return out;
  }

  return {
    wood, cable, anchors, sample, crown,
    // height: the tree shows only above this; -1000 shows all of it
    solidFrom(height) {
      cut.constant = -height;
      pulses.forEach((m) => (m.visible = height < -20));
    },
    // travel: how far the view has moved down the tree; angle: how far it has turned
    update(travel, angle) {
      root.position.y = travel;
      root.rotation.y = angle;
      root.visible = travel + top > -8 && travel + bottom < 8;
    },
  };
}
