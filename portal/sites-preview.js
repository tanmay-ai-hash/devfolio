// Saved-site previews: still pictures that scroll through themselves while the pointer rests on them.
import { call, freeze } from '/portal/common.js';

// Runs inside the sandboxed preview: the parent cannot reach its scroll position, so it asks.
const PAN = `<script>(()=>{let raf;addEventListener('message',e=>{if(e.source!==parent||!e.data||!('dfPan'in e.data))return;
cancelAnimationFrame(raf);const requestAnimationFrame=window.__frame||window.requestAnimationFrame;const el=document.scrollingElement,from=el.scrollTop,max=el.scrollHeight-innerHeight,to=e.data.dfPan?max:0;
const ms=e.data.dfPan?Math.min(14000,Math.abs(to-from)*3.2):700;if(ms<1)return;const t0=performance.now();
const step=t=>{const k=Math.min(1,(t-t0)/ms),q=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;el.scrollTo({top:from+(to-from)*q,behavior:'instant'});if(k<1)raf=requestAnimationFrame(step)};
raf=requestAnimationFrame(step)})})()<\/script>`;

/** The site's page as HTML, fetched once and kept on the card. */
export function html(card) {
  card.page ||= (async () => {
    const full = await call(`/api/sites/${card.site.id}`);
    const content = { ...full.content, style: { ...full.content?.style, motion: 'off' } };   // a still picture is enough
    const page = freeze(await call('/api/preview', { method: 'POST', body: { template: full.template, content } }));
    const end = page.lastIndexOf('</body>');
    return end < 0 ? page + PAN : page.slice(0, end) + PAN + page.slice(end);
  })();
  card.page.catch(() => { card.page = null; });
  return card.page;
}

export async function draw(card) {
  const shot = card.el.querySelector('.shot');
  const frame = shot.querySelector('iframe');
  try {
    const page = await html(card);
    await new Promise((done) => {
      frame.addEventListener('load', () => { frame.classList.add('on'); shot.classList.add('done'); done(); }, { once: true });
      setTimeout(done, 4000);
      frame.srcdoc = page;
    });
  } catch {
    shot.querySelector('.state').textContent = 'Preview not available';
  }
  shot.classList.remove('loading');
}

export const pan = (frame, on) => frame.contentWindow?.postMessage({ dfPan: on }, '*');
