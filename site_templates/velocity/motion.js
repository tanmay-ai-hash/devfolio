// Velocity: everything answers to how fast you scroll. No libraries.
(function () {
  var doc = document.documentElement, reduce = DF.reduce, preview = DF.preview, accent = DF.accent;

  DF.fit(0.72, function (head, long) { head.style.fontStretch = long ? '100%' : ''; });


  // the statement is read word by word as it passes
  var say = document.querySelector('.say'), words = [];
  if (say && !reduce) {
    words = DF.words(say, 'w');
  }

  DF.reveal();

  // speed lines behind the hero
  var canvas = document.querySelector('.field'), g = canvas && canvas.getContext('2d'), lines = [], W = 0, H = 0;
  function size() {
    if (!g) return;
    var r = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * r; canvas.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
    lines = [];
    for (var i = 0; i < Math.min(130, W / 9); i++) lines.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), hot: Math.random() < 0.14 });
  }
  function draw(dt, v) {
    if (!g) return;
    g.clearRect(0, 0, W, H);
    var glow = g.createRadialGradient(W * 0.82, H * 0.2, 0, W * 0.82, H * 0.2, Math.max(W, H) * 0.6);
    glow.addColorStop(0, accent); glow.addColorStop(1, 'transparent');
    g.globalAlpha = DF.light ? 0.3 : 0.2; g.fillStyle = glow; g.fillRect(0, 0, W, H);
    lines.forEach(function (s) {
      var speed = 60 + s.z * 520 + v * 1900 * (0.3 + s.z);
      s.x -= speed * dt;
      var long = 14 + s.z * 90 + v * 260;
      if (s.x + long < 0) { s.x = W + Math.random() * 200; s.y = Math.random() * H; }
      g.globalAlpha = 0.1 + s.z * (s.hot ? 0.75 : 0.3);
      g.strokeStyle = s.hot ? accent : DF.fg;
      g.lineWidth = 0.6 + s.z * 1.8;
      g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x + long, s.y - long * 0.12); g.stroke();
    });
    g.globalAlpha = 1;
  }
  size();
  addEventListener('resize', size);

  // the tickers: moved by hand every frame, so the extra speed from scrolling is smooth,
  // capped, and fades away. Kept in its own function so its variables clash with nothing.
  (function marquee() {
    if (reduce) return;
    var BASE = 55 * DF.rate, MAX_BOOST = DF.calm ? 1 : 900;   // pixels per second
    var tracks = Array.prototype.map.call(document.querySelectorAll('.track'), function (t) { return { el: t, x: 0, dir: +t.dataset.dir }; });
    var was = scrollY, then = performance.now(), boost = 0;
    requestAnimationFrame(function tick(now) {
      var dt = Math.min((now - then) / 1000, 0.05); then = now;
      var speed = dt > 0 ? Math.abs(scrollY - was) / dt : 0; was = scrollY;
      boost += (Math.min(speed * 0.35, MAX_BOOST) - boost) * Math.min(dt * 5, 1);
      tracks.forEach(function (t) {
        var w = t.el.firstElementChild.offsetWidth;
        if (!w) return;
        t.x += t.dir * (BASE + boost) * dt;
        t.x = ((t.x % w) - w) % w;
        t.el.style.transform = 'translate3d(' + t.x + 'px,0,0)';
        t.el.style.fontStretch = (100 + boost / MAX_BOOST * 25) + '%';
      });
      requestAnimationFrame(tick);
    });
  })();

  var arts = document.querySelectorAll('.art');
  var lastY = scrollY, last = performance.now(), v = 0;

  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    var y = scrollY, speed = dt > 0 ? (y - lastY) / dt : 0; lastY = y;
    if (!DF.calm) v += (Math.min(Math.abs(speed) / 2600, 1) - v) * Math.min(dt * 6, 1);
    doc.style.setProperty('--v', v.toFixed(3));
    if (y < innerHeight) draw(dt * DF.rate, v);
    arts.forEach(function (a) {
      var r = a.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) a.style.setProperty('--shift', ((r.top / innerHeight) * 9).toFixed(2));
    });
    if (words.length) {
      var box = say.getBoundingClientRect(), lit = (innerHeight * 0.88 - box.top) / (innerHeight * 0.45 + box.height * 0.4) * words.length;
      words.forEach(function (w, i) { w.style.opacity = i < lit ? 1 : 0.16; });
    }
    requestAnimationFrame(frame);
  }
  if (reduce) addEventListener('resize', function () { draw(0, 0); });
  if (reduce) draw(0, 0); else requestAnimationFrame(frame);
})();

// entrance, counting numbers and the pointer
(function () {
  var reduce = DF.reduce;
  var anim = document.documentElement.classList.contains('anim');
  var h1 = document.querySelector('.hero h1');
  if (h1 && anim) {
    DF.words(h1, 'wd').forEach(function (s, i) { s.style.setProperty('--n', i); });
  }
  DF.count();
  var ring = document.querySelector('.ring');
  if (!ring || !DF.hover) return;
  var at = { x: -100, y: -100 }, now = { x: -100, y: -100 };
  addEventListener('pointermove', function (e) { at.x = e.clientX; at.y = e.clientY; });
  (function follow() { now.x += (at.x - now.x) * 0.2; now.y += (at.y - now.y) * 0.2; ring.style.transform = 'translate(' + now.x + 'px,' + now.y + 'px)'; requestAnimationFrame(follow); })();
  document.querySelectorAll('.art').forEach(function (a) {
    var linked = a.closest('.card').querySelector('a.go');
    a.addEventListener('pointerenter', function () { if (linked) ring.classList.add('on'); });
    a.addEventListener('pointermove', function (e) { var b = a.getBoundingClientRect(); a.style.setProperty('--tx', ((e.clientX - b.left) / b.width - 0.5) * 34 + 'deg'); a.style.setProperty('--ty', -((e.clientY - b.top) / b.height - 0.5) * 34 + 'deg'); });
    a.addEventListener('pointerleave', function () { ring.classList.remove('on'); a.style.removeProperty('--tx'); a.style.removeProperty('--ty'); });
    a.addEventListener('click', function () { if (linked) linked.click(); });
  });
})();
