// Starts the live demos while the page is still. Each is a whole app, and starting one stops the page
// for a moment: unnoticed while you read, a stutter in the middle of a scroll. So none starts on its way
// past: a picture stands in for it (scripts/og-images.mjs) until someone points at it or, on a touch screen, stops there.

type Job = { start: () => HTMLIFrameElement | undefined; still: number };

/** How long the page has been still before a demo starts: by itself, because someone has stopped at it... */
export const SETTLED = 2000;
/** ...or because they point at it or pick its channel. Longer than the pause between two flicks of a scroll. */
export const ASKED = 400;

const STILL_MS = 140; // no scrolling for this long counts as still
const jobs: Job[] = [];
let moved = -Infinity;
let listening = false;
let starting: { job: Job; frame: HTMLIFrameElement } | null = null; // on its way, not loaded yet
let timer = 0;
let frame = 0;

// Not on import: Work.astro loads the TV's script at build time too.
const listen = () => {
  if (listening) return;
  listening = true;
  // Captured, so swiping the posters counts too.
  addEventListener('scroll', () => {
    moved = performance.now();
    // Off again before it had loaded: its scripts would run in the middle of the scroll. It starts over later.
    if (!starting) return;
    starting.frame.remove();
    jobs.unshift(starting.job);
    starting = null;
    next();
  }, { passive: true, capture: true });
};

/** Runs `then` once the page has been still for `still` ms, or after `late` ms of scrolling without a stop. */
export function onceStill(then: () => void, late = 2500, still = STILL_MS) {
  listen();
  const from = performance.now();
  const look = () => {
    const now = performance.now();
    if (now - moved >= still || now - from >= late) then();
    else setTimeout(look, 50);
  };
  look();
}

const next = () => {
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  if (starting || !jobs.length) return;
  if (document.readyState !== 'complete') return addEventListener('load', next, { once: true });
  const wait = Math.min(...jobs.map((j) => j.still)) - (performance.now() - moved);
  // On the next frame: a page too busy to draw hears of a scroll late, but always before its frame.
  if (wait > 0) timer = window.setTimeout(next, wait + 1);
  else frame = requestAnimationFrame(start);
};

const start = () => {
  const still = performance.now() - moved;
  const i = jobs.findIndex((j) => still >= j.still);
  if (i < 0) return next();
  const [job] = jobs.splice(i, 1);
  const f = job.start();
  if (!f) return next();
  const mine = (starting = { job, frame: f });
  // One at a time, with room to breathe in between. One that never loads doesn't hold up the rest.
  const done = () => {
    if (starting !== mine) return;
    starting = null;
    timer = window.setTimeout(next, 80);
  };
  f.addEventListener('load', done, { once: true });
  setTimeout(done, 6000);
};

/** Calls `start` once the page has been still for `still` ms, never during a scroll. It makes the demo's
 *  iframe, if it's still wanted, and is called again if a scroll had to take that away. Returns how to call it off, which says
 *  whether it was in time. */
export function whenCalm(start: Job['start'], still: number) {
  listen();
  const job = { start, still };
  jobs.push(job);
  clearTimeout(timer);
  timer = window.setTimeout(next); // not before the caller has what this returns
  return () => {
    const i = jobs.indexOf(job);
    if (i >= 0) jobs.splice(i, 1);
    return i >= 0;
  };
}

/** Calls back whenever a mouse moves over `el`. A page scrolling under a resting one doesn't count, though
 *  browsers report that as a move as well. */
export function onPoint(el: HTMLElement, then: () => void) {
  let at = '';
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const now = `${e.clientX},${e.clientY}`;
    if (at && now !== at) then();
    at = now;
  });
  el.addEventListener('pointerleave', () => (at = ''));
}

/** Calls back once the page has loaded and settled, where getting something ahead of time costs little: a
 *  computer, not a phone's memory or a slow or metered connection. */
export function whenSettled(then: () => void) {
  const { saveData, effectiveType } = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection ?? {};
  if (!matchMedia('(min-width: 961px) and (hover: hover) and (pointer: fine)').matches || saveData || /[23]g/.test(effectiveType ?? '')) return;
  const soon = () => setTimeout(then, 1500);
  if (document.readyState === 'complete') soon();
  else addEventListener('load', soon, { once: true });
}

/** Downloads a demo's page, scripts and styles, so that starting it later is only the start. */
export async function fetchAhead(href: string) {
  if (import.meta.env.DEV) return; // which serves it at another address
  const get = (url: string) => fetch(url, { priority: 'low' });
  try {
    const page = await get(href);
    const doc = new DOMParser().parseFromString(await page.text(), 'text/html');
    // Read to the end, or the browser needn't keep them. As blobs, they stay out of this page's memory.
    for (const el of doc.querySelectorAll('script[src], link[rel="stylesheet"]'))
      await (await get(new URL(el.getAttribute('src') ?? el.getAttribute('href')!, page.url).href)).blob();
  } catch {} // then it's downloaded when it starts
}
