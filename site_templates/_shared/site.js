// Shared by every design: the visitor's and the owner's motion choices, colours, links and reveals.
var DF = (function () {
  var doc = document.documentElement, css = getComputedStyle(doc);
  function token(name, other) { return css.getPropertyValue(name).trim() || other; }
  var reduce = doc.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var calm = doc.dataset.motion === 'calm';
  var preview = document.body.classList.contains('is-preview');
  var fx = { off: 0, subtle: 0.4 }[doc.dataset.effects];

  // in-page links scroll, also inside a preview frame where a real jump would leave the page
  function go(id) {
    var to = document.getElementById(id);
    if (to) to.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    return !!to;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    if (go(a.getAttribute('href').slice(1)) || preview) e.preventDefault();
  });

  // a section title with a word wider than its column gets smaller type, so the word is not cut in half
  function fitTitles() {
    Array.prototype.forEach.call(document.querySelectorAll('section h2:not(.sr)'), function (h) {
      h.style.fontSize = '';
      if (!h.clientWidth) return;
      h.style.overflowWrap = 'normal';
      var box = h.parentElement, pad = getComputedStyle(box);
      var room = box.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
      var size = parseFloat(getComputedStyle(h).fontSize);
      for (var i = 0; i < 30 && size > 18 && (h.scrollWidth > h.clientWidth + 1 || h.offsetWidth > room + 1); i++) h.style.fontSize = (size *= 0.94) + 'px';
      h.style.overflowWrap = '';
    });
  }
  addEventListener('DOMContentLoaded', fitTitles);
  addEventListener('load', fitTitles);
  addEventListener('resize', fitTitles);
  if (document.fonts) document.fonts.ready.then(fitTitles);
  setTimeout(fitTitles, 0);

  return {
    reduce: reduce, calm: calm, preview: preview,
    rate: calm ? 0.35 : 1,                       // how fast the drawn scenes run
    fx: fx === undefined ? 1 : fx,               // how visible the background is
    hover: !reduce && !calm && matchMedia('(hover:hover) and (pointer:fine)').matches,
    light: doc.dataset.mode === 'light',
    accent: token('--accent', '#ff5a36'), bg: token('--bg', '#0a0a0a'), fg: token('--fg', '#f2f2f0'),
    panel: token('--panel', '#151515'), soft: token('--soft', '#a5a5a1'),
    font: token('--h-font', 'sans-serif'),
    go: go,
    fade: function (hex, a) { return 'rgba(' + [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }).join(',') + ',' + a + ')'; },

    // a long headline or a very long word: smaller type, so no word is cut in half
    fit: function (shrink, each) {
      var head = document.querySelector('h1');
      function fitHead() {
        if (!head || !head.parentElement.clientWidth) return;
        head.style.fontSize = head.style.maxWidth = '';
        head.style.overflowWrap = 'normal';
        var box = head.parentElement, pad = getComputedStyle(box);
        var room = box.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
        var size = parseFloat(getComputedStyle(head).fontSize), long = head.textContent.length > 48;
        if (long) size *= head.textContent.length > 110 ? shrink * 0.66 : shrink;
        if (each) each(head, long);
        head.style.fontSize = size + 'px';
        // a width limit counted in characters would shrink along with the type, so drop it
        if (long || head.scrollWidth > head.clientWidth + 1) head.style.maxWidth = '100%';
        for (var i = 0; i < 30 && size > 20 && (head.scrollWidth > head.clientWidth + 1 || head.offsetWidth > room + 1); i++) head.style.fontSize = (size *= 0.93) + 'px';
        head.style.overflowWrap = 'anywhere';
      }
      fitHead();
      if (document.fonts) document.fonts.ready.then(fitHead);
      addEventListener('resize', fitHead);
    },

    // wrap each word in a span and keep the spaces and line breaks between them
    words: function (el, cls) {
      var out = [], parts = el.textContent.trim().split(/(\s+)/);
      el.textContent = '';
      parts.forEach(function (w) {
        if (!w.trim()) return el.appendChild(document.createTextNode(w));
        var s = document.createElement('span');
        s.className = cls; s.textContent = w; el.appendChild(s); out.push(s);
      });
      return out;
    },

    reveal: function () {
      if (preview || reduce || !('IntersectionObserver' in window)) return false;
      doc.classList.add('anim');
      var seen = new IntersectionObserver(function (all) {
        all.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); seen.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -6% 0px' });
      document.querySelectorAll('.rv').forEach(function (el) { seen.observe(el); });
      return true;
    },

    count: function () {
      if (!doc.classList.contains('anim')) return;
      document.querySelectorAll('[data-count]').forEach(function (b) {
        var end = +b.dataset.count, done = false;
        b.textContent = '0';
        new IntersectionObserver(function (all) {
          if (done || !all[0].isIntersecting) return;
          done = true;
          var from = performance.now();
          requestAnimationFrame(function step(now) { var k = Math.max(0, Math.min((now - from) / 1100, 1)); b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); });
        }).observe(b);
      });
    }
  };
})();
