// The landing page's button motion, for every other page: labels roll, and one bead slides along each pill.
const NS = 'http://www.w3.org/2000/svg';

/** Wraps a button's label so it can roll. Runs again whenever a script rewrites the label. */
function roll(button) {
  if (button.querySelector('.roll')) return;
  const words = (el) => [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
  const holder = words(button).length ? button : button.querySelector(':scope > span');
  const found = holder ? words(holder) : [];
  if (found.length !== 1) return;
  const text = found[0].textContent.trim();
  const box = document.createElement('b'), line = document.createElement('i');
  box.className = 'roll';
  line.dataset.t = line.textContent = text;
  box.append(line);
  found[0].replaceWith(box);
}

/** One bead per pill: rests on the current item and follows the mouse. */
function bead(pill) {
  if (pill.dataset.beaded) return;
  pill.dataset.beaded = '1';
  const dot = document.createElement('i');
  dot.className = 'bead';
  dot.setAttribute('aria-hidden', 'true');
  pill.prepend(dot);
  const items = () => [...pill.children].filter((el) => el.matches('a, button, label'));
  const current = () => items().find((el) => el.matches('[aria-current]') || el.querySelector(':checked'));
  const rest = (on = current()) => {
    dot.style.opacity = on ? 1 : 0;
    for (const el of items()) el.classList.toggle('under', el === on);
    if (!on) return;
    dot.style.width = `${on.offsetWidth}px`;
    dot.style.height = `${on.offsetHeight}px`;
    dot.style.translate = `${on.offsetLeft}px ${on.offsetTop}px`;
  };
  pill.addEventListener('pointerover', (e) => {
    const on = e.target.closest('a, button, label');
    if (e.pointerType === 'mouse' && on && on.parentElement === pill) rest(on);
  });
  pill.addEventListener('pointerleave', () => rest());
  pill.addEventListener('change', () => rest());
  new MutationObserver(() => rest()).observe(pill, { subtree: true, attributeFilter: ['aria-current'] });
  new ResizeObserver(() => rest()).observe(pill);
  document.fonts.ready.then(() => rest());
  requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.add('glides')));
}

// the builder's Desktop / Phone switch marks its own choice, so it gets no bead
const PILLS = '.navpill, .seg:has(input)';

function dress(root) {
  if (root.matches?.('.btn')) roll(root);
  root.querySelectorAll?.('.btn').forEach(roll);
  if (root.matches?.(PILLS)) bead(root);
  root.querySelectorAll?.(PILLS).forEach(bead);
}

dress(document.body);
new MutationObserver((changes) => {
  for (const { target, addedNodes } of changes) {
    const button = (target.nodeType === 1 ? target : target.parentElement)?.closest('.btn');
    if (button) roll(button);
    for (const node of addedNodes) if (node.nodeType === 1) dress(node);
  }
}).observe(document.body, { subtree: true, childList: true });
