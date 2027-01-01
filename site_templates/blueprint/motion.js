// Blueprint: a wireframe you can turn, line drawings that draft themselves, a measuring crosshair.
(function () {
  var doc = document.documentElement, reduce = DF.reduce, preview = DF.preview, accent = DF.accent;

  DF.fit(0.68);


  // the model: a knotted tube as a wire cage, inside a measured box
  var canvas = document.querySelector('.model canvas'), g = canvas.getContext('2d');
  var SEG = 110, SIDES = 9, verts = [];
  function knot(t) { var r = 1 + 0.45 * Math.cos(3 * t); return [r * Math.cos(2 * t), r * Math.sin(2 * t), 0.55 * Math.sin(3 * t)]; }
  function norm(v) { var n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  for (var i = 0; i < SEG; i++) {
    var t = i / SEG * 6.2831853, p = knot(t), q = knot(t + 0.01), T = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
    var N = norm(cross(T, [0, 0, 1])), B = cross(T, N), ringpts = [];
    for (var j = 0; j < SIDES; j++) { var a = j / SIDES * 6.2831853; ringpts.push([p[0] + 0.3 * (Math.cos(a) * N[0] + Math.sin(a) * B[0]), p[1] + 0.3 * (Math.cos(a) * N[1] + Math.sin(a) * B[1]), p[2] + 0.3 * (Math.cos(a) * N[2] + Math.sin(a) * B[2])]); }
    verts.push(ringpts);
  }
  var turn = { x: -0.9, y: 0.4 }, spin = 0.28 * DF.rate, held = null;
  canvas.addEventListener('pointerdown', function (e) { held = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function (e) { if (!held) return; turn.y += (e.clientX - held[0]) * 0.01; turn.x += (e.clientY - held[1]) * 0.01; held = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', function () { held = null; });
  canvas.addEventListener('pointercancel', function () { held = null; });
  var W = 0, H = 0, then = 0;
  function model(now) {
    var dt = Math.min((now - then) / 1000, 0.05) || 0; then = now;
    var w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(devicePixelRatio || 1, 2);
    if (!w) return;
    if (w !== W || h !== H) { W = w; H = h; canvas.width = w * r; canvas.height = h * r; }
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!held) turn.y += spin * dt;
    var cy = Math.cos(turn.y), sy = Math.sin(turn.y), cx = Math.cos(turn.x), sx = Math.sin(turn.x), R = Math.min(w, h) * 0.24;
    function place(v) {
      var x = v[0] * cy + v[2] * sy, z = v[2] * cy - v[0] * sy;
      var y = v[1] * cx - z * sx, z2 = v[1] * sx + z * cx, f = 4.5 / (4.5 - z2);
      return [w / 2 + x * R * f, h / 2 + y * R * f, z2];
    }
    var box = [];
    for (var k = 0; k < 8; k++) box.push(place([k & 1 ? 1.75 : -1.75, k & 2 ? 1.75 : -1.75, k & 4 ? 0.9 : -0.9]));
    g.strokeStyle = DF.fade(DF.fg, 0.22); g.lineWidth = 1; g.setLineDash([5, 5]);
    [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (e) { g.beginPath(); g.moveTo(box[e[0]][0], box[e[0]][1]); g.lineTo(box[e[1]][0], box[e[1]][1]); g.stroke(); });
    g.setLineDash([]);
    var pts = verts.map(function (ringpts) { return ringpts.map(place); });
    function path(list, colour, alpha, width) { g.globalAlpha = alpha; g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); list.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); g.closePath(); g.stroke(); }
    for (var j = 0; j < SIDES; j++) path(pts.map(function (rp) { return rp[j]; }), j === 0 ? accent : DF.fg, j === 0 ? 1 : 0.34, j === 0 ? 2 : 0.8);
    for (var i = 0; i < SEG; i += 3) path(pts[i], DF.fg, 0.12 + Math.max(0, pts[i][0][2] + 1.4) * 0.14, 0.8);
    // a light that travels round the tube
    var lead = Math.floor(now * DF.rate / 28) % SEG;
    for (var s = 0; s < 14; s++) path(pts[(lead - s + SEG) % SEG], accent, 1 - s / 14, 1.4);
    g.globalAlpha = 1;
  }
  if (reduce) model(0);
  else requestAnimationFrame(function loop(now) { var b = canvas.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight) model(now); requestAnimationFrame(loop); });
  addEventListener('resize', function () { if (reduce) model(0); });

  // a line drawing for each project without a photo
  var NS = 'http://www.w3.org/2000/svg';
  document.querySelectorAll('.drawing svg').forEach(function (svg) {
    var n = +svg.dataset.seed;
    function add(tag, attrs, cls) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (cls) e.setAttribute('class', cls); svg.appendChild(e); return e; }
    function line(x1, y1, x2, y2, cls) { return add('line', { x1: x1, y1: y1, x2: x2, y2: y2 }, cls); }
    if (n % 3 === 1) {            // an isometric stack of blocks
      [[200, 170, 90], [200, 120, 70], [200, 76, 48]].forEach(function (b) {
        var x = b[0], y = b[1], s = b[2];
        add('path', { d: 'M' + (x - s) + ' ' + y + 'L' + x + ' ' + (y - s / 2) + 'L' + (x + s) + ' ' + y + 'L' + x + ' ' + (y + s / 2) + 'Z' });
        add('path', { d: 'M' + (x - s) + ' ' + y + 'v34L' + x + ' ' + (y + s / 2 + 34) + 'L' + (x + s) + ' ' + (y + 34) + 'v-34M' + x + ' ' + (y + s / 2) + 'v34' });
      });
    } else if (n % 3 === 2) {     // a plan of rooms on circles
      add('rect', { x: 60, y: 40, width: 280, height: 180 });
      add('path', { d: 'M60 130H180V40M180 130V220M260 40V150H340M260 150H180' });
      add('circle', { cx: 120, cy: 85, r: 26 }); add('circle', { cx: 260, cy: 185, r: 24 });
      add('path', { d: 'M180 100a30 30 0 0 1 30 30' });
    } else {                      // a gear and its axis
      add('circle', { cx: 200, cy: 130, r: 82 }); add('circle', { cx: 200, cy: 130, r: 46 }); add('circle', { cx: 200, cy: 130, r: 12 });
      for (var a = 0; a < 12; a++) { var c = Math.cos(a * 0.5236), s = Math.sin(a * 0.5236); add('path', { d: 'M' + (200 + c * 82 - s * 9) + ' ' + (130 + s * 82 + c * 9) + 'L' + (200 + c * 100 - s * 7) + ' ' + (130 + s * 100 + c * 7) + 'L' + (200 + c * 100 + s * 7) + ' ' + (130 + s * 100 - c * 7) + 'L' + (200 + c * 82 + s * 9) + ' ' + (130 + s * 82 - c * 9) }); }
      line(70, 130, 330, 130, 'dim'); line(200, 10, 200, 250, 'dim');
    }
    line(40, 244, 360, 244, 'dim'); line(40, 236, 40, 252, 'dim'); line(360, 236, 360, 252, 'dim');
    var label = add('text', { x: 200, y: 260, 'text-anchor': 'middle' }); label.textContent = (240 + n * 37) + ' mm';
    svg.querySelectorAll('path,circle,rect,line').forEach(function (e) { e.style.setProperty('--len', Math.ceil(e.getTotalLength()) + 1); });
  });

  var cur = document.querySelector('.cross');
  if (DF.hover && DF.fx) {
    addEventListener('pointermove', function (e) { cur.classList.add('on'); cur.style.setProperty('--x', e.clientX + 'px'); cur.style.setProperty('--y', e.clientY + 'px'); cur.lastElementChild.textContent = 'x ' + e.clientX + '  y ' + Math.round(e.clientY + scrollY); });
    doc.addEventListener('pointerleave', function () { cur.classList.remove('on'); });
  }

  DF.reveal();
})();
