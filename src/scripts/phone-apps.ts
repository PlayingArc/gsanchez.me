// The phone apps (Apps.astro): the real apps, built for the browser, live in an iPhone on wide
// screens and on posters on phones. Shares how a demo plays and opens with the TV (crt-set.ts).

import { comeOut, grow, onSet, thaw } from './crt-set';
import { isTouch } from './touch';

const SCREEN_W = 393; // an iPhone's
// In here the demo's own note and way back aren't needed. The app is told the home indicator's height the
// way a browser tells it, through react-native-safe-area-context's probe.
const CSS = ' .demo-note{display:none!important}';
const HOME = ' body>div[style*="safe-area-inset"]{padding-bottom:26px!important}';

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
  const tintBar = ({ chan, glass }: (typeof apps)[number]) => {
    const doc = chan.querySelector('iframe')?.contentDocument;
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

  const play = (app: (typeof apps)[number]) => {
    const { card, chan, href } = app;
    if (chan.querySelector('iframe')) return;
    const f = document.createElement('iframe');
    f.className = 'crt__live';
    // As on the TV: out of the Tab order until a mouse is over it. Keyboards and screen readers have the link.
    f.tabIndex = -1;
    f.inert = !isTouch() && !card.querySelector('.phone:hover');
    f.title = card.querySelector('.panel__title')!.textContent!.trim();
    f.src = import.meta.env.DEV ? `${href}index.html` : href; // astro dev doesn't serve a folder's index.html
    f.addEventListener('load', () => {
      if (f.contentDocument) onSet(f.contentDocument, true, css());
      chan.classList.add('is-live');
      tintBar(app);
    });
    chan.append(f);
  };

  const near = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        const app = apps.find((a) => a.card === e.target)!;
        if (e.isIntersecting) play(app);
      }),
    { rootMargin: '200px' },
  );
  const seen = new Set<Element>();
  const inView = new IntersectionObserver((entries) => entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))));
  setInterval(() => apps.forEach((a) => seen.has(a.card) && !document.hidden && tintBar(a)), 250);

  strip.addEventListener('change', () =>
    apps.forEach(({ chan }) => {
      const doc = chan.querySelector('iframe')?.contentDocument;
      if (doc?.head) onSet(doc, true, css());
    }),
  );

  for (const app of apps) {
    const { card, chan, href } = app;
    fit.observe(chan);
    near.observe(card);
    inView.observe(card);
    const phone = card.querySelector<HTMLElement>('.phone')!;
    const hover = (e: PointerEvent) => {
      const f = chan.querySelector('iframe');
      if (f && !isTouch() && e.pointerType === 'mouse') thaw(f, e.type === 'pointerenter');
    };
    phone.addEventListener('pointerenter', hover);
    phone.addEventListener('pointerleave', hover);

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
