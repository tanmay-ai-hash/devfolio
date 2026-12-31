// Has the heavy textures worked out in the background while the code and fonts arrive.
// Anything missing is simply worked out when the scene asks for it.
import { barkFinish, concreteFinish } from './pixels.js?v=3';

export const made = new Map();

// Each texture is cut into bands of rows, one worker apiece, so a machine with cores to spare uses them.
const SIZE = 512;
function band(job, from, to) {
  return new Promise((done) => {
    try {
      const worker = new Worker(new URL('./pixelworker.js?v=3', import.meta.url), { type: 'module' });
      const finish = (pixels) => { clearTimeout(giveUp); worker.terminate(); done(pixels); };
      const giveUp = setTimeout(finish, 9000);
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = () => finish();
      worker.postMessage([job, from, to]);
    } catch { done(); }
  });
}

export function prepare() {
  const cores = navigator.hardwareConcurrency || 4;
  // the bark is much the slowest, so it gets the most bands
  const share = { bark: Math.max(2, Math.min(cores - 2, 6)), wet: 2, dry: 2 };
  return Promise.all(Object.entries(share).map(async ([job, parts]) => {
    const edge = (k) => Math.round((SIZE * k) / parts);
    const bands = await Promise.all(Array.from({ length: parts }, (_, k) => band(job, edge(k), edge(k + 1))));
    if (bands.some((b) => !b)) return;
    const layers = bands[0].layers.map((first, l) => {
      const whole = new first.constructor(bands.reduce((sum, b) => sum + b.layers[l].length, 0));
      bands.reduce((at, b) => { whole.set(b.layers[l], at); return at + b.layers[l].length; }, 0);
      return whole;
    });
    made.set(job, (job === 'bark' ? barkFinish : concreteFinish)({ n: SIZE, layers }));
  }));
}
