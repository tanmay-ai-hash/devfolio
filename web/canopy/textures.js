// Every texture is drawn on a canvas at load time, so there are no image files to ship.
// All noise tiles, which lets the tree repeat for ever without a seam.
import * as THREE from 'three';

import { fbm, barkPixels } from './pixels.js?v=3';
import { made } from './pixelstore.js?v=3';
export { fbm };

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
function texture(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

// Furrowed bark: colour, relief and roughness
export function barkSurface() {
  const { n, layers } = made.get('bark') ?? barkPixels();
  const [normalMap, roughnessMap, map] = layers.map((pixels) => {
    const [c, g] = canvas(n);
    g.putImageData(new ImageData(pixels, n, n), 0, 0);
    const t = texture(c, [3, 5]);
    t.anisotropy = 8;
    return t;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap, roughnessMap };
}

// A toothed leaf with a midrib, side veins and a mottled blade
export function leafShape() {
  const [c, g] = canvas(256);
  const edge = (side) => {
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, half = Math.sin(Math.PI * Math.pow(t, 0.82)) * 80 * (1 - t * 0.14);
      points.push([128 + side * (half - (i % 2) * 5 * Math.sin(Math.PI * t)), 252 - t * 248]);
    }
    return points;
  };
  g.beginPath();
  [...edge(1), ...edge(-1).reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.save();
  g.clip();
  const shade = g.createLinearGradient(40, 0, 216, 0);
  shade.addColorStop(0, '#a8a8a8'); shade.addColorStop(0.49, '#d8d8d8'); shade.addColorStop(0.51, '#bdbdbd'); shade.addColorStop(1, '#989898');
  g.fillStyle = shade; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {   // blotches
    g.fillStyle = i % 2 ? '#ffffff12' : '#00000018';
    g.beginPath(); g.arc((i * 97.3) % 256, (i * 57.9) % 256, 1 + (i % 5), 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(128, 254); g.lineTo(128, 10); g.stroke();
  for (let y = 58; y < 232; y += 28) for (const s of [-1, 1]) {
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(128, y + 18); g.quadraticCurveTo(128 + s * 34, y + 2, 128 + s * 76, y - 30); g.stroke();
    g.lineWidth = 0.8;
    for (const k of [0.4, 0.65]) { g.beginPath(); g.moveTo(128 + s * 76 * k, y + 18 - 48 * k); g.lineTo(128 + s * (76 * k + 16), y + 14 - 48 * k); g.stroke(); }
  }
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
