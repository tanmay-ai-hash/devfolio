// The slow sums behind the drawn textures. No page and no three.js here, so that
// background workers can do them side by side (pixelworker.js).
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
// the noise asks for the same lattice points millions of times while the textures are drawn,
// so each one is worked out once and remembered
const SIDE = 1024, lattice = new Float64Array(SIDE * SIDE).fill(-1);
function corner(a, b) {
  if (a >= SIDE || b >= SIDE) return hash(a, b);
  const i = a * SIDE + b;
  return lattice[i] < 0 ? (lattice[i] = hash(a, b)) : lattice[i];
}
function noise(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  let a = xi % px, b = yi % py;
  if (a < 0) a += px;
  if (b < 0) b += py;
  const a1 = a + 1 >= px ? a + 1 - px : a + 1, b1 = b + 1 >= py ? b + 1 - py : b + 1;
  return (corner(a, b) * (1 - u) + corner(a1, b) * u) * (1 - v) + (corner(a, b1) * (1 - u) + corner(a1, b1) * u) * v;
}
export function fbm(x, y, px = 8, py = 8) {
  let sum = 0, amp = 0.5;
  for (let o = 0; o < 4; o++) { const f = 2 ** o; sum += amp * noise(x * f, y * f, px * f, py * f); amp *= 0.5; }
  return sum;
}

const smooth = (x, min, max) => { const t = Math.min(1, Math.max(0, (x - min) / (max - min))); return t * t * (3 - 2 * t); };

// Bark breaks into long plates with fissures between them. Each plate belongs to the nearest of a
// jittered, wrapping grid of points; a fissure runs wherever two points are about as near.
let gap = 0, plate = 0;
function plates(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let first = 9, second = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, a = ((cx % px) + px) % px, b = ((cy % py) + py) % py;
    const d = Math.hypot(cx + corner(a + 200, b + 200) - x, cy + corner(a + 400, b + 400) - y);
    if (d < first) { second = first; first = d; plate = corner(a + 600, b + 600); } else if (d < second) second = d;
  }
  gap = second - first;
}

// tree bark: normal, roughness and colour maps. One tile is about twice as tall on the tree as it
// is wide, so everything is drawn squat here and comes out long and upright there
export function barkBand(from, to) {
  const size = 512, H = new Float32Array(size * (to - from));
  const rough = new Uint8ClampedArray(H.length * 4), colour = new Uint8ClampedArray(H.length * 4);
  for (let y = from; y < to; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, at = (y - from) * size + x, i = at * 4;
    const wander = (fbm(u * 6, v * 6, 6, 6) - 0.47) * 1.5 + (fbm(u * 26, v * 22, 26, 22) - 0.47) * 0.45;
    plates(u * 8 + wander, v * 5 + (fbm(u * 5 + 3, v * 9, 5, 9) - 0.47) * 1.1, 8, 5);
    const face = smooth(gap, 0.02, 0.16 + fbm(u * 11, v * 7, 11, 7) * 0.34);   // 0 deep in a fissure, 1 on a plate
    const flake = fbm(u * 22, v * 18, 22, 18) - 0.47;
    const fibre = fbm(u * 64, v * 9, 64, 9) - 0.47;
    const grain = fbm(u * 110, v * 90, 110, 90) - 0.47;
    const ledge = (1 - smooth(Math.abs(fbm(u * 8, v * 30, 8, 30) - 0.47), 0, 0.022)) * face;   // cross-cracks
    H[at] = face * (0.6 + plate * 0.22) + flake * 0.42 + fibre * 0.26 + grain * 0.2 - ledge * 0.16;

    const moss = smooth(fbm(u * 5 + 1, v * 3 + 5, 5, 3), 0.54, 0.64) * smooth(grain + flake, -0.04, 0.1) * face;
    const tone = (0.76 + plate * 0.42) * (1 + grain * 0.9 + fibre * 0.7 + flake * 0.6) * (1 - ledge * 0.4);
    const depth = face * face * 0.75 + face * 0.25;
    for (let c = 0; c < 3; c++) {
      const wood = [138, 120, 100][c] * tone;
      const value = [24, 18, 14][c] + (wood - [24, 18, 14][c]) * depth;
      colour[i + c] = value + ([168, 176, 146][c] * (1 + grain) - value) * moss * 0.75;
    }
    colour[i + 3] = 255;
    rough[i] = rough[i + 1] = rough[i + 2] = (0.97 - face * 0.14 - moss * 0.05 + grain * 0.2) * 255;
    rough[i + 3] = 255;
  }
  return { n: size, layers: [rough, colour, H] };
}
export function barkFinish({ n: size, layers: [rough, colour, H] }) {
  const normal = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = y * size, i = (row + x) * 4;
    const dx = (H[row + ((x + 1) % size)] - H[row + ((x + size - 1) % size)]) * 6;
    const dy = (H[((y + 1) % size) * size + x] - H[((y + size - 1) % size) * size + x]) * 6;
    const len = Math.hypot(dx, dy, 1);
    normal[i] = (-dx / len) * 127 + 128; normal[i + 1] = (dy / len) * 127 + 128; normal[i + 2] = (1 / len) * 127 + 128; normal[i + 3] = 255;
  }
  return { n: size, layers: [normal, rough, colour] };
}
export const barkPixels = () => barkFinish(barkBand(0, 512));

// concrete, with water standing in the hollows
export function concreteBand(wet, from, to) {
  const n = 512, count = n * (to - from);
  const images = [0, 1, 3].map(() => ({ data: new Uint8ClampedArray(count * 4) }));
  const height = new Float32Array(count), water = new Float32Array(count);
  const put = (k, i, r, g, b) => { const d = images[k].data, j = i * 4; d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = 255; };
  for (let y = from; y < to; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y - from) * n + x;
    const grain = fbm(u * 64, v * 64, 64, 64), stain = fbm(u * 7, v * 7, 7, 7);
    const crack = Math.max(0, 1 - Math.abs(fbm(u * 9 + stain * 2, v * 9, 9, 9) - 0.47) * 70);
    const slab = Math.min((u * 8) % 1, (v * 8) % 1) < 0.012 ? 1 : 0;
    const pool = wet ? smooth(fbm(u * 11 + 4, v * 11 + 9, 11, 11), 0.45, 0.49) : 0;
    height[i] = grain * 0.5 + stain * 0.6 - crack * 0.5 - slab * 0.6;
    water[i] = pool;
    const shade = (60 + stain * 120 + grain * 50 - crack * 60 - slab * 45) * (1 - pool * 0.55);
    const moss = smooth(fbm(u * 5 + 2, v * 5, 5, 5), 0.5, 0.62);
    put(0, i, shade * (1 - moss * 0.35), shade * 1.02, shade * (1.08 - moss * 0.45));
    const r = (0.9 - stain * 0.35) * (1 - pool) + 0.05 * pool;
    put(1, i, r * 255, r * 255, r * 255);
    put(2, i, pool * 255, pool * 255, pool * 255);
  }
  return { n, layers: [...images.map((i) => i.data), height, water] };
}
export function concreteFinish({ n, layers: [colour, rough, pools, height, water] }) {
  const normal = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const k = 2.2 * (1 - water[i]);
    const row = y * n;
    const dx = (height[row + ((x + 1) % n)] - height[row + ((x + n - 1) % n)]) * k, dy = (height[((y + 1) % n) * n + x] - height[((y + n - 1) % n) * n + x]) * k, len = Math.hypot(dx, dy, 1);
    normal[i * 4] = (-dx / len) * 127 + 128; normal[i * 4 + 1] = (dy / len) * 127 + 128; normal[i * 4 + 2] = (1 / len) * 127 + 128; normal[i * 4 + 3] = 255;
  }
  return { n, layers: [colour, rough, normal, pools] };
}
export const concretePixels = (wet) => concreteFinish(concreteBand(wet, 0, 512));
