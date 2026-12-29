// The phone apps (Apps.astro): the real apps, built for the browser, live in an iPhone on wide
// screens and on posters on phones. On a computer the page tells each one's story as you scroll. Shares how a demo plays and opens with the TV (crt-set.ts).

import { loaded, whenCalm, whenSettled } from './calm';
import { comeOut, grow, onSet, ownHistory, thaw } from './crt-set';
import { isTouch } from './touch';

const SCREEN_W = 393; // an iPhone's
// In here the demo's own note and way back aren't needed. The app is told the home indicator's height the
// way a browser tells it, through react-native-safe-area-context's probe.
const CSS = ' .demo-note{display:none!important} [role="tab"]:focus-visible{outline:0!important;box-shadow:none!important}';
// At its top or bottom, the page scrolls on.
const HOME = ' html{overscroll-behavior:auto!important} body>div[style*="safe-area-inset"]{padding-bottom:26px!important}';

// Where the app goes at each step of its story (its name, the summary, three features, the details): a tab's
// test id or its words.
const TOUR: Record<string, string[]> = {
  '/demos/powdr/': ['Today', 'Today', 'Goal', 'Plan', 'Progress', 'Today'],
  '/demos/budget-app/': ['tab-index', 'tab-index', 'add-transaction', 'tab-accounts', 'tab-transactions', 'tab-index'],
};
const STEP_VH = 0.68; // how much scrolling a step takes, in screens; the track in phone.css is 1 + 5 × this

/** A mouse press, start to end: the apps' controls listen to different parts of it. */
function press(el: Element, x = 0, y = 0) {
  const init = { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y };
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
    el.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, { ...init, pointerType: 'mouse', isPrimary: true }) : new MouseEvent(type, init));
}

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const between = (v: number, from: number, to: number) => clamp((v - from) / (to - from));
const ease = (v: number) => 1 - (1 - v) ** 3;
const smooth = (v: number) => v * v * (3 - 2 * v);

export function mountApps() {
  const stage = document.querySelector<HTMLElement>('[data-apps]');
  if (!stage) return;
  const strip = matchMedia('(max-width: 960px)'); // the posters; as in crt.css
  const css = () => (strip.matches ? CSS : CSS + HOME);

  const apps = [...stage.querySelectorAll<HTMLElement>('[data-app]')].map((card) => ({
    card,
    href: card.dataset.app!,
    chan: card.querySelector<HTMLElement>('[data-app-screen]')!,
    glass: card.querySelector<HTMLElement>('.phone__glass')!,
    phone: card.querySelector<HTMLElement>('.phone')!,
    steps: [...card.querySelectorAll<HTMLElement>('.app__step')],
    top: 0, // where its screen is pinned
    asked: false, // its app is on its way
    at: -1, // the step on show
    used: false, // someone has clicked into the app: the story leaves it alone until its next step
    lost: false, // they left it somewhere the story can't lead on from, like a workout or an open form
    frame: null as HTMLIFrameElement | null, // the copy of the app on show
    spare: null as HTMLIFrameElement | null, // a fresh one getting ready behind it, when it's lost
    now: NaN, // how far the story has got, in steps, following the scroll
  }));

  const fit = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const box = target as HTMLElement;
      if (!box.clientWidth || box.classList.contains('is-inside')) continue;
      const k = box.clientWidth / SCREEN_W;
      box.style.setProperty('--lw', `${SCREEN_W}px`);
      box.style.setProperty('--lk', String(k));
      box.style.setProperty('--lh', `${box.clientHeight / k}px`);
    }
  });

  // The status bar takes the colour at the top of the app: what's drawn there, back to front.
  const tintBar = ({ frame, glass }: (typeof apps)[number]) => {
    const doc = frame?.contentDocument;
    if (!doc?.body || strip.matches) return;
    let rgb = [255, 255, 255];
    for (const el of doc.elementsFromPoint(SCREEN_W / 2, 1).reverse()) {
      const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number);
      if (!c || el === doc.documentElement) continue;
      const a = c[3] ?? 1;
      rgb = rgb.map((v, i) => v * (1 - a) + c[i] * a);
    }
    glass.style.setProperty('--strip', `rgb(${rgb.map(Math.round).join(' ')})`);
    glass.classList.toggle('is-dark', rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 < 128);
  };

  const load = (app: (typeof apps)[number], ready: (f: HTMLIFrameElement) => void) => {
    const f = document.createElement('iframe');
    f.className = 'crt__live';
    // As on the TV: out of the Tab order until it's in use. Keyboards and screen readers have the link.
    f.tabIndex = -1;
    f.inert = !isTouch();
    f.title = app.card.querySelector('.panel__title')!.textContent!.trim();
    f.src = import.meta.env.DEV ? `${app.href}index.html` : app.href; // astro dev doesn't serve a folder's index.html
    f.addEventListener('load', () => {
      if (f.contentDocument) onSet(f.contentDocument, true, css());
      ownHistory(f.contentWindow);
      hush(app, f);
      f.contentDocument?.addEventListener('click', () => f === app.frame && app.used && ahead(app));
      ready(f);
    });
    app.chan.append(f);
    return f;
  };
  const play = (app: (typeof apps)[number]) => {
    if (app.asked) return;
    app.asked = true;
    whenCalm(() =>
      loaded(
        (app.frame = load(app, () => {
          app.chan.classList.add('is-live');
          tintBar(app);
          visit(app);
        })),
      ),
      strip.matches ? Infinity : undefined, // a poster has its picture to show, so there it never cuts in on a scroll
    );
  };

  // Until someone clicks it, the app can't take the focus or scroll to its own things: from in there the
  // browser would scroll this page to the phone, and the page's scroll keys would stop working.
  const hush = (app: (typeof apps)[number], f: HTMLIFrameElement) => {
    const proto = (f.contentWindow as (Window & typeof globalThis) | null)?.HTMLElement.prototype;
    if (!proto) return;
    for (const name of ['focus', 'scrollIntoView'] as const) {
      const own = proto[name];
      proto[name] = function (this: HTMLElement, arg?: any) {
        if (!app.used || f !== app.frame) return;
        // Even then, only inside the app: the page stays where it is.
        if (name === 'focus') return own.call(this, { ...arg, preventScroll: true });
        const y = scrollY;
        own.call(this, arg);
        if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
      };
    }
  };

  // Whether the app is on one of its tabs, with nothing over them. Asked before it's frozen: a frozen
  // page has nothing under any point.
  const onTabs = (doc: Document) => {
    const tab = doc.querySelector('[role="tab"]');
    const b = tab?.getBoundingClientRect();
    return !!b?.width && !doc.querySelector('[aria-label="Close"]') && tab!.contains(doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  };
  const freeze = (app: (typeof apps)[number]) => {
    const f = app.frame;
    if (!f || f.inert) return;
    app.lost = !f.contentDocument || !onTabs(f.contentDocument);
    app.phone.classList.remove('is-in-use');
    f.blur();
    thaw(f, false);
    if (app.lost && scrolly.matches) prepare(app);
  };

  // A lost app isn't started over in view, which would flash: a fresh copy loads out of sight, goes to the
  // story's screen, and fades in over the old one.
  const prepare = (app: (typeof apps)[number]) => {
    if (app.spare) return;
    app.spare = load(app, () => visit(app));
    app.spare.classList.add('is-spare');
  };
  const swap = (app: (typeof apps)[number]) => {
    const { frame: old, spare } = app;
    if (!spare) return;
    app.frame = spare;
    app.spare = null;
    app.lost = false;
    spare.classList.remove('is-spare');
    setTimeout(() => old?.remove(), 400); // once it's covered
  };

  // Gone into something the story can't lead on from: have a fresh copy ready by the time they scroll on.
  const ahead = (app: (typeof apps)[number]) =>
    setTimeout(() => {
      const doc = app.frame?.contentDocument;
      if (app.used && scrolly.matches && doc && !app.frame!.inert && !onTabs(doc)) prepare(app);
    }, 600);

  // Takes the app to the screen its story is on.
  const visit = (app: (typeof apps)[number]) => {
    if (!scrolly.matches || app.used || app.at < 0 || !app.chan.classList.contains('is-live')) return;
    if (app.lost) prepare(app);
    const f = app.lost ? app.spare! : app.frame!;
    const step = app.at;
    const to = TOUR[app.href]?.[step];
    const doc = () => f.contentDocument;
    if (!to) return;
    const sheet = doc()?.querySelector('[aria-label="Close"]');
    if (sheet) press(sheet);
    // An app that has only just loaded may not have drawn its tabs yet.
    const go = (tries: number) => {
      if (app.used || app.at !== step || !f.isConnected) return;
      const el = doc()?.querySelector(`[data-testid="${to}"]`) ?? [...(doc()?.querySelectorAll('[role="tab"]') ?? [])].find((e) => e.textContent?.trim() === to);
      if (!el) return void (tries && setTimeout(go, 100, tries - 1));
      press(el);
      // Shown once it has drawn that screen.
      if (f === app.spare) setTimeout(() => f === app.spare && !app.used && swap(app), 200);
    };
    setTimeout(go, sheet ? 350 : 0, 100);
  };

  // The story: the phone rises over the app's name and moves beside the text. It always faces you: it's
  // a flat drawing, and turning it shows.
  const scrolly = matchMedia('(min-width: 961px) and (min-height: 560px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const draw = (app: (typeof apps)[number], i: number) => {
    const { card, phone, steps, now } = app;
    const side = i % 2 ? -1 : 1;
    const rise = ease(between(now, 0, 0.75));
    const aside = smooth(between(now, 0.5, 0.95));
    const past = now + 0.35; // a step gives way a little before the next one is centred
    const at = Math.min(Math.max(Math.floor(past), 0), steps.length);
    const y = (1 - rise) * innerHeight * 0.62;
    const x = side * aside * Math.min(innerWidth * 0.21, 420);
    // At rest it's on whole pixels and no longer a layer of its own, so its small text is sharp.
    const still = rise === 1 && (aside === 0 || aside === 1);
    phone.style.willChange = still ? 'auto' : 'transform';
    phone.style.transform = still
      ? `translate(${Math.round(x)}px, 0)`
      : `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(1 + (1 - rise) * 0.15).toFixed(4)})`;
    card.style.setProperty('--word', String(1 - smooth(between(now, 0.4, 0.8))));
    card.style.setProperty('--wash', String(1 - smooth(between(now, 0.5, 1))));
    card.style.setProperty('--text', String(smooth(between(now, 0.75, 0.95))));
    if (at === app.at) return;
    app.at = at;
    if (app.used) {
      freeze(app);
      app.used = false;
    }
    steps.forEach((s, k) => {
      s.classList.toggle('is-on', k === Math.max(at - 1, 0));
      s.classList.toggle('is-past', k < at - 1);
    });
    visit(app);
  };

  // Follows the scroll a touch behind it, so a mouse wheel's jumps come out smooth.
  let frame = 0;
  const follow = () => {
    frame = 0;
    if (!scrolly.matches) return;
    let moving = false;
    apps.forEach((app, i) => {
      const r = app.card.getBoundingClientRect();
      const goal = Math.min(Math.max((app.top - r.top) / (innerHeight * STEP_VH), 0), 5);
      const off = r.top > innerHeight || r.bottom < 0;
      if (Number.isNaN(app.now) || off || Math.abs(goal - app.now) < 0.001) {
        if (app.now === goal) return;
        app.now = goal;
      } else {
        app.now += (goal - app.now) * 0.16;
        moving = true;
      }
      draw(app, i);
    });
    if (moving) queue();
  };
  const queue = () => (frame ||= requestAnimationFrame(follow));
  const setStory = () => {
    stage.classList.toggle('is-scrolly', scrolly.matches);
    for (const app of apps) {
      app.now = NaN;
      app.at = -1;
      app.top = parseFloat(getComputedStyle(app.card.querySelector('.app__pin')!).top) || 0;
      if (!scrolly.matches) app.phone.style.transform = app.phone.style.willChange = '';
    }
    follow();
  };
  scrolly.addEventListener('change', setStory);
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  setStory();

  const near = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        const app = apps.find((a) => a.card === e.target)!;
        if (e.isIntersecting && !strip.matches) play(app);
      }),
    { rootMargin: '200%' },
  );
  // On a phone, only the poster in front: until then its picture stands in for the app.
  const inFront = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && strip.matches && play(apps.find((a) => a.card === e.target)!)),
    { threshold: 0.6 },
  );
  whenSettled(() => apps.forEach(play));
  const away = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('is-away', !e.isIntersecting)), { rootMargin: '60%' });
  const seen = new Set<Element>();
  const inView = new IntersectionObserver((entries) => entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))));
  setInterval(() => apps.forEach((a) => seen.has(a.card) && !document.hidden && tintBar(a)), 250);

  strip.addEventListener('change', () =>
    apps.forEach(({ frame }) => {
      const doc = frame?.contentDocument;
      if (doc?.head) onSet(doc, true, css());
    }),
  );
  // Between the posters and the iPhones, what counts as near changes.
  strip.addEventListener('change', () =>
    apps.forEach(({ card }) => {
      for (const io of [near, inFront]) {
        io.unobserve(card);
        io.observe(card); // which reports where it is now
      }
    }),
  );

  for (const app of apps) {
    const { card, chan, href } = app;
    fit.observe(chan);
    near.observe(card);
    away.observe(card);
    inFront.observe(card);
    inView.observe(card);
    // The app is frozen until it's clicked, so a wheel over it scrolls the page; that click counts in the
    // app too. It's frozen again when the mouse leaves.
    const { phone, steps } = app;
    phone.addEventListener('click', (e) => {
      const f = app.frame;
      if (strip.matches || isTouch() || !f?.contentDocument || !f.inert) return;
      app.used = true;
      phone.classList.add('was-used'); // the hint has done its job
      phone.classList.add('is-in-use');
      thaw(f, true);
      const r = f.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * f.clientWidth;
      const y = ((e.clientY - r.top) / r.height) * f.clientHeight;
      const el = f.contentDocument.elementFromPoint(x, y);
      if (!el) return;
      press(el, x, y);
      ahead(app);
      f.focus({ preventScroll: true });
      if (el.matches('input, textarea')) (el as HTMLElement).focus({ preventScroll: true });
    });
    phone.addEventListener('pointerleave', () => !isTouch() && freeze(app));
    // Tabbing to a link in a step that isn't showing scrolls to it.
    steps.forEach((step, k) =>
      step.addEventListener('focusin', () => {
        if (!scrolly.matches || app.at === k + 1) return;
        const top = scrollY + card.getBoundingClientRect().top + innerHeight * STEP_VH * (k + 1);
        scrollTo({ top, behavior: 'instant' });
      }),
    );

    // On a phone the whole poster is the way in; one that's peeking comes to the front first. A tap on
    // the iPhone of a wide touch screen opens the app too, as it can't be used in there.
    card.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const target = e.target as Element;
      if (!strip.matches) {
        if (isTouch() && target.closest('.phone')) location.href = href;
        return;
      }
      e.preventDefault();
      const r = card.getBoundingClientRect();
      if (Math.abs(r.left + r.width / 2 - innerWidth / 2) > 40) card.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      else grow(stage, chan, href);
    });
  }

  // Coming back with the Back button can restore the page mid-launch; clear it.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    stage.classList.remove('is-leaving');
    document.documentElement.classList.remove('is-launching');
    apps.forEach(({ chan }) => chan.classList.contains('is-inside') && comeOut(chan, css()));
  });
}
