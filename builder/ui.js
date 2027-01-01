// Small building blocks: elements, icons, dragging, messages.

/** h('div.card', {onclick, value, 'aria-label': ...}, ...children). Text is always set as text, never as HTML. */
export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className += ` ${value}`;
    else if (key === 'style') el.style.cssText = value;
    else if (key in el && !key.includes('-') && !['list', 'form'].includes(key)) el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const PATHS = {
  up: 'M12 19V5M5 12l7-7 7 7', down: 'M12 5v14M5 12l7 7 7-7', left: 'M19 12H5M12 5l-7 7 7 7', right: 'M5 12h14M12 5l7 7-7 7',
  chevron: 'M6 9l6 6 6-6', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  off: 'M4 4l16 16M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7M6.500 6.700A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 5-1.400',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', file: 'M6 3h8l4 4v14H6zM14 3v4h4',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `ic ic-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
export const iconButton = (name, label, onclick, extra = {}) =>
  h('button.icon', { type: 'button', 'aria-label': label, title: label, onclick, ...extra }, icon(name));

/** A message at the bottom, with an optional action such as Undo. */
let snackTimer;
export function snack(message, action, run) {
  document.querySelector('.snack')?.remove();
  clearTimeout(snackTimer);
  const el = h('div.snack', { role: 'status' }, h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { el.remove(); run(); } }, action));
  document.body.append(el);
  snackTimer = setTimeout(() => el.remove(), action ? 7000 : 3500);
}

/**
 * Lets the direct children of `list` be dragged by their .grip, with a mouse, pen or finger.
 * The others slide out of the way; onMove(from, to) is called once, on release.
 */
export function sortable(list, onMove) {
  list.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.grip');
    const item = grip?.closest('[data-sort]');
    if (!item || item.parentElement !== list || e.button) return;
    e.preventDefault();
    const items = [...list.children].filter((x) => x.hasAttribute('data-sort'));
    const from = items.indexOf(item);
    const scroller = list.closest('.panel-body');
    const top0 = scroller?.scrollTop || 0;
    const rects = items.map((x) => x.getBoundingClientRect());
    const step = rects[from].height + (rects[1] ? Math.max(0, rects[1].top - rects[0].bottom) : 0);
    let to = from, y = e.clientY, frame = 0;
    grip.setPointerCapture(e.pointerId);
    list.classList.add('sorting');
    item.classList.add('lifted');
    const place = () => {
      const dy = y - e.clientY + ((scroller?.scrollTop || 0) - top0);
      item.style.transform = `translateY(${dy}px)`;
      const middle = rects[from].top + rects[from].height / 2 + dy;
      to = rects.filter((r, i) => i !== from && middle > r.top + r.height / 2).length;
      items.forEach((x, i) => {
        if (i === from) return;
        const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
        x.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const edge = () => {     // near the top or bottom of the panel it scrolls along
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        const by = y < box.top + 50 ? -9 : y > box.bottom - 50 ? 9 : 0;
        if (by) { scroller.scrollTop += by; place(); }
      }
      frame = requestAnimationFrame(edge);
    };
    frame = requestAnimationFrame(edge);
    const move = (ev) => { y = ev.clientY; place(); };
    const end = (ev) => {
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      list.classList.remove('sorting');
      item.classList.remove('lifted');
      items.forEach((x) => { x.style.transform = ''; });
      if (ev.type === 'pointerup' && to !== from) onMove(from, to);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  });
}

/** A drop area that is also a file button. */
export function dropTarget(el, onFile) {
  let depth = 0;
  const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  el.addEventListener('dragenter', (e) => { if (files(e)) { e.preventDefault(); depth += 1; el.classList.add('over'); } });
  el.addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
  el.addEventListener('dragleave', (e) => { if (files(e) && (depth -= 1) <= 0) { depth = 0; el.classList.remove('over'); } });
  el.addEventListener('drop', (e) => {
    if (!files(e)) return;
    e.preventDefault(); e.stopPropagation();
    depth = 0; el.classList.remove('over');
    if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
  });
}
