// Orbit: a planet and its ring drawn grain by grain, with the skills riding round it. No libraries.
(function () {
  var doc = document.documentElement, reduce = DF.reduce, preview = DF.preview, accent = DF.accent;

  DF.fit(0.72);


  function prepare(canvas) {
    var r = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * r; canvas.height = h * r;
    var g = canvas.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    return { g: g, w: w, h: h };
  }

  var sky = document.querySelector('.sky'), planet = document.querySelector('.planet');
  var moons = document.querySelectorAll('.moon');
  var S, P, stars = [];
  // the planet is points on a sphere, spread evenly; the ring is a flat band of dust
  var ball = [], ring = [], N = 2600;
  for (var i = 0; i < N; i++) {
    var y = 1 - 2 * (i + 0.5) / N, s = Math.sqrt(1 - y * y), a = i * 2.39996;
    var band = Math.sin(y * 11 + Math.sin(a * 2 + y * 4) * 1.6);
    ball.push({ x: Math.cos(a) * s, y: y, z: Math.sin(a) * s, hot: band > 0.35, size: 0.7 + Math.random() * 0.9 });
  }
  for (var k = 0; k < 1100; k++) ring.push({ a: Math.random() * 6.283, r: 1.34 + Math.pow(Math.random(), 1.5) * 0.52, h: (Math.random() - 0.5) * 0.04, hot: Math.random() < 0.34 });

  function size() {
    S = prepare(sky);
    if (planet) P = prepare(planet);
    stars = [];
    for (var i = 0; i < Math.min(260, S.w * S.h / 6000); i++) stars.push({ x: Math.random() * S.w, y: Math.random() * S.h, z: Math.random(), hot: Math.random() < 0.08 });
  }
  size();
  addEventListener('resize', size);

  var tilt = { x: 0, y: 0 }, want = { x: 0, y: 0 };
  addEventListener('pointermove', function (e) { want.x = e.clientX / innerWidth - 0.5; want.y = e.clientY / innerHeight - 0.5; });

  function draw(t) {
    var g = S.g;
    g.clearRect(0, 0, S.w, S.h);
    stars.forEach(function (s) {
      var y = ((s.y - scrollY * (0.04 + s.z * 0.16)) % S.h + S.h) % S.h;
      g.globalAlpha = 0.18 + s.z * 0.6 * (0.7 + 0.3 * Math.sin(t * 1.3 + s.x));
      g.fillStyle = s.hot ? accent : DF.fg;
      g.fillRect(s.x, y, 0.6 + s.z * 1.4, 0.6 + s.z * 1.4);
    });
    g.globalAlpha = 1;
    if (!P || planet.getBoundingClientRect().bottom < 0) return;

    g = P.g;
    g.clearRect(0, 0, P.w, P.h);
    tilt.x += (want.x - tilt.x) * 0.05; tilt.y += (want.y - tilt.y) * 0.05;
    var cx = P.w / 2, cy = P.h / 2, R = Math.min(P.w, P.h) * 0.285;
    var spin = t * 0.14 + tilt.x * 1.1 + scrollY * 0.0016;
    var lean = -0.42 + tilt.y * 0.5, roll = -0.28;
    var cl = Math.cos(lean), sl = Math.sin(lean), cr = Math.cos(roll), sr = Math.sin(roll);
    function place(x, y, z) {
      var y2 = y * cl - z * sl, z2 = y * sl + z * cl;
      var f = 1 + z2 * 0.14;
      return { x: cx + (x * cr - y2 * sr) * R * f, y: cy + (x * sr + y2 * cr) * R * f, z: z2, f: f };
    }
    var halo = g.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 1.72);
    halo.addColorStop(0, accent); halo.addColorStop(1, 'transparent');
    g.globalAlpha = 0.16; g.fillStyle = halo; g.fillRect(0, 0, P.w, P.h);

    function dust(front) {
      ring.forEach(function (d) {
        var a = d.a + t * 0.2 / d.r, p = place(Math.cos(a) * d.r, d.h, Math.sin(a) * d.r);
        if ((p.z >= 0) !== front) return;
        if (!front && Math.hypot(p.x - cx, p.y - cy) < R) return;   // hidden behind the planet
        g.globalAlpha = front ? 0.85 : 0.38;
        g.fillStyle = d.hot ? accent : DF.fg;
        g.fillRect(p.x, p.y, 1.4 * p.f, 1.4 * p.f);
      });
    }
    dust(false);
    var cs = Math.cos(spin), ss = Math.sin(spin);
    ball.forEach(function (b) {
      var x = b.x * cs + b.z * ss, z = b.z * cs - b.x * ss, p = place(x, b.y, z);
      if (p.z < -0.05) return;
      var light = Math.max(0, x * -0.55 + b.y * -0.5 + z * 0.66);   // sun up and to the left
      g.globalAlpha = DF.light ? 0.95 - light * 0.6 : 0.2 + light * 0.8;
      g.fillStyle = b.hot ? accent : DF.fg;
      var d = b.size * (0.9 + light) * (R / 170 + 0.55);
      g.fillRect(p.x - d / 2, p.y - d / 2, d, d);
    });
    dust(true);
    g.globalAlpha = 1;

    var wide = P.w / 2;
    moons.forEach(function (m, i) {
      var a = i / moons.length * 6.283 + t * 0.16, orbit = i % 2 ? 1.72 : 1.5;
      var p = place(Math.cos(a) * orbit, (i % 2 ? 0.28 : -0.22) * Math.sin(a * 2 + i), Math.sin(a) * orbit);
      var half = m.offsetWidth / 2;
      var x = Math.max(half + 2, Math.min(wide * 2 - half - 2, p.x));
      m.style.transform = 'translate(' + (x - half) + 'px,' + (p.y - m.offsetHeight / 2) + 'px) scale(' + (0.86 + p.z * 0.1) + ')';
      m.style.opacity = p.z < 0 && Math.hypot(p.x - cx, p.y - cy) < R * 1.05 ? 0 : 0.55 + Math.max(0, p.z) * 0.3;
      m.style.zIndex = p.z > 0 ? 2 : 0;
    });
  }

  if (reduce) ['scroll', 'resize'].forEach(function (n) { addEventListener(n, function () { requestAnimationFrame(function () { draw(0); }); }, { passive: true }); });   // no motion: draw only what comes into view
  if (reduce) draw(0);
  else (function loop(now) { draw((now || 0) / 1000 * DF.rate); requestAnimationFrame(loop); })();

  // cards lean towards the pointer
  if (DF.hover) {
    document.querySelectorAll('.panel').forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        var b = c.getBoundingClientRect();
        c.style.setProperty('--ry', ((e.clientX - b.left) / b.width - 0.5) * 5 + 'deg');
        c.style.setProperty('--rx', -((e.clientY - b.top) / b.height - 0.5) * 5 + 'deg');
      });
      c.addEventListener('pointerleave', function () { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
    });
  }

  DF.reveal();
})();

// counting numbers, and the skills as a constellation that reaches for the pointer
(function () {
  var reduce = DF.reduce, accent = DF.accent;
  DF.count();

  var c = document.querySelector('.stars');
  if (!c) return;
  var names = Array.prototype.map.call(document.querySelectorAll('.skills li'), function (li) { return li.textContent; }), g = c.getContext('2d'), w = 0, h = 0, pts = [], mouse = { x: -999, y: -999 };
  function build() {
    w = c.clientWidth; h = c.clientHeight;
    if (!w) return;
    var r = Math.min(devicePixelRatio || 1, 2);
    c.width = w * r; c.height = h * r; g.setTransform(r, 0, 0, r, 0, 0);
    var cols = Math.max(2, Math.ceil(Math.sqrt(names.length * w / h))), rows = Math.ceil(names.length / cols);
    pts = names.map(function (n, i) { return { n: n, x: ((i % cols) + 0.25 + 0.5 * ((i * 0.618) % 1)) * w / cols, y: (Math.floor(i / cols) + 0.3 + 0.4 * ((i * 0.381) % 1)) * h / rows, p: i * 1.7, big: true }; });
    for (var i = 0; i < w / 14; i++) pts.push({ x: (i * 97.3) % w, y: (i * 53.9) % h, p: i, big: false });
  }
  function draw(t) {
    if (!w) return;
    g.clearRect(0, 0, w, h);
    var now = pts.map(function (p) { return { n: p.n, big: p.big, x: p.x + Math.sin(t * 0.5 + p.p) * (p.big ? 10 : 4), y: p.y + Math.cos(t * 0.4 + p.p) * (p.big ? 8 : 4) }; });
    var bright = now.filter(function (p) { return p.big; });
    bright.forEach(function (a, i) {
      var b = bright[i + 1];
      if (b) { g.strokeStyle = DF.fade(DF.fg, 0.2); g.lineWidth = 1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    });
    now.forEach(function (p) {
      var near = Math.max(0, 1 - Math.hypot(p.x - mouse.x, p.y - mouse.y) / 170);
      if (near > 0) { g.globalAlpha = near * 0.7; g.strokeStyle = accent; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(mouse.x, mouse.y); g.stroke(); }
      g.globalAlpha = p.big ? 1 : 0.35 + near * 0.6;
      g.fillStyle = p.big || near > 0.2 ? accent : DF.fg;
      g.beginPath(); g.arc(p.x, p.y, p.big ? 4 + near * 5 : 1.2, 0, 6.283); g.fill();
      if (p.big) {
        g.fillStyle = DF.fg; g.font = '600 ' + Math.round((w < 600 ? 13 : 18) + near * 8) + 'px ' + getComputedStyle(document.body).fontFamily;
        var left = p.x + g.measureText(p.n).width + 16 > w;
        g.textAlign = left ? 'right' : 'left';
        g.fillText(p.n, p.x + (left ? -12 : 12), p.y + 6);
      }
    });
    g.globalAlpha = 1;
  }
  c.addEventListener('pointermove', function (e) { var b = c.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; });
  c.addEventListener('pointerleave', function () { mouse.x = mouse.y = -999; });
  build();
  addEventListener('resize', build);
  if (reduce) { addEventListener('resize', function () { draw(0); }); return draw(0); }
  requestAnimationFrame(function loop(now) { var b = c.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight) draw(now / 1000 * DF.rate); requestAnimationFrame(loop); });
})();
