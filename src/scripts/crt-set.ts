// The TV: one CRT set you flip through with channel buttons. Powers on to colour
// bars when it scrolls into view, then tunes to CH 01. Tuning plays a burst of
// snow, swaps the screen, flashes the channel number and shows the channel's
// details. Work hosted on this site plays live on the screen (a same-origin
// iframe you can hover and click), after a picture of it that shows until you point at it; stepping inside switches the set off and the
// whole viewport on, as a big TV showing the real thing. This site's own channel plays
// a static twin of the page; stepping inside it just takes you back to the top.
// On narrow screens there is no set: each channel is a poster in a carousel you swipe (crt.css),
// its demo laid out for a phone, and stepping inside grows the demo out of the poster.

import { ASKED, fetchAhead, onceStill, onPoint, SETTLED, whenCalm, whenSettled } from './calm';
import { DASH_W, DASH_H } from './dashboards';
import { scramble } from './scramble';
import { isTouch } from './touch';

type Rect = { left: number; top: number; width: number; height: number }; // % of the render

/** The render (prototype/single-crt branch, prototype/crt-premade/): the IBM PCjr Color
 *  Display, "IBM PCjr 4863 Computer" by Freepoly.org, CC BY 4.0. Its tube opening was
 *  measured off the render's alpha; the keys are its contrast, tint and brightness
 *  controls and its power button. */
export const CRT = {
  body: '/tv/ibm-pcjr.webp',
  glass: '/tv/tube-glass.webp', // over the tube alone (scripts/tv-glass.mjs)
  source: 'https://sketchfab.com/3d-models/ibm-pcjr-4863-computer-freepolyorg-1c3c3cd0643d44d49a1771048da74c62',
  image: [1200, 1282] as const,
  screen: { left: 12.9, top: 5.9, width: 75.8, height: 52.3, radius: '6% / 8%' },
  keys: [
    { left: 56.25, top: 64.7, width: 3.4, height: 3.1 },
    { left: 62.1, top: 64.7, width: 3.4, height: 3.1 },
    { left: 67.1, top: 64.7, width: 3.4, height: 3.1 },
    { left: 77.5, top: 63.8, width: 5, height: 4.4 },
  ] as Rect[],
};

// Live demos lay out at this width, then scale down into the tube, or into a phone's poster.
const LIVE_W = 1024;
const POSTER_W = 390;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pad = (i: number) => String(i + 1).padStart(2, '0');

export function mountCrt() {
  const stage = document.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  const crt = stage.querySelector<HTMLElement>('[data-crt]')!;
  const screen = crt.querySelector<HTMLElement>('.crt__screen')!;
  const chans = [...crt.querySelectorAll<HTMLElement>('[data-crt-ch]')];
  const panels = [...stage.querySelectorAll<HTMLElement>('[data-panel]')];
  const gos = [...stage.querySelectorAll<HTMLElement>('[data-crt-go]')];
  const osd = crt.querySelector<HTMLElement>('[data-crt-osd]')!;
  const tag = crt.querySelector<HTMLElement>('[data-crt-tag]')!;

  const strip = matchMedia('(max-width: 960px)'); // the posters; as in crt.css
  const mouse = matchMedia('(min-width: 961px) and (hover: hover) and (pointer: fine)');
  const slots = panels.map((p) => p.querySelector<HTMLElement>('[data-screen]')!);

  // Has a channel's demo start once the page has been still for `still` ms (calm.ts). One at a time.
  let off = () => {};
  let asked = { i: -1, still: Infinity };
  const callOff = () => {
    off();
    asked = { i: -1, still: Infinity };
  };
  const ask = (i: number, still: number) => {
    if (asked.i === i && asked.still <= still) return;
    off();
    asked = { i, still };
    const own = whenCalm(() => goLive(chans[i]), still);
    // The next poster peeks in: have its demo playing by the time it's swiped to.
    const next = strip.matches && chans[i + 1] ? whenCalm(() => goLive(chans[i + 1]), SETTLED) : () => {};
    off = () => (own(), next());
    say();
  };

  // The channels play on the TV or, on narrow screens, each on its own poster. Moving an iframe
  // reloads it, so a demo already playing starts over when the window crosses the breakpoint.
  const bars = screen.querySelector('.crt__bars')!;
  const seat = () => {
    callOff();
    chans.forEach((c, i) => {
      c.querySelector('iframe')?.remove();
      c.classList.remove('is-live');
      if (strip.matches) slots[i].append(c);
      else bars.before(c);
    });
  };
  if (strip.matches) seat();

  // Fit the 640×480 static screens (whole in the tube, filling a poster) and size the live ones.
  const fit = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const box = target as HTMLElement;
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!w || !h) continue; // the one of the two that isn't showing
      const poster = box !== screen;
      const k = Math[poster ? 'max' : 'min'](w / DASH_W, h / DASH_H);
      const lw = poster ? POSTER_W : LIVE_W;
      box.style.setProperty('--k', String(k));
      box.style.setProperty('--ox', `${poster ? 0 : (w - DASH_W * k) / 2}px`);
      box.style.setProperty('--oy', `${poster ? 0 : (h - DASH_H * k) / 2}px`);
      box.style.setProperty('--lw', `${lw}px`);
      box.style.setProperty('--lk', String(w / lw));
      box.style.setProperty('--lh', `${(h * lw) / w}px`);
    }
  });
  [screen, ...slots].forEach((el) => fit.observe(el));

  // Hovering the screen with a mouse lets you try the live demo; leaving puts it back.
  let mouseOver = false;
  const tryLive = (e: PointerEvent) => {
    if (isTouch()) return; // never frozen on touch (below), so nothing to thaw
    mouseOver = e.type === 'pointerenter' && e.pointerType === 'mouse';
    screen.querySelectorAll('iframe').forEach((f) => thaw(f, mouseOver));
  };
  screen.addEventListener('pointerenter', tryLive);
  screen.addEventListener('pointerleave', tryLive);

  // A wheel over the screen that lands on the page instead of in the live demo (over "Step
  // inside", or before the demo has thawed) scrolls the demo all the same, not the page under
  // the set. One still carrying the page along (it scrolled just now) is left to the page, and a
  // channel that isn't playing live has nothing to scroll.
  let pageMoved = 0;
  addEventListener('scroll', () => (pageMoved = performance.now()), { passive: true });
  // Listened for only while a demo plays (`say`): Safari can't scroll the page past a listener that may stop
  // the wheel without asking it first.
  const onWheel = (e: WheelEvent) => {
    const c = chans[current];
    const root = c?.classList.contains('is-live') ? c.querySelector('iframe')?.contentDocument?.scrollingElement : null;
    if (!root || !e.cancelable || isTouch() || performance.now() - pageMoved < 200) return;
    e.preventDefault();
    // As far as the wheel would take the demo itself (in its own pixels, as the browser does).
    const px = e.deltaMode === 2 ? root.clientHeight : e.deltaMode === 1 ? 16 : 1;
    root.scrollBy({ left: e.deltaX * px, top: e.deltaY * px, behavior: 'instant' });
  };

  let current = -1;
  let pointed = false; // the demo on air was asked for by the mouse over the set, not by a channel button
  let osdTimer = 0;
  let tuneTimer = 0;

  // What the corner tag says about the channel on air.
  const say = () => {
    if (current < 0) return;
    const c = chans[current];
    const live = c.classList.contains('is-live');
    tag.textContent = !c.querySelector('iframe') && asked.i !== current
      ? `▶ ${tag.dataset.previewText}`
      : live
        ? `● ${tag.dataset.liveText}`
        : `◌ ${tag.dataset.tuningText}`;
    tag.classList.toggle('is-live', live);
    if (live) screen.addEventListener('wheel', onWheel, { passive: false });
    else screen.removeEventListener('wheel', onWheel);
  };

  // Made the first time its channel is tuned and then kept, so a demo's state
  // survives flipping away and back. Touch screens get it too (the static preview
  // rendered black on the iPhone); crt.css makes a tap on it step inside.
  const goLive = (c: HTMLElement) => {
    const href = c.dataset.live;
    if (!href || c.querySelector('iframe')) return;
    const f = document.createElement('iframe');
    f.className = 'crt__live';
    // Out of the Tab order and the accessibility tree until a mouse is over the screen
    // (above); keyboards and screen readers have "Step inside".
    f.tabIndex = -1;
    // Not on touch: iOS WebKit paints an inert iframe black, and a tap steps inside anyway.
    f.inert = !isTouch() && !mouseOver;
    f.title = panels[Number(c.dataset.crtCh)]?.querySelector('.panel__title')?.textContent?.trim() ?? href;
    // astro dev doesn't serve a public/ folder's index.html or extensionless .html (Cloudflare
    // does), e.g. /demos/tarimas/ or /en/demos/money-on-rails/overview.
    f.src = !import.meta.env.DEV
      ? href
      : href.startsWith('/demos/')
        ? `${href}index.html`
        : href.includes('/demos/money-on-rails/')
          ? `${href}.html`
          : href;
    // The demo's own pages: links under this path (its tabs) stay on the screen.
    const home = new URL(href, location.href).pathname.replace(/[^/]*$/, '');
    f.addEventListener('load', () => {
      const doc = f.contentDocument;
      if (doc) {
        ownHistory(f.contentWindow);
        onSet(doc);
        // A link out of the demo takes the whole page there, not the little screen.
        doc.addEventListener(
          'click',
          (e) => {
            const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
            // The twin has nothing to click but links: a click anywhere else is a click on the
            // screen, which on this site's own channel takes you back to the top.
            if (!a && c.dataset.here !== undefined && e.button === 0) return here();
            if (!a) return;
            const u = new URL(a.href);
            if (u.origin !== location.origin || !u.pathname.startsWith(home)) {
              e.preventDefault();
              location.href = u.href;
            }
          },
          true,
        );
      }
      c.classList.add('is-live');
      say();
    });
    c.append(f);
    return f;
  };

  const land = (i: number, still = ASKED) => {
    current = i;
    crt.classList.add('has-signal');
    chans.forEach((c, k) => (c.hidden = k !== i));
    light(i);
    panels.forEach((p) => {
      const on = Number(p.dataset.panel) === i;
      p.hidden = !on;
      if (on && !strip.matches) p.querySelectorAll<HTMLElement>('.panel__line, [data-scramble-child]').forEach((el) => scramble(el, 700));
    });
    osd.textContent = `CH ${pad(i)}`;
    crt.classList.add('show-osd');
    clearTimeout(osdTimer);
    osdTimer = window.setTimeout(() => crt.classList.remove('show-osd'), 1800);
    if (still === ASKED || (inView && !mouse.matches)) ask(i, still);
    say();
  };

  // The carousel. Its scroll position is the channel: swiping, the ticks and the keys all scroll
  // it, and the poster it rests on goes on air.
  const step = () => panels[1].offsetLeft - panels[0].offsetLeft;
  const at = () => Math.min(Math.max(stage.scrollLeft / step(), 0), chans.length - 1); // Safari rubber-bands
  const light = (i: number) => gos.forEach((g) => g.setAttribute('aria-pressed', String(Number(g.dataset.crtGo) === i)));
  let restTimer = 0;
  const slide = () => {
    if (!strip.matches || crt.classList.contains('is-leaving')) return;
    const x = at();
    const near = Math.round(x);
    light(near);
    // Not `scrollend`, which older Safaris lack. A finger holding it between two posters isn't rest.
    clearTimeout(restTimer);
    restTimer = window.setTimeout(() => {
      if (strip.matches && Math.abs(x - near) <= 0.02 && near !== current) land(near);
    }, 120);
  };
  stage.addEventListener('scroll', slide, { passive: true });
  strip.addEventListener('change', () => {
    clearTimeout(restTimer);
    seat();
    if (strip.matches) stage.scrollTo({ left: Math.max(current, 0) * step(), behavior: 'instant' });
    if (current >= 0) land(current);
  });

  const tune = (i: number, still = ASKED) => {
    if (still === ASKED) pointed = false;
    i = (i + chans.length) % chans.length;
    if (strip.matches && Math.abs(at() - i) > 0.02) {
      stage.scrollTo({ left: i * step(), behavior: reduced() ? 'instant' : 'smooth' });
      return; // it goes on air when the scroll comes to rest
    }
    if (i === current) return ask(i, still);
    clearTimeout(tuneTimer);
    if (reduced() || strip.matches) return land(i, still);
    crt.classList.remove('is-tuning');
    void crt.offsetWidth; // restart the snow burst
    crt.classList.add('is-tuning');
    tuneTimer = window.setTimeout(() => {
      land(i, still);
      tuneTimer = window.setTimeout(() => crt.classList.remove('is-tuning'), 140);
    }, 260);
  };

  // Step into a channel: into a live demo where it is now (its filters, its tab). This site's
  // own channel plays its twin, but stepping into it keeps you on the real page (backToTop).
  const enter = (i: number) => {
    if (chans[i].dataset.here !== undefined) return here();
    let href = chans[i].dataset.href!;
    try {
      // A demo still on its way reads about:blank, which is nowhere to send anyone.
      const at = chans[i].querySelector('iframe')?.contentWindow?.location;
      if (at?.origin === location.origin && at.protocol.startsWith('http')) href = at.href;
    } catch {}
    if (strip.matches) grow(crt, chans[i], href);
    else launch(crt, chans[i], href);
  };

  // The set switches off as for any channel, then you're back at the top where you already were.
  // It switches back on once it's out of sight, so it's still on air when you scroll down again.
  const here = () => {
    if (crt.classList.contains('is-leaving')) return;
    if (reduced() || strip.matches) return backToTop(reduced());
    crt.classList.add('is-leaving');
    setTimeout(() => {
      backToTop(false);
      const io = new IntersectionObserver(([e]) => {
        if (e.isIntersecting) return;
        io.disconnect();
        crt.classList.remove('is-leaving');
      });
      io.observe(crt);
    }, 520);
  };

  gos.forEach((g) => g.addEventListener('click', () => tune(Number(g.dataset.crtGo))));
  stage.querySelectorAll<HTMLElement>('[data-crt-step]').forEach((b) =>
    b.addEventListener('click', () => tune((current < 0 ? 0 : current) + Number(b.dataset.crtStep))),
  );
  crt.querySelector('[data-crt-enter]')!.addEventListener('click', () => (current < 0 ? tune(first()) : enter(current)));
  // The details' "Step inside" and the index below. A modified or middle click is left to
  // the browser (a new tab or window), like any link.
  document.querySelectorAll<HTMLAnchorElement>('[data-launch]').forEach((a) =>
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      const i = Number(a.dataset.launch);
      if (strip.matches && stage.contains(a) && i !== current) tune(i); // a poster peeking in
      else enter(i);
    }),
  );
  // On a phone the whole poster is the way in; one that's peeking comes to the front first.
  panels.forEach((p, i) =>
    p.addEventListener('click', (e) => {
      if (!strip.matches || (e.target as Element).closest('a')) return;
      if (i === current) enter(i);
      else tune(i);
    }),
  );

  // Number keys pick a channel, +/- step, while focus is in the TV (the stage takes focus).
  stage.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= chans.length) tune(n - 1);
    else if (e.key === '+' || e.key === '=') tune(current + 1);
    else if (e.key === '-') tune(current - 1);
  });

  // CH 01, unless the carousel has already been swiped.
  const first = () => (strip.matches ? Math.round(at()) : 0);

  // Power on to colour bars the first time the set is seen, then land on CH 01. Posters just start.
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting) || crt.classList.contains('is-on')) return;
      crt.classList.add('is-on');
      // It tunes in once the page is still; the demo itself waits longer (below).
      setTimeout(() => onceStill(() => current < 0 && tune(first(), SETTLED)), reduced() || strip.matches ? 0 : 1300);
    },
    { threshold: 0.35 },
  );
  // Out of sight, the set's demos are kept from being drawn (crt.css).
  // Coming near, the first one is drawn once behind the dark screen while the page is still: its first
  // picture is a lot of work, and would hold up the scroll if it waited for the set to power on.
  new IntersectionObserver(
    ([e]) => {
      stage.classList.toggle('is-away', !e.isIntersecting);
      if (e.isIntersecting) onceStill(() => crt.classList.add('is-primed'), Infinity);
    },
    { rootMargin: '150%' },
  ).observe(stage);

  // With a mouse, its demo starts once someone points at the set or at a way in, or picks a channel. Stopping
  // there isn't enough: a slow computer can be a second or two at it, and they may scroll on meanwhile.
  onPoint(crt, () => {
    if (asked.still <= ASKED) return;
    pointed = true;
    ask(Math.max(current, 0), ASKED);
  });
  crt.addEventListener('pointerleave', () => {
    if (pointed) callOff(); // only passing, unless it has started
    pointed = false;
    say();
  });
  stage.querySelectorAll<HTMLElement>('[data-launch]').forEach((a) => onPoint(a, () => ask(Number(a.dataset.launch), ASKED)));
  // On a touch screen there's nothing to point with, so there it starts once they've stopped. Not if they've gone on.
  let inView = false;
  new IntersectionObserver(
    ([e]) => {
      inView = e.intersectionRatio >= 0.3;
      if (!inView) callOff();
      else if (current >= 0 && !mouse.matches) ask(current, SETTLED);
      say();
    },
    { threshold: 0.3 },
  ).observe(stage);

  // As the set comes near: its pictures, the stand-ins for the demos among them.
  const warmUp = () => {
    near.disconnect();
    if (!strip.matches)
      crt.querySelectorAll('img').forEach((img) => {
        img.loading = 'eager';
        img.decode().catch(() => {});
      });
  };
  const near = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && warmUp(), { rootMargin: '120%' });
  near.observe(stage);
  whenSettled(() => {
    warmUp();
    fetchAhead(chans[0].dataset.live!);
  });

  seen.observe(crt);
  slots.forEach((el) => seen.observe(el));

  // Coming back with the Back button can restore the page mid-launch; clear it.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    document.querySelector('.launch')?.remove();
    document.documentElement.classList.remove('is-launching');
    crt.classList.remove('is-leaving');
    chans.forEach((c) => {
      if (c.classList.contains('is-inside')) comeOut(c);
    });
  });
}

// Lets a mouse use a live demo, or freezes it again.
export function thaw(f: HTMLIFrameElement, on: boolean) {
  f.inert = !on;
  // Chromium keeps routing the wheel past a frame that was inert (it scrolled the page, not
  // the demo); re-laying the frame out refreshes that. Its document and scroll are kept.
  if (!on) return;
  f.style.display = 'none';
  void f.offsetWidth;
  f.style.display = '';
}

// Puts a demo that had taken over the window back where it plays.
export function comeOut(c: HTMLElement, css = '') {
  c.hidePopover();
  c.removeAttribute('popover');
  c.classList.remove('is-inside', 'is-growing');
  c.getAnimations().forEach((a) => a.cancel());
  const f = c.querySelector('iframe');
  f?.removeAttribute('style');
  if (f?.contentDocument) onSet(f.contentDocument, true, css);
}

// Back to the top of the page with a short note (Hero.astro), focus on the hero, and no new
// history entry: Back still leaves the page as it would have before.
let noteTimer = 0;
function backToTop(still: boolean) {
  scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' });
  document.querySelector<HTMLElement>('#top')?.focus({ preventScroll: true });
  const note = document.querySelector<HTMLElement>('[data-here-note]');
  if (!note) return;
  note.textContent = note.dataset.hereNote!;
  note.classList.add('is-on');
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => {
    note.classList.remove('is-on');
    noteTimer = window.setTimeout(() => (note.textContent = ''), 400);
  }, 4500);
}

// On the set, a demo drops its own "back to gsanchez.me" bar and its scrollbars; stepping
// inside puts them back, as the real page has them. Its scrolling stays on the screen: at the
// demo's top or bottom it doesn't run on into the page. A panel in it that holds on to its own
// (overscroll-behavior: contain) hands it on to the demo instead: Chromium latches the wheel to
// such a panel even when it has nothing to scroll, so over one the gesture did nothing.
export function onSet(doc: Document, on = true, css = '') {
  doc.querySelector('style[data-on-set]')?.remove();
  if (!on) return;
  const st = doc.createElement('style');
  st.dataset.onSet = '';
  st.textContent =
    '.dz-frame{display:none!important} html{scrollbar-width:none} ::-webkit-scrollbar{display:none}' +
    ' *{overscroll-behavior:auto!important} html{overscroll-behavior:contain!important}' +
    css;
  doc.head.append(st);
}

// A page's frames share its Back history, so a demo going back (closing a form it had opened) could take
// this page back instead: up to where you were before a menu link, or off the site. On the set a demo
// keeps a history of its own, and the browser's never hears of it. Call it once per document.
export function ownHistory(win: Window | null) {
  if (!win) return;
  const { history: h, location: at } = win;
  const own = h.replaceState.bind(h);
  // A page on its way out refuses this, and it isn't worth an error then.
  const replace: History['replaceState'] = (...entry) => {
    try {
      own(...entry);
    } catch {}
  };
  const been = [{ state: h.state, url: at.href }];
  let i = 0;
  const put = (k: number, state: unknown, url?: string | URL | null) => {
    replace(state, '', url);
    i = k;
    been.splice(k, 1, { state: h.state, url: at.href });
  };
  h.replaceState = (state, _, url) => put(i, state, url);
  h.pushState = (state, _, url) => {
    been.length = i + 1; // going somewhere new drops what was ahead
    put(i + 1, state, url);
  };
  // Later, as the browser does it.
  h.go = (n = 0) =>
    void win.setTimeout(() => {
      const to = been[i + n];
      if (!n || !to) return;
      i += n;
      replace(to.state, '', to.url);
      const Pop = (win as Window & typeof globalThis).PopStateEvent;
      win.dispatchEvent(new Pop('popstate', { state: to.state }));
    });
  h.back = () => h.go(-1);
  h.forward = () => h.go(1);
}

// Step inside. The set switches off to a dot, then the whole viewport switches on as the
// big TV showing the real page: the live demo already playing on the set, lifted into the
// top layer (a popover, so the iframe isn't moved and doesn't reload) at the window's
// size. It's loaded, drawn and in the state you left it, and the power-on ends on it
// unfiltered, so the navigation swaps identical pixels instead of jumping from a picture
// of the page to the page. A channel not on air ends on black instead.
function launch(crt: HTMLElement, chan: HTMLElement, href: string) {
  if (crt.classList.contains('is-leaving')) return;
  if (reduced()) {
    location.href = href;
    return;
  }
  const f = chan.hidden ? null : chan.querySelector<HTMLIFrameElement>('iframe.crt__live');
  // Re-lay the demo out at the window's size (letterboxed in the tube) as the set starts
  // to collapse, so its charts have settled at that size by the time it's full-screen.
  const resize = () => {
    const doc = f?.contentDocument;
    if (!f || !doc) return false;
    const r = chan.getBoundingClientRect();
    const k = Math.min(r.width / innerWidth, r.height / innerHeight);
    f.style.cssText = `width:${innerWidth}px;height:${innerHeight}px;left:${(r.width - innerWidth * k) / 2}px;top:${(r.height - innerHeight * k) / 2}px;transform:scale(${k})`;
    onSet(doc, false);
    f.contentWindow?.scrollTo(0, 0); // the real page opens at the top
    return true;
  };
  const onAir =
    f && chan.classList.contains('is-live') && resize()
      ? Promise.resolve(true)
      : !f
        ? Promise.resolve(false)
        : Promise.race([
            new Promise<boolean>((r) => f.addEventListener('load', () => r(resize()), { once: true })),
            wait(4000).then(() => false),
          ]);
  crt.classList.add('is-leaving');

  Promise.all([wait(420), onAir]).then(([, ok]) => {
    document.documentElement.classList.add('is-launching');
    if (!ok || !f || !('showPopover' in chan)) { // no popover before Safari 17 and Firefox 125
      const black = document.createElement('div');
      black.className = 'launch';
      document.body.append(black);
      black.getBoundingClientRect();
      black.classList.add('is-on');
      setTimeout(() => (location.href = href), 250);
      return;
    }
    f.style.left = f.style.top = f.style.transform = '';
    chan.popover = 'manual';
    chan.classList.add('is-inside');
    chan.showPopover();
    setTimeout(() => (location.href = href), 800);
  });
}

// Step inside from a poster: its demo, laid out at the window's size, grows from where it plays to
// the whole screen (in the top layer, so it doesn't reload), and the page itself takes over.
export function grow(crt: HTMLElement, chan: HTMLElement, href: string) {
  if (crt.classList.contains('is-leaving')) return;
  const f = chan.querySelector<HTMLIFrameElement>('iframe.crt__live');
  const doc = f?.contentDocument;
  if (reduced() || !f || !doc || !chan.classList.contains('is-live') || !('showPopover' in chan)) {
    location.href = href;
    return;
  }
  crt.classList.add('is-leaving');
  document.documentElement.classList.add('is-launching');
  const r = chan.getBoundingClientRect();
  const k = r.width / innerWidth;
  onSet(doc, false);
  f.contentWindow?.scrollTo(0, 0); // the real page opens at the top
  chan.popover = 'manual';
  chan.classList.add('is-inside', 'is-growing');
  chan.showPopover();
  chan.animate(
    [
      { transform: `translate(${r.left}px, ${r.top}px) scale(${k})`, clipPath: `inset(0 0 ${Math.max(innerHeight - r.height / k, 0)}px 0)` },
      { transform: 'none', clipPath: 'inset(0)' },
    ],
    { duration: 480, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', fill: 'both' },
  );
  // A timer, not the animation's end: a page in the background doesn't run animations.
  setTimeout(() => (location.href = href), 500);
}
