// Motion for the library: entrances, reordering, leaving, pointer light and tilt.
// Only translate, scale, opacity, transform and clip-path move, so nothing is laid out again mid-flight.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
export const calm = () => still.matches;

const EASE = 'cubic-bezier(.16,1,.3,1)';
export const play = (el, frames, ms, more) => (calm() ? null : el.animate(frames, { duration: ms, easing: EASE, ...more }));

/* ---------- entrance, as each card is reached ---------- */
let batch = 0;
const seen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    seen.unobserve(target);
    target.classList.remove('pre');
    const delay = Math.min(batch++, 8) * 90;
    // no scaling: a live preview that changes size is drawn again on every frame
    play(target, [{ opacity: 0, translate: '0 60px' }, { opacity: 1, translate: '0 0' }], 900, { delay, fill: 'backwards' });
    const frame = target.querySelector('.frame');
    if (frame) play(frame, [{ clipPath: 'inset(0 0 100% 0 round 18px)' }, { clipPath: 'inset(0 0 0% 0 round 18px)' }], 1100, { delay: delay + 120, fill: 'backwards' });
    queueMicrotask(() => { batch = 0; });
  }
}, { rootMargin: '0px 0px -40px' });
export function enter(el) {
  if (calm()) return;
  el.classList.add('pre');
  seen.observe(el);
}

/* ---------- reorder: remember where things were, change the page, then play the difference ---------- */
const settle = (el) => {
  el.classList.remove('leaving');
  el.style.position = el.style.left = el.style.top = el.style.width = el.style.height = '';
};

export function flip(grid, change, from = new Map()) {
  if (calm()) { change(); return; }
  const items = () => [...grid.children].filter((el) => !el.hidden && !el.classList.contains('pre') && !el.classList.contains('leaving'));
  const first = new Map(items().map((el) => [el, { box: el.getBoundingClientRect(), left: el.offsetLeft, top: el.offsetTop }]));
  const origin = grid.getBoundingClientRect();
  change();
  // anything coming back stops leaving
  for (const el of grid.querySelectorAll('.leaving')) {
    if (el.dataset.out) continue;
    el.getAnimations().forEach((a) => a.cancel());
    settle(el);
  }
  // filtered out: float where it was while it fades, out of the way of the others
  for (const [el, { box }] of first) {
    if (!el.dataset.out) continue;
    el.hidden = false;
    el.classList.add('leaving');
    Object.assign(el.style, { position: 'absolute', left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    const out = el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.86 }], { duration: 320, easing: EASE, fill: 'forwards' });
    out.finished.then(() => {
      if (el.dataset.out) el.hidden = true;
      settle(el);
      out.cancel();
    }, () => {});
  }
  const now = grid.getBoundingClientRect();
  for (const el of items()) {
    el.getAnimations().forEach((a) => a.cancel());
    const box = el.getBoundingClientRect();
    const was = from.get(el) || first.get(el)?.box;
    if (!was) {
      play(el, [{ opacity: 0, scale: 0.9, translate: '0 30px' }, { opacity: 1, scale: 1, translate: '0 0' }], 600);
      continue;
    }
    // measured against the grid, so a page that scrolled or shifted meanwhile does not count as movement
    const base = from.has(el) ? now : origin;
    const dx = (was.left - base.left) - (box.left - now.left) + (was.width - box.width) / 2;
    const dy = (was.top - base.top) - (box.top - now.top) + (was.height - box.height) / 2;
    const resized = Math.abs(was.width - box.width) > 2;
    if (!dx && !dy && !resized) continue;
    // a card that changes size glides and settles instead of stretching its words
    play(el, [
      { translate: `${dx}px ${dy}px`, scale: resized ? 0.88 : 1, opacity: resized ? 0.35 : 1, zIndex: from.has(el) ? 3 : 1 },
      { translate: '0 0', scale: 1, opacity: 1, zIndex: from.has(el) ? 3 : 1 },
    ], from.has(el) ? 850 : 650);
  }
}

/* ---------- delete: the card tips back and is wiped away ---------- */
export async function banish(el) {
  const gone = play(el, [
    { opacity: 1, translate: '0 0', scale: 1, rotate: '0deg', clipPath: 'inset(0 0 0% 0 round 24px)' },
    { opacity: 1, translate: '0 -10px', scale: 1.02, rotate: '-1deg', offset: 0.22, clipPath: 'inset(0 0 0% 0 round 24px)' },
    { opacity: 0, translate: '0 46px', scale: 0.86, rotate: '4deg', clipPath: 'inset(0 0 100% 0 round 24px)' },
  ], 620, { fill: 'forwards' });
  await gone?.finished.catch(() => {});
}

/* ---------- pointer: a light that follows, and the preview leaning towards it ---------- */
export function follow(grid) {
  let last, raf = 0, event;
  const rest = (card) => card?.querySelector('.frame')?.style.removeProperty('transform');
  grid.addEventListener('pointermove', (e) => {
    if (!fine.matches || calm()) return;
    event = e;
    raf ||= requestAnimationFrame(() => {
      raf = 0;
      const card = event.target.closest?.('.card, .more');
      if (card !== last) { rest(last); last = card; }
      if (!card) return;
      const box = card.getBoundingClientRect();
      const x = event.clientX - box.left, y = event.clientY - box.top;
      card.style.setProperty('--mx', `${x}px`);
      card.style.setProperty('--my', `${y}px`);
      const frame = card.querySelector('.frame');
      if (frame) frame.style.transform = `perspective(900px) rotateX(${(0.5 - y / box.height) * 4}deg) rotateY(${(x / box.width - 0.5) * 5}deg)`;
    });
  });
  grid.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); raf = 0; rest(last); last = null; });
}

/** Counts a number up to where it belongs. */
export function count(el, to) {
  const from = Number(el.textContent) || 0;
  if (from === to) { el.textContent = to || ''; return; }
  play(el, [{ opacity: 0, translate: '0 .4em' }, { opacity: 1, translate: '0 0' }], 600);
  el.textContent = to || '';
}
