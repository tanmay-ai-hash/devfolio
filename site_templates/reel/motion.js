// Reel: scrolling down runs the film sideways, and every scene is a little moving picture.
(function () {
  var doc = document.documentElement, reduce = DF.reduce, preview = DF.preview, accent = DF.accent;

  DF.fit(0.68);
  if (document.fonts) document.fonts.ready.then(measure);


  function prepare(c) {
    var r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * r)) { c.width = w * r; c.height = h * r; }
    var g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0);
    return { g: g, w: w, h: h };
  }
  function seen(el) { var b = el.getBoundingClientRect(); return b.width && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; }

  // slow beams of projector light behind the title
  var light = document.querySelector('.light');
  function beams(t) {
    var p = prepare(light), g = p.g;
    g.clearRect(0, 0, p.w, p.h);
    g.globalCompositeOperation = DF.light ? 'source-over' : 'lighter';
    [[0.18, 0.3, 0.55, accent, 0.42], [0.82, 0.7, 0.5, accent, 0.3], [0.55, 0.15, 0.4, '#ffffff', 0.09]].forEach(function (s, i) {
      var x = p.w * (s[0] + 0.12 * Math.sin(t * 0.23 + i * 2)), y = p.h * (s[1] + 0.12 * Math.cos(t * 0.19 + i)), R = Math.max(p.w, p.h) * s[2];
      var glow = g.createRadialGradient(x, y, 0, x, y, R);
      glow.addColorStop(0, s[3]); glow.addColorStop(1, 'transparent');
      g.globalAlpha = s[4]; g.fillStyle = glow; g.fillRect(0, 0, p.w, p.h);
    });
    g.globalAlpha = DF.light ? 0.25 : 0.05; g.fillStyle = '#ffffff';
    for (var i = 0; i < 7; i++) { var bx = p.w * ((i * 0.17 + t * 0.008) % 1); g.beginPath(); g.moveTo(p.w * 0.5, -40); g.lineTo(bx - 40, p.h); g.lineTo(bx + 40, p.h); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // each scene: a sky, a sun and ridges that move, different for every project
  var shots = document.querySelectorAll('.shot canvas');
  function scene(c, t) {
    var p = prepare(c), g = p.g, w = p.w, h = p.h, n = +c.dataset.seed;
    var sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0c0c0e'); sky.addColorStop(1, '#232024');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    var sx = w * (0.22 + ((n * 0.31) % 0.56)) + Math.sin(t * 0.2 + n) * w * 0.04, sy = h * (0.38 + 0.06 * Math.sin(t * 0.3 + n));
    var sun = g.createRadialGradient(sx, sy, h * 0.06, sx, sy, h * 0.75);
    sun.addColorStop(0, accent); sun.addColorStop(0.3, accent); sun.addColorStop(0.31, 'rgba(255,255,255,.08)'); sun.addColorStop(1, 'transparent');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    for (var k = 0; k < 3; k++) {
      g.fillStyle = ['#3a363a', '#232125', '#0b0b0c'][k];
      g.beginPath(); g.moveTo(0, h);
      for (var x = 0; x <= w + 8; x += 8) g.lineTo(x, h * (0.6 + k * 0.13) + Math.sin(x / (70 - k * 15) + n * 2 + k + t * (0.12 + k * 0.1)) * h * 0.06 + Math.sin(x / 23 + n + k * 3) * h * 0.018);
      g.lineTo(w, h); g.fill();
    }
  }

  var work = document.querySelector('.film'), strip = document.querySelector('.strip'), pin = document.querySelector('.pin');
  var travel = 0;
  function measure() {
    if (!strip || !innerWidth) return;
    var sideways = innerWidth > 760 && !reduce && doc.dataset.projects === 'design';
    travel = sideways ? Math.max(0, strip.scrollWidth - innerWidth) : 0;
    work.style.height = sideways ? (innerHeight + travel) + 'px' : '';
  }
  measure();
  addEventListener('resize', measure);

  var bar = document.querySelector('.progress'), code = document.querySelector('.code');
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function frame(now) {
    var t = (now || 0) / 1000;
    var all = doc.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (all > 0 ? scrollY / all : 0) + ')';
    if (strip && travel) {
      var x = Math.min(travel, Math.max(0, scrollY - work.offsetTop));
      strip.style.transform = 'translate3d(' + -x + 'px,0,0)';
      pin.style.setProperty('--roll', -x + 'px');
    }
    if (seen(light)) beams(t * DF.rate);
    shots.forEach(function (c) { if (seen(c)) scene(c, t * DF.rate); });
    if (code) code.textContent = '00:' + two(Math.floor(t / 60) % 60) + ':' + two(Math.floor(t) % 60) + ':' + two(Math.floor((t % 1) * 24));
    if (!reduce) requestAnimationFrame(frame);
  }
  if (reduce) ['scroll', 'resize'].forEach(function (n) { addEventListener(n, function () { requestAnimationFrame(frame); }, { passive: true }); });   // no motion: draw only what comes into view
  requestAnimationFrame(frame);

  DF.reveal();
})();
