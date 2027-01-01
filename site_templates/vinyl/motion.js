// Vinyl: the record spins faster as you scroll and can be dragged, covers are drawn from the accent.
(function () {
  var doc = document.documentElement, reduce = DF.reduce, preview = DF.preview, accent = DF.accent;

  DF.fit(0.68);


  function prepare(c) {
    var r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return null;
    if (c.width !== Math.round(w * r)) { c.width = w * r; c.height = h * r; }
    var g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0);
    return { g: g, w: w, h: h };
  }

  var WAX = '#17161a';
  // one abstract cover per record: arcs, stripes or a rising sun
  function cover(c) {
    var p = prepare(c);
    if (!p) return;
    var g = p.g, w = p.w, h = p.h, n = +c.dataset.seed;
    g.fillStyle = WAX; g.fillRect(0, 0, w, h);
    if (n % 3 === 0) {
      for (var i = 9; i > 0; i--) { g.fillStyle = i % 2 ? accent : WAX; g.beginPath(); g.arc(w, h, w * 0.15 * i, 0, 6.283); g.fill(); }
    } else if (n % 3 === 1) {
      g.fillStyle = accent; g.beginPath(); g.arc(w * 0.5, h * 0.46, w * 0.3, 0, 6.283); g.fill();
      g.fillStyle = WAX;
      for (var k = 0; k < 6; k++) g.fillRect(0, h * (0.48 + k * 0.055), w, h * (0.008 + k * 0.006));
      g.fillStyle = '#f3f0ea'; g.fillRect(0, h * 0.82, w, h * 0.012);
    } else {
      g.lineWidth = w * 0.035;
      for (var s = -10; s < 14; s++) { g.strokeStyle = s % 4 ? DF.fade('#f3f0ea', 0.13) : accent; g.beginPath(); g.moveTo(s * w * 0.11, h); g.lineTo(s * w * 0.11 + w * 0.6, 0); g.stroke(); }
    }
  }
  function covers() { document.querySelectorAll('canvas.cover').forEach(cover); }
  covers();
  addEventListener('resize', covers);

  // the record: a steady turn, a push from scrolling, and your hand
  var spin = document.querySelector('.spin'), angle = 0, push = 0, held = null, lastY = scrollY;
  function aim(e) { var b = spin.parentElement.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 57.296; }
  spin.addEventListener('pointerdown', function (e) { held = aim(e); spin.setPointerCapture(e.pointerId); });
  spin.addEventListener('pointermove', function (e) { if (held === null) return; var a = aim(e), d = ((a - held + 540) % 360) - 180; angle += d; push = d * 30; held = a; });
  ['pointerup', 'pointercancel'].forEach(function (n) { spin.addEventListener(n, function () { held = null; }); });

  var spectrum = document.querySelector('.spectrum'), mouse = -999;
  addEventListener('pointermove', function (e) { mouse = e.clientX; });
  var bar = document.querySelector('.seek i'), name = document.querySelector('.playing b');
  var parts = Array.prototype.map.call(document.querySelectorAll('[data-title]'), function (el) { return [el, el.dataset.title]; });

  function wave(t) {
    if (spectrum.getBoundingClientRect().bottom < 0) return;
    var p = prepare(spectrum);
    if (!p) return;
    var g = p.g, step = 11;
    g.clearRect(0, 0, p.w, p.h);
    for (var i = 0; i * step < p.w; i++) {
      var x = i * step, near = Math.max(0, 1 - Math.abs(x - mouse) / 170);
      var v = 0.16 + 0.34 * Math.abs(Math.sin(i * 0.37 + t * 2.1) * Math.sin(i * 0.11 - t * 1.3)) + near * 0.45 + Math.min(0.3, Math.abs(push) / 900) * Math.abs(Math.sin(i * 1.7 + t * 9));
      g.fillStyle = i % 5 && near < 0.3 ? DF.fade(DF.fg, 0.28) : accent;
      g.fillRect(x + 2, p.h - Math.min(1, v) * p.h, step - 5, p.h);
    }
  }

  // the player bar steps aside while it would cover the opening buttons
  var player = document.querySelector('.playing'), acts = document.querySelector('.acts');
  function clear() {
    if (!acts) return;
    var a = acts.getBoundingClientRect(), b = player.getBoundingClientRect();
    player.classList.toggle('away', a.bottom > b.top - 8 && a.top < b.bottom + 8 && a.right > b.left - 8 && a.left < b.right + 8);
  }

  var then = 0;
  function frame(now) {
    var dt = Math.min((now - then) / 1000, 0.05) || 0; then = now;
    push += (scrollY - lastY) * 3; lastY = scrollY;
    push = Math.max(-900, Math.min(900, push * Math.pow(0.08, dt)));
    if (held === null) angle += (40 * DF.rate + (DF.calm ? 0 : push)) * dt;
    spin.style.transform = 'rotate(' + angle + 'deg)';
    if (DF.fx) wave(now / 1000 * DF.rate);
    clear();
    var all = doc.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (all > 0 ? scrollY / all : 0) + ')';
    var here = 'Intro';
    parts.forEach(function (s) { var el = s[0]; if (el.getBoundingClientRect().top < innerHeight * 0.5) here = s[1]; });
    if (name.textContent !== here) name.textContent = here;
    if (!reduce) requestAnimationFrame(frame);
  }
  if (reduce) ['scroll', 'resize', 'load'].forEach(function (n) { addEventListener(n, function () { requestAnimationFrame(frame); }, { passive: true }); });   // no motion: draw only what comes into view
  requestAnimationFrame(frame);

  DF.reveal();
})();
