// Signal: initials drawn out of live characters, a trace that reacts, a headline that decodes.
(function () {
  var doc = document.documentElement, reduce = DF.reduce, preview = DF.preview, accent = DF.accent;

  DF.fit(0.72);

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    var done = function (text) { b.textContent = text; setTimeout(function () { b.textContent = 'copy address'; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(function () { done('copied'); }, function () { done('select it above'); });
    else done('select it above');
  });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    var link = document.querySelectorAll('nav div a')[+e.key - 1];
    if (link && /^[1-9]$/.test(e.key)) DF.go(link.getAttribute('href').slice(1));
  });


  function prepare(canvas) {
    var r = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * r; canvas.height = h * r;
    var g = canvas.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    return { g: g, w: w, h: h };
  }

  // the headline comes into focus from noise, left to right
  var h1 = document.querySelector('[data-decode]');
  if (h1 && !preview && !reduce && !DF.calm) {
    var text = h1.textContent, noise = '01<>/\\[]{}#$%&*+=';
    h1.setAttribute('aria-label', text);
    var start = performance.now();
    (function step(now) {
      var k = Math.min(((now || start) - start) / 1100, 1), upto = Math.floor(k * text.length);
      h1.textContent = text.split('').map(function (ch, i) { return i < upto || ch === ' ' ? ch : noise[Math.random() * noise.length | 0]; }).join('');
      if (k < 1) requestAnimationFrame(step); else h1.textContent = text;
    })();
  }

  var field = document.querySelector('.field'), F, cells = [], CELL = 14;
  var wave = document.querySelector('.wave'), V;
  var scopes = Array.prototype.map.call(document.querySelectorAll('.scope canvas'), function (c) { return { el: c, seed: +c.dataset.seed, hot: 0 }; });
  var mouse = { x: -999, y: -999 }, energy = 0.2, lastY = scrollY;

  function build() {
    F = prepare(field); V = prepare(wave);
    if (!F.w || !F.h) return;
    scopes.forEach(function (s) { s.p = prepare(s.el); });
    var cols = Math.ceil(F.w / CELL), rows = Math.ceil(F.h / CELL), m = document.createElement('canvas');
    m.width = cols; m.height = rows;
    var g = m.getContext('2d'), letters = field.dataset.letters.slice(0, 2).toUpperCase() || '#';
    var wide = F.w > 860 && doc.dataset.hero !== 'center';
    var size = Math.min(rows * (wide ? 0.72 : 0.4), cols * (wide ? 0.4 : 0.9) / Math.max(letters.length, 1) * 1.5);
    g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 ' + size + 'px "JetBrains Mono", monospace';
    g.fillText(letters, cols * (wide ? 0.72 : 0.5), rows * (wide ? 0.5 : 0.8));
    var data = g.getImageData(0, 0, cols, rows).data;
    cells = [];
    F.dim = wide ? 1 : 0.4;   // on a phone the initials sit behind the words
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) cells.push({ x: x * CELL, y: y * CELL, on: data[(y * cols + x) * 4 + 3] > 110, seed: Math.random() });
  }

  var GLYPHS = '01+*=-:.<>/#';
  function drawField(t) {
    var g = F.g;
    g.clearRect(0, 0, F.w, F.h);
    g.font = '700 13px "JetBrains Mono", monospace';
    g.textBaseline = 'top';
    cells.forEach(function (c) {
      var d = Math.hypot(c.x - mouse.x, c.y - mouse.y), near = Math.max(0, 1 - d / 150);
      var sweep = Math.max(0, 1 - Math.abs(((t * 130) % (F.h + 300)) - 150 - c.y) / 90);
      if (!c.on && !near && c.seed > 0.14 + sweep * 0.2) return;
      var ch = GLYPHS[Math.floor(c.seed * 97 + t * (c.on ? 3 : 0.6) * (0.4 + c.seed)) % GLYPHS.length];
      g.globalAlpha = c.on ? Math.min(1, 0.72 + c.seed * 0.28 + sweep * 0.2) * F.dim : 0.1 + near * 0.8 + sweep * 0.1;
      g.fillStyle = near > 0.25 || (c.on && c.seed < 0.82) ? accent : DF.fg;
      g.fillText(ch, c.x, c.y);
    });
    g.globalAlpha = 1;
  }

  // one trace: calm at rest, busy while you scroll or move
  function trace(p, t, amp, seed, colour, width) {
    var g = p.g;
    g.strokeStyle = colour; g.lineWidth = width; g.beginPath();
    for (var x = 0; x <= p.w; x += 3) {
      var u = x / p.w;
      var env = Math.pow(Math.sin(u * Math.PI), 0.7);
      var y = Math.sin(u * (14 + seed * 5) + t * 2.2 + seed) * 0.55 + Math.sin(u * (37 + seed * 11) - t * 3.4) * 0.3 + Math.sin(u * 97 + t * 7 + seed * 3) * 0.15;
      g[x ? 'lineTo' : 'moveTo'](x, p.h / 2 + y * env * amp * p.h);
    }
    g.stroke();
  }

  function draw(t) {
    var moved = Math.abs(scrollY - lastY); lastY = scrollY;
    energy += (Math.min(0.16 + (DF.calm ? 0 : moved / 60), 1) - energy) * 0.06;
    if (field.getBoundingClientRect().bottom > 0) drawField(t);
    var r = wave.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight) {
      V.g.clearRect(0, 0, V.w, V.h);
      trace(V, t * 0.6, energy * 0.22, 4, DF.fade(DF.fg, 0.25), 1);
      trace(V, t, energy * 0.42, 1, accent, 2);
    }
    scopes.forEach(function (s) {
      var b = s.el.getBoundingClientRect();
      if (b.bottom < 0 || b.top > innerHeight) return;
      var g = s.p.g;
      g.clearRect(0, 0, s.p.w, s.p.h);
      g.fillStyle = DF.fade(DF.fg, 0.16);
      for (var y = 14; y < s.p.h; y += 22) for (var x = 14; x < s.p.w; x += 22) g.fillRect(x, y, 1.5, 1.5);
      trace(s.p, t * (1 + s.hot), 0.16 + s.hot * 0.22, s.seed, accent, 2);
    });
  }

  document.querySelectorAll('.file').forEach(function (f) {
    var c = f.querySelector('.scope canvas');
    var s = scopes.filter(function (s) { return s.el === c; })[0];
    if (!s) return;
    f.addEventListener('pointerenter', function () { s.hot = 1; });
    f.addEventListener('pointerleave', function () { s.hot = 0; });
  });
  field.parentNode.addEventListener('pointermove', function (e) { var b = field.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; energy = Math.min(1, energy + 0.02); });
  field.parentNode.addEventListener('pointerleave', function () { mouse.x = mouse.y = -999; });

  function all() { if (!innerWidth || !innerHeight) return; build(); draw(2); }
  all();
  if (document.fonts) document.fonts.load('800 40px "JetBrains Mono"').then(all, all);
  var again; addEventListener('resize', function () { clearTimeout(again); again = setTimeout(all, 150); });
  if (reduce) ['scroll', 'resize'].forEach(function (n) { addEventListener(n, function () { requestAnimationFrame(function () { draw(2); }); }, { passive: true }); });   // no motion: draw only what comes into view
  if (!reduce) {
    var last = 0;
    (function loop(now) {
      if (!now || now - last > 33) { last = now || 0; draw((now || 0) / 1000 * DF.rate); }   // thirty a second is plenty for text
      requestAnimationFrame(loop);
    })();
  }

  DF.reveal();
})();

// the terminal answers from what is already written on the page
(function () {
  var out = document.querySelector('.out'), form = document.querySelector('.prompt');
  if (!out || !form) return;
  var input = form.querySelector('input');
  function all(sel) { return Array.prototype.map.call(document.querySelectorAll(sel), function (e) { return e.textContent.trim(); }); }
  var chips = Array.prototype.slice.call(document.querySelectorAll('[data-cmd]'));
  function texts(el) { return Array.prototype.map.call(el.children, function (k) { return k.children.length && !/^H3$/.test(k.tagName) ? texts(k) : k.textContent.trim(); }).filter(Boolean).join(', '); }
  // what a section says, taken from its own rows
  function read(id) {
    var box = document.getElementById(id);
    if (!box) return 'Nothing here.';
    function list(sel, how) { return Array.prototype.map.call(box.querySelectorAll(sel), how || function (e) { return e.textContent.trim(); }); }
    var found = list('.say').concat(list('.file h3', function (e, i) { return (i + 1) + '. ' + e.textContent.trim(); }), list('.entry', texts), list('.mail, .reach li'));
    return found.join('\n') || list('.skills li').join('  /  ') || 'Nothing here.';
  }
  var answers = Object.create(null);
  answers.help = function () { return chips.map(function (b) { return b.dataset.cmd; }).concat('whoami', 'clear').join('  '); };
  answers.whoami = function () { return all('.who')[0]; };
  chips.forEach(function (b) { answers[b.dataset.cmd] = function () { return read(b.dataset.of); }; });
  function line(text, cls) { var p = document.createElement('p'); if (cls) p.className = cls; out.appendChild(p); return p; }
  function run(cmd) {
    cmd = cmd.trim().toLowerCase();
    if (!cmd) return;
    if (cmd === 'clear') { out.textContent = ''; return; }
    line('', 'you').textContent = '$ ' + cmd;
    var text = answers[cmd] ? answers[cmd]() : 'command not found: ' + cmd + '. Try help.';
    var p = line(''), i = 0;
    if (DF.reduce) p.textContent = text;
    else (function type() { i += 3; p.textContent = text.slice(0, i); out.scrollTop = out.scrollHeight; if (i < text.length) requestAnimationFrame(type); })();
    out.scrollTop = out.scrollHeight;
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); run(input.value); input.value = ''; });
  // inside a sandboxed preview a form may not submit, so Enter is handled here too
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); run(input.value); input.value = ''; } });
  document.querySelectorAll('[data-cmd]').forEach(function (b) { b.addEventListener('click', function () { run(b.dataset.cmd); }); });
})();
