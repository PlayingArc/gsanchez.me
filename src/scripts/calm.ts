// Starts the live demos while the page is still. Each is a whole app, and starting one stops the page
// for a moment: unnoticed while you read, a stutter in the middle of a scroll.

type Job = { start: () => Promise<unknown> | void; from: number; late: number };

const STILL_MS = 140; // no scrolling for this long counts as still
const jobs: Job[] = [];
let moved = -Infinity;
let listening = false;
let busy = false;
let timer = 0;

// Not on import: Work.astro loads the TV's script at build time too.
const listen = () => {
  if (!listening) addEventListener('scroll', () => (moved = performance.now()), { passive: true });
  listening = true;
};

/** Runs `then` once the page is still, or after `late` ms of scrolling without a stop. */
export function onceStill(then: () => void, late = 2500) {
  listen();
  const from = performance.now();
  const look = () => {
    const now = performance.now();
    if (now - moved >= STILL_MS || now - from >= late) then();
    else setTimeout(look, 50);
  };
  look();
}

const next = () => {
  clearTimeout(timer);
  if (busy || !jobs.length) return;
  const now = performance.now();
  const still = now - moved >= STILL_MS && document.readyState === 'complete';
  const i = still ? 0 : jobs.findIndex((j) => now - j.from >= j.late);
  if (i < 0) return void (timer = window.setTimeout(next, 60));
  const [job] = jobs.splice(i, 1);
  busy = true;
  // One at a time, with room to breathe in between. One that never loads doesn't hold up the rest.
  Promise.race([job.start(), new Promise((r) => setTimeout(r, 6000))]).then(() =>
    setTimeout(() => {
      busy = false;
      next();
    }, 80),
  );
};

/** Runs `start` once the page is still, or after `late` ms of scrolling without a stop. It resolves
 *  when what it started has loaded. */
export function whenCalm(start: Job['start'], late = 2500) {
  listen();
  jobs.push({ start, late, from: performance.now() });
  next();
}

export const loaded = (f: HTMLIFrameElement) => new Promise((r) => f.addEventListener('load', r, { once: true }));

/** Calls back once the page has loaded and settled, where getting the demos going before anyone
 *  scrolls to them costs little: a computer, not a phone's memory or a slow or metered connection. */
export function whenSettled(then: () => void) {
  const { saveData, effectiveType } = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection ?? {};
  if (!matchMedia('(min-width: 961px) and (hover: hover) and (pointer: fine)').matches || saveData || /[23]g/.test(effectiveType ?? '')) return;
  const soon = () => setTimeout(then, 1500);
  if (document.readyState === 'complete') soon();
  else addEventListener('load', soon, { once: true });
}
