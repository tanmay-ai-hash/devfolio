// Signal motion: types the headline, reveals each block as you scroll. No libraries needed.
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var preview = document.body.classList.contains('is-preview');

  document.querySelectorAll('.row[data-href]').forEach(function (r) {
    r.addEventListener('click', function (e) { if (!e.target.closest('a')) window.open(r.dataset.href, '_blank', 'noopener'); });
  });
  if (reduce || preview) return; // the editor preview shows everything at once

  var blocks = document.querySelectorAll('.blk');
  blocks.forEach(function (b, i) { if (i > 1) b.classList.add('hide'); });
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.remove('hide'); io.unobserve(en.target); } });
  }, { threshold: 0.15 });
  blocks.forEach(function (b) { if (b.classList.contains('hide')) io.observe(b); });

  var el = document.querySelector('[data-type]');
  if (!el) return;
  var text = el.textContent, i = 0;
  el.textContent = '';
  var caret = document.createElement('span'); caret.className = 'type-caret';
  var node = document.createTextNode('');
  el.appendChild(node); el.appendChild(caret);
  setTimeout(function tick() {
    node.nodeValue = text.slice(0, ++i);
    if (i < text.length) setTimeout(tick, 35 + Math.random() * 45);
  }, 500);
})();
