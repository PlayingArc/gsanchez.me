// A scroll recorder for the phone (#35), loaded only with ?scroll-log in the address. The
// jump in #35 shows on an iPhone and nowhere else, and iOS has no layout-shift API, so this
// writes down what the page saw, frame by frame, and says it on screen:
//   - a jump: scrollY moving in one frame by over a third of the screen, or against the
//     direction the finger was going by over 60px;
//   - what came just before it: the window resizing (a toolbar), the page changing height,
//     and any scroll or focus the page's own scripts asked for, with the line that asked.
// A jump seen on the phone with nothing in the log means the scroll position never moved:
// what showed was the browser's drawing, not the page. "Copy" puts the whole log on the
// clipboard to paste into the issue. With &fx=off the ASCII fields, the TV's filters and
// every animation are off too, to see whether the jump follows them.

type Entry = { t: number; kind: string; [k: string]: unknown };

export function mountScrollLog(fxOff: boolean) {
  const root = document.documentElement;
  if (fxOff) {
    root.classList.add('fx-off');
    const st = document.createElement('style');
    st.textContent =
      // display:none, not hidden: at 0x0 ascii-field.ts stops drawing too. They're absolute, so nothing moves.
      '.fx-off canvas{display:none!important}' +
      '.fx-off *,.fx-off *::before,.fx-off *::after{animation:none!important;transition:none!important;filter:none!important}';
    document.head.append(st);
  }

  const log: Entry[] = [];
  const jumps: Entry[] = [];
  const t0 = performance.now();
  const now = () => Math.round(performance.now() - t0);
  const add = (kind: string, more: Record<string, unknown> = {}) => {
    log.push({ t: now(), kind, y: Math.round(scrollY), ...more });
    if (log.length > 400) log.shift();
  };
  const caller = () => (new Error().stack ?? '').split('\n').slice(2, 8).map((s) => s.trim()).join(' < ');

  // Every way a script can move the page, wrapped to say who asked.
  const wrap = <T extends object>(obj: T, name: keyof T, label: string) => {
    const orig = obj[name] as unknown as (...a: unknown[]) => unknown;
    (obj as Record<keyof T, unknown>)[name] = function (this: unknown, ...a: unknown[]) {
      const opts = a[0] as { preventScroll?: boolean } | undefined;
      if (!(label === 'focus' && opts?.preventScroll)) add(label, { args: JSON.stringify(a).slice(0, 80), from: caller() });
      return orig.apply(this, a);
    };
  };
  wrap(window, 'scrollTo', 'scrollTo');
  wrap(window, 'scroll', 'scroll()');
  wrap(window, 'scrollBy', 'scrollBy');
  wrap(Element.prototype, 'scrollIntoView', 'scrollIntoView');
  wrap(HTMLElement.prototype, 'focus', 'focus');
  const top = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
  Object.defineProperty(Element.prototype, 'scrollTop', {
    ...top,
    set(v: number) {
      if (this === root || this === document.body) add('scrollTop=', { v, from: caller() });
      top.set!.call(this, v);
    },
  });
  addEventListener('hashchange', () => add('hashchange', { hash: location.hash }));
  addEventListener('focusin', (e) => add('focusin', { el: describe(e.target) }));
  addEventListener('pageshow', (e) => add('pageshow', { persisted: e.persisted }));
  document.addEventListener('visibilitychange', () => add('visibility', { state: document.visibilityState }));

  let finger = false;
  addEventListener('touchstart', () => ((finger = true), add('finger down')), { passive: true });
  addEventListener('touchend', () => ((finger = false), add('finger up')), { passive: true });

  // Frame by frame: the scroll position, the window, the page's height.
  let y = scrollY, h = innerHeight, vv = visualViewport?.height ?? 0, page = root.scrollHeight;
  const recent: number[] = [];
  const frame = () => {
    const ny = scrollY, nh = innerHeight, nvv = visualViewport?.height ?? 0, np = root.scrollHeight;
    if (nh !== h || Math.abs(nvv - vv) > 1) add('resize', { innerHeight: `${h}->${nh}`, visual: `${Math.round(vv)}->${Math.round(nvv)}` });
    if (np !== page) add('page height', { from: page, to: np });
    const dy = ny - y;
    if (dy) {
      const dir = Math.sign(recent.reduce((a, b) => a + b, 0));
      const big = Math.abs(dy) > nh / 3;
      const back = dir !== 0 && Math.sign(dy) === -dir && Math.abs(dy) > 60;
      if (big || back) {
        add('JUMP', { from: Math.round(y), to: Math.round(ny), dy: Math.round(dy), finger, innerHeight: nh, page: np });
        jumps.push({ ...log[log.length - 1], before: log.slice(-12, -1) });
        show();
      }
      recent.push(dy);
      if (recent.length > 6) recent.shift();
    }
    y = ny; h = nh; vv = nvv; page = np;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // On screen: a small strip at the bottom left, fixed, so it can't move the page itself.
  const box = document.createElement('div');
  box.setAttribute('style', 'position:fixed;left:6px;bottom:6px;z-index:2147483647;max-width:min(92vw,360px);padding:6px 8px;font:11px/1.35 ui-monospace,monospace;background:rgba(0,0,0,.82);color:#9f9;border-radius:4px;white-space:pre-wrap');
  const text = document.createElement('div');
  const copy = document.createElement('button');
  copy.textContent = 'Copy log';
  copy.setAttribute('style', 'margin-top:4px;font:inherit;color:#000;background:#9f9;border:0;padding:4px 8px');
  copy.addEventListener('click', () => {
    const dump = JSON.stringify({ ua: navigator.userAgent, screen: [screen.width, screen.height], fxOff, jumps, log }, null, 1);
    navigator.clipboard?.writeText(dump).then(() => (copy.textContent = 'Copied'), () => fallback(dump));
    if (!navigator.clipboard) fallback(dump);
  });
  box.append(text, copy);
  document.body.append(box);
  const show = () => {
    const last = jumps[jumps.length - 1];
    const resizes = log.filter((e) => e.kind === 'resize').length;
    text.textContent =
      `scroll-log${fxOff ? ' (fx off)' : ''} · jumps ${jumps.length} · resizes ${resizes}\n` +
      (last ? `last: ${last.from} -> ${last.to} (${last.dy}px), finger ${last.finger ? 'down' : 'up'}` : 'no jump yet');
  };
  show();
  setInterval(show, 1000);
}

function describe(el: EventTarget | null) {
  if (!(el instanceof Element)) return String(el);
  return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList.length ? '.' + [...el.classList].join('.') : '');
}

// Where the clipboard is refused, the log goes in a box to select and copy by hand.
function fallback(dump: string) {
  const ta = document.createElement('textarea');
  ta.value = dump;
  ta.setAttribute('style', 'position:fixed;inset:10% 5%;z-index:2147483647;font:10px monospace');
  document.body.append(ta);
  ta.select();
}
