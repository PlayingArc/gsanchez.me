// #35: on a phone the page must not move when the browser's toolbar shows or hides.
//   npm test                         # builds, then drives Playwright's Chromium
//   CHROME=/path/to/chrome npm test
// A folding toolbar changes the viewport's height and nothing else. Brave on iOS resized the
// page itself when it folded its bars (up to 1.95, and still on any iOS before 26; see
// brave/brave-browser#47891, fixed by brave-core#39169), so every viewport-height unit followed,
// svh too, and WebKit before Safari 27 has no scroll anchoring to hide the reflow. The test
// stands in for that: a touch-emulated page, resized in height only while scrolled, once with
// scroll anchoring off (WebKit) and once with it on (where it loses its place near the bottom).
// It proves that layout on touch doesn't depend on the viewport's height. It isn't a
// reproduction of the phone: it can't fail for any other cause of a jump there.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium, devices } from 'playwright-core';

const dist = resolve('dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
const W = 390;
const SHOWN = 664; // iPhone 13 with the toolbars showing
const HIDDEN = 750; // and folded away
const SPOTS = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]; // through every section, as a share of the scroll range

let server, origin, browser;

before(async () => {
  assert.ok(existsSync(join(dist, 'en/index.html')), 'dist/ is missing: run `npm run build` first');
  server = createServer((req, res) => {
    let file = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!file.startsWith(dist) || !existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  // Playwright switches the back-forward cache off; the restore test below needs it.
  // So does the headless shell it launches by default: 'chromium' is the full browser.
  browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.CHROME, ignoreDefaultArgs: ['--disable-back-forward-cache'] });
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function open(context, { anchoring = true, path = '/en/' } = {}) {
  const ctx = await browser.newContext(context);
  const page = await ctx.newPage();
  await page.goto(`${origin}${path}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  if (!anchoring) await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  await page.waitForTimeout(1200); // the reveals settle
  return page;
}

const phone = { ...devices['iPhone 13'], viewport: { width: W, height: SHOWN } };

// Scrolls to a share of the scroll range, then reports where the thing under the header sits.
const settle = (page, share) =>
  page.evaluate(async (share) => {
    const root = document.documentElement;
    root.style.scrollBehavior = 'auto';
    scrollTo(0, Math.round((root.scrollHeight - innerHeight) * share));
    root.style.scrollBehavior = '';
    await new Promise((r) => setTimeout(r, 1500)); // the reveals (0.9s) and scrambles finish
    // not a scramble's own spans: scramble.ts rewrites those whenever the effect runs
    window.__mark = document.elementsFromPoint(innerWidth / 2, 150).find((el) => !el.closest('.scr__fx, .scr__real'));
  }, share);

const read = (page) =>
  page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!window.__mark.isConnected) throw new Error('the marked element left the page');
    return {
      top: Math.round(window.__mark.getBoundingClientRect().top),
      scrollY: Math.round(scrollY),
      page: document.documentElement.scrollHeight,
    };
  });

async function fold(page, height) {
  await page.setViewportSize({ width: W, height });
  await page.waitForTimeout(400);
}

// Hides and shows the toolbar at each spot; a row per spot.
async function cycle(page) {
  const rows = [];
  for (const share of SPOTS) {
    await fold(page, SHOWN);
    await settle(page, share);
    const start = await read(page);
    await fold(page, HIDDEN);
    const hidden = await read(page);
    await fold(page, SHOWN);
    const shown = await read(page);
    rows.push({
      at: share,
      scrollY: `${start.scrollY} -> ${hidden.scrollY} -> ${shown.scrollY}`,
      'jump on hide (px)': hidden.top - start.top,
      'jump on show (px)': shown.top - hidden.top,
      'page height': `${start.page} -> ${hidden.page} -> ${shown.page}`,
    });
  }
  console.table(rows);
  return rows;
}
const same = (trail) => new Set(trail.split(' -> ')).size === 1;

test('touch, no scroll anchoring: the page keeps its place when the toolbar hides and shows', async () => {
  const page = await open(phone, { anchoring: false });
  assert.equal(await page.evaluate(() => matchMedia('(hover: none)').matches), true, 'the test page must count as touch');
  for (const m of await cycle(page)) {
    assert.ok(Math.abs(m['jump on hide (px)']) <= 1, `content jumped ${m['jump on hide (px)']}px at ${m.at} when the toolbar hid`);
    assert.ok(Math.abs(m['jump on show (px)']) <= 1, `content jumped ${m['jump on show (px)']}px at ${m.at} when the toolbar showed`);
    assert.ok(same(m['page height']), `the page changed height at ${m.at}: ${m['page height']}`);
  }
  await page.context().close();
});

test('touch, scroll anchoring: the scroll position is left alone through a hide and show', async () => {
  const page = await open({ ...phone, isMobile: false });
  for (const m of await cycle(page)) {
    assert.ok(same(m.scrollY), `the browser had to move the scroll position at ${m.at}: ${m.scrollY}`);
    assert.ok(Math.abs(m['jump on hide (px)']) <= 1 && Math.abs(m['jump on show (px)']) <= 1, `content jumped at ${m.at}`);
  }
  await page.context().close();
});

test('touch: no section sizes itself from the live viewport height', async () => {
  const sizes = (page) =>
    page.evaluate(() =>
      Object.fromEntries(['.hero', '.hero__name', '.panel', '.contact'].map((s) => [s, Math.round(document.querySelector(s).getBoundingClientRect().height)])),
    );
  for (const path of ['/en/', '/es/']) {
    const page = await open(phone, { path });
    const before = await sizes(page);
    await fold(page, HIDDEN);
    assert.deepEqual(await sizes(page), before, path);
    await page.context().close();
  }

  // A taller phone, where Contact's own floor binds too (its content is shorter than the screen).
  const tall = await open({ ...phone, viewport: { width: W, height: 844 } });
  const floors = await sizes(tall);
  assert.equal(floors['.contact'], 844, 'Contact was meant to be as tall as the screen here');
  await fold(tall, 844 + (HIDDEN - SHOWN));
  assert.deepEqual(await sizes(tall), floors);
  await tall.context().close();
});

test('touch: turning the phone still refits the hero to the screen', async () => {
  const page = await open(phone);
  assert.equal(await floor(page), SHOWN);
  await page.setViewportSize({ width: 750, height: 342 }); // landscape
  await page.waitForTimeout(400);
  assert.equal(await floor(page), 342, 'the hero kept its portrait height in landscape');
  await page.context().close();
});

const floor = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hero')).minHeight));

test('touch: the tallest toolbars, and a toolbar in landscape, still leave the height pinned', async () => {
  const page = await open(phone);
  await fold(page, SHOWN + 130); // a bar at each end plus the home indicator's strip
  assert.equal(await floor(page), SHOWN);
  await page.setViewportSize({ width: 750, height: 296 }); // landscape, bars showing
  await page.waitForTimeout(400);
  assert.equal(await floor(page), 296);
  await page.setViewportSize({ width: 750, height: 390 }); // and folded: a third taller, still a toolbar
  await page.waitForTimeout(400);
  assert.equal(await floor(page), 296);
  await page.context().close();
});

test('touch: a height change no toolbar could cause refits the hero (split screen)', async () => {
  const page = await open(phone);
  assert.equal(await floor(page), SHOWN);
  await fold(page, 320); // the window now shares the screen
  assert.equal(await floor(page), 320, 'the hero kept the full-screen height in half a screen');
  await fold(page, SHOWN);
  assert.equal(await floor(page), SHOWN, 'the hero kept the split-screen height on the full screen');
  await page.context().close();
});

test('touch: a resizable window made shorter keeps the TV inside it', async () => {
  const page = await open({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  assert.equal(await page.evaluate(() => matchMedia('(hover: none)').matches), true, 'the test page must count as touch');
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.waitForTimeout(400);
  const tv = await page.evaluate(() => document.querySelector('.crt').getBoundingClientRect().height);
  assert.ok(tv <= 600, `the TV is ${Math.round(tv)}px tall in a 600px window`);
  await page.context().close();
});

// A page kept in the back-forward cache is frozen: it hears nothing while the phone turns. Chromium
// sends it a resize as it comes back; this stands in for an engine that doesn't, so pageshow is
// all the page gets.
test('touch: restored from the back-forward cache after the phone turned, the hero fits the screen', async () => {
  const ctx = await browser.newContext(phone);
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    addEventListener('pageshow', (e) => (window.__restored = e.persisted));
    addEventListener('resize', (e) => e.stopImmediatePropagation()); // registered first, so the page's own never run
  });
  await page.goto(`${origin}/en/`, { waitUntil: 'load' });
  assert.equal(await floor(page), SHOWN);
  await page.goto(`${origin}/es/`, { waitUntil: 'load' });
  await page.setViewportSize({ width: 750, height: 342 });
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.__restored !== undefined);
  assert.equal(await page.evaluate(() => window.__restored), true, 'the page was loaded again, not restored: the test proves nothing');
  await page.waitForTimeout(400);
  assert.equal(await floor(page), 342, 'the restored page kept the portrait height in landscape');
  await ctx.close();
});

test('touch: a pinch zoom is not mistaken for a new screen', async () => {
  const page = await open(phone);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  assert.equal(await page.evaluate(() => visualViewport.scale), 2);
  // What iOS reports while zoomed in is the visible part of the page, half of each side here.
  await page.evaluate(() => {
    Object.defineProperty(window, 'innerWidth', { get: () => 195, configurable: true });
    Object.defineProperty(window, 'innerHeight', { get: () => 332, configurable: true });
    dispatchEvent(new Event('resize'));
  });
  assert.equal(await floor(page), SHOWN, 'the hero shrank to the zoomed-in part of the screen');
  await page.context().close();
});

test('desktop: the hero still follows the window height', async () => {
  const page = await open({ viewport: { width: 1280, height: 800 } });
  const hero = () => page.evaluate(() => document.querySelector('.hero').getBoundingClientRect().height);
  assert.equal(await hero(), 800);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(300);
  assert.equal(await hero(), 900);
  await page.context().close();
});
