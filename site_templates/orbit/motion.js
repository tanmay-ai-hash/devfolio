// Orbit motion: star field, planet parallax, headline reveal, glass-card spotlight.
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasG = window.gsap && window.ScrollTrigger;
  var preview = document.body.classList.contains('is-preview');

  // Stars (plain DOM, works without any library)
  var stars = document.getElementById('stars');
  if (stars) {
    for (var i = 0; i < 110; i++) {
      var s = document.createElement('i'), size = Math.random() * 2 + 0.5;
      s.style.cssText = 'left:' + Math.random() * 100 + '%;top:' + Math.random() * 100 + '%;width:' + size + 'px;height:' + size + 'px;opacity:' + (Math.random() * 0.7 + 0.2);
      s.dataset.d = (Math.random() * 40 + 5).toFixed(0);
      stars.appendChild(s);
    }
  }

  var h1 = document.querySelector('h1[data-split]');
  if (h1) {
    var words = h1.textContent.trim().split(/\s+/);
    h1.textContent = '';
    words.forEach(function (w) {
      var ln = document.createElement('span'); ln.className = 'ln';
      var sp = document.createElement('span'); sp.className = 'w'; sp.textContent = w + ' ';
      ln.appendChild(sp); h1.appendChild(ln); h1.appendChild(document.createTextNode(' '));
    });
  }

  // Spotlight follows the mouse inside each card
  document.querySelectorAll('.card').forEach(function (c) {
    c.addEventListener('mousemove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
    if (c.dataset.href) c.addEventListener('click', function (e) { if (!e.target.closest('a')) window.open(c.dataset.href, '_blank', 'noopener'); });
  });

  if (!hasG || reduce) return;
  gsap.registerPlugin(ScrollTrigger);

  if (window.Lenis) {
    var lenis = new Lenis({ lerp: 0.09 });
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

  if (!preview) {
    gsap.from('.hero .w', { yPercent: 110, duration: 1.1, stagger: 0.07, ease: 'power4.out', delay: 0.2 });
    gsap.from('.kicker, .intro, .btn', { y: 24, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out', delay: 0.5 });
    gsap.from('.planet', { scale: 0.4, opacity: 0, duration: 1.6, ease: 'power3.out' });
    gsap.from('.ring', { scale: 0.6, opacity: 0, duration: 1.6, ease: 'power3.out', delay: 0.15 });
  }

  // Planet drifts on scroll and leans toward the mouse
  gsap.to('.system', { yPercent: 30, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.ring', { rotation: -40, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  var sys = document.querySelector('.system');
  if (sys && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    var qx = gsap.quickTo(sys, 'x', { duration: 0.8, ease: 'power3' }), qy = gsap.quickTo(sys, 'y', { duration: 0.8, ease: 'power3' });
    addEventListener('mousemove', function (e) {
      var dx = e.clientX / innerWidth - 0.5, dy = e.clientY / innerHeight - 0.5;
      qx(dx * 40); qy(dy * 30);
      document.querySelectorAll('#stars i').forEach(function (s) { var d = +s.dataset.d; s.style.transform = 'translate(' + (-dx * d) + 'px,' + (-dy * d) + 'px)'; });
    });
  }

  gsap.utils.toArray('.reveal').forEach(function (el) {
    gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' } });
  });
})();
