// Grain motion: masked headline, smooth scroll, drawing rules, plate parallax, cursor.
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasG = window.gsap && window.ScrollTrigger;
  var preview = document.body.classList.contains('is-preview');

  var h1 = document.querySelector('h1[data-split]');
  if (h1) {
    var words = h1.textContent.trim().split(/\s+/);
    h1.textContent = '';
    words.forEach(function (w) {
      var ln = document.createElement('span'); ln.className = 'ln';
      var s = document.createElement('span'); s.className = 'w'; s.textContent = w + ' ';
      ln.appendChild(s); h1.appendChild(ln); h1.appendChild(document.createTextNode(' '));
    });
  }
  if (!hasG || reduce) return;
  gsap.registerPlugin(ScrollTrigger);

  if (window.Lenis) {
    var lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var t = document.querySelector(a.getAttribute('href'));
        if (t) { e.preventDefault(); lenis.scrollTo(t); }
      });
    });
  }

  // Intro (skipped in the editor preview so typing does not replay it)
  if (!preview) {
    gsap.from('.mast > *', { y: -20, opacity: 0, duration: 0.8, stagger: 0.1, ease: 'power3.out' });
    gsap.from('.mast + .rule', { scaleX: 0, duration: 1.2, ease: 'power3.inOut' });
    gsap.from('.hero .w', { yPercent: 110, duration: 1.1, stagger: 0.08, ease: 'power4.out', delay: 0.2 });
    gsap.from('.kicker, .intro', { y: 22, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out', delay: 0.6 });
    gsap.from('.plate .block', { y: 80, rotate: -4, opacity: 0, duration: 1.3, ease: 'power3.out', delay: 0.3 });
  }

  // Rules draw themselves as you scroll
  gsap.utils.toArray('.sec-head .rule, footer .rule').forEach(function (r) {
    gsap.from(r, { scaleX: 0, duration: 1.4, ease: 'power3.inOut', scrollTrigger: { trigger: r, start: 'top 92%' } });
  });
  gsap.to('.plate .block', { yPercent: -10, rotate: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  gsap.utils.toArray('.reveal').forEach(function (el) {
    gsap.from(el, { y: 50, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' } });
  });

  // Cursor: a dot that becomes an "Open" badge over projects with links
  var cur = document.getElementById('cur');
  if (cur && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    document.body.classList.add('has-cur');
    var x = 0, y = 0, cx = 0, cy = 0;
    addEventListener('mousemove', function (e) { x = e.clientX; y = e.clientY; cur.classList.add('on'); });
    (function loop() {
      cx += (x - cx) * 0.2; cy += (y - cy) * 0.2;
      cur.style.transform = 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%)';
      requestAnimationFrame(loop);
    })();
    document.querySelectorAll('.entry[data-href]').forEach(function (el) {
      el.addEventListener('mouseenter', function () { cur.classList.add('big'); });
      el.addEventListener('mouseleave', function () { cur.classList.remove('big'); });
    });
  }

  document.querySelectorAll('.entry[data-href]').forEach(function (p) {
    p.addEventListener('click', function (e) { if (!e.target.closest('a')) window.open(p.dataset.href, '_blank', 'noopener'); });
  });
})();
