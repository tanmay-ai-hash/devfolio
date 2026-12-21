// Velocity motion: split headline, smooth scroll, custom cursor, parallax, scroll reveals.
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasG = window.gsap && window.ScrollTrigger;
  var preview = document.body.classList.contains('is-preview');

  // Split the headline into words, each in a masked line, so they can slide up.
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
  // Marquee: steady base speed, plus a boost that follows scroll speed.
  // The position is moved by hand every frame, so the boost is smooth, never stacks
  // on the base speed, is capped, and fades away when you stop scrolling.
  // Wrapped in its own function so its variables can never clash with the cursor code below.
  (function marquee() {
    var track = document.querySelector('.stripe .track');
    if (!track || reduce) return;
    var group = track.querySelector('.group');
    var BASE = 60;        // pixels per second when you are not scrolling
    var MAX_BOOST = 400;  // extra pixels per second at most
    var pos = 0, boost = 0, lastY = window.scrollY, last = performance.now();
    document.body.classList.add('js-marquee'); // turns off the plain CSS animation
    function tick(now) {
      var dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (dt > 0) {
        var y = window.scrollY;
        var speed = Math.abs(y - lastY) / dt;            // how fast the page is scrolling
        lastY = y;
        var target = Math.min(speed * 0.4, MAX_BOOST);
        boost += (target - boost) * Math.min(dt * 5, 1); // ease toward the target, so it fades out
        pos -= (BASE + boost) * dt;
        var w = group ? group.offsetWidth : 0;
        if (w > 0) { while (pos <= -w) pos += w; }
        track.style.transform = 'translate3d(' + pos + 'px,0,0)';
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();

  if (!hasG || reduce) return;
  gsap.registerPlugin(ScrollTrigger);

  // Smooth scrolling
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

  // Intro. In the editor preview it is skipped so typing does not replay it.
  if (!preview) {
    gsap.from('.hero .w', { yPercent: 115, duration: 1.1, stagger: 0.09, ease: 'power4.out', delay: 0.15 });
    gsap.from('.hi, .intro, .cue', { y: 24, opacity: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out', delay: 0.5 });
  }

  // Parallax glow and headline fade
  gsap.to('.glow', { yPercent: 35, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('.hero h1', { yPercent: 18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  // Scroll-triggered reveals
  gsap.utils.toArray('.reveal').forEach(function (el) {
    gsap.from(el, { y: 70, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%' } });
  });

  // Custom cursor
  var cur = document.getElementById('cur');
  if (cur && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    document.body.classList.add('has-cur');
    var x = 0, y = 0, cx = 0, cy = 0;
    addEventListener('mousemove', function (e) { x = e.clientX; y = e.clientY; cur.classList.add('on'); });
    (function loop() {
      cx += (x - cx) * 0.18; cy += (y - cy) * 0.18;
      cur.style.transform = 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%)';
      requestAnimationFrame(loop);
    })();
    document.querySelectorAll('a, .project, .skills li').forEach(function (el) {
      el.addEventListener('mouseenter', function () { cur.classList.add('big'); });
      el.addEventListener('mouseleave', function () { cur.classList.remove('big'); });
    });
  }

  // Whole project row is clickable
  document.querySelectorAll('.project[data-href]').forEach(function (p) {
    p.addEventListener('click', function (e) { if (!e.target.closest('a')) window.open(p.dataset.href, '_blank', 'noopener'); });
  });
})();
