// A small 2D-canvas echo of the landing page's tree: a bark of grey motes, boughs,
// and hexagonal chips pouring round it in three ribbons. Under reduced motion it is one still frame.
const TONES = ['#f2f2f2', '#cfcfcf', '#9a9a9a', '#6a6a6a', '#454545'];
const ACC = '#ff5a36';

export function startTree(canvas) {
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 11, frame = 0, w = 0, h = 0;
  const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  const tone = () => (rand() < 0.07 ? ACC : TONES[Math.floor(rand(0, TONES.length))]);
  const pointer = { x: -999, y: -999 };

  // positions in tree units: y runs from -1 (top) to 1 (foot)
  const bend = (y) => Math.sin(y * 3) * 0.05;
  const motes = [];
  for (let i = 0; i < 520; i++) {                       // trunk, flaring at the foot
    const y = rand(-0.72, 1), a = rand(0, 6.283), r = 0.055 + Math.max(0, y - 0.6) ** 2 * 0.9 + Math.max(0, -y) * -0.03;
    motes.push({ x: bend(y) + Math.sin(a) * r, y, z: Math.cos(a) * r, s: rand(0.005, 0.011), c: TONES[Math.floor(rand(1, 5))] });
  }
  for (let b = 0; b < 11; b++) {                        // boughs, each ending in a tuft
    const y0 = rand(-0.65, 0.25), a = b * 2.4, len = rand(0.28, 0.6), up = rand(0.14, 0.4);
    for (let i = 0; i < 70; i++) {
      const t = i < 34 ? i / 34 : 1, tuft = i < 34 ? 0.012 : 0.13;
      motes.push({
        x: bend(y0) + Math.sin(a) * len * t + rand(-tuft, tuft),
        y: y0 - up * t * t + rand(-tuft, tuft) * 0.7,
        z: Math.cos(a) * len * t + rand(-tuft, tuft),
        s: rand(0.005, i < 34 ? 0.01 : 0.017), c: i < 34 ? TONES[2] : tone(),
      });
    }
  }
  const chips = Array.from({ length: 190 }, (_, i) => ({
    lane: i % 3, at: rand(), r: 0.34 + (i % 3) * 0.12 + rand(-0.05, 0.05), jitter: rand(-0.05, 0.05), s: rand(0.01, 0.026), spin: rand(-1.5, 1.5), c: tone(),
  }));

  const hexagon = (x, y, r, turn) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = turn + (i * Math.PI) / 3;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.fill();
  };

  function draw(ms) {
    const t = ms / 1000, half = Math.min(h * 0.46, w * 0.52), cx = w / 2, cy = h / 2;
    const sin = Math.sin(t * 0.16), cos = Math.cos(t * 0.16);
    ctx.clearRect(0, 0, w, h);
    const put = (x, y, z, size, colour, turn) => {
      const depth = 2.4 / (2.4 - z);
      let px = cx + x * half * depth, py = cy + y * half * depth;
      const dx = px - pointer.x, dy = py - pointer.y, d = Math.hypot(dx, dy);
      if (d < 70 && d > 0) { const push = (1 - d / 70) * 22; px += (dx / d) * push; py += (dy / d) * push; }
      ctx.globalAlpha = Math.min(1, Math.max(0.16, 0.62 + z * 0.8));
      ctx.fillStyle = colour;
      hexagon(px, py, Math.max(0.7, size * half * depth), turn);
    };
    for (const m of motes) put(m.x * cos + m.z * sin, m.y, m.z * cos - m.x * sin, m.s, m.c, 0);
    for (const p of chips) {
      const y = ((p.at + t * 0.028) % 1) * 2.2 - 1.1, a = p.lane * 2.094 + y * 3 + t * 0.22;
      put(Math.sin(a) * p.r, y + p.jitter, Math.cos(a) * p.r, p.s, p.c, t * p.spin);
    }
    ctx.globalAlpha = 1;
    if (!calm.matches) frame = requestAnimationFrame(draw);
  }

  function run() {
    cancelAnimationFrame(frame);
    const box = canvas.getBoundingClientRect();
    if (document.hidden || !box.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = box.width; h = box.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (calm.matches) draw(0);
    else frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(run).observe(canvas);
  calm.addEventListener('change', run);
  document.addEventListener('visibilitychange', run);
  addEventListener('pointermove', (e) => {
    if (calm.matches) return;
    const box = canvas.getBoundingClientRect();
    pointer.x = e.clientX - box.left; pointer.y = e.clientY - box.top;
  }, { passive: true });
}
