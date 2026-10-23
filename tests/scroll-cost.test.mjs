// #35: what the page costs the phone's main thread while it scrolls. The ASCII fields
// (ascii-field.ts) were measured at about 80% of it on an emulated phone with 4x CPU
// throttling, redrawing at the display's full rate; on touch they draw at 30 fps.
//   npm test                         # builds, then drives /usr/bin/chromium
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium, devices } from 'playwright-core';

const dist = resolve(process.env.DIST ?? 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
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
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium' });
});

after(async () => {
  await browser?.close();
  server?.close();
});

// Redraws per second of the hero's field over two seconds, counted at clearRect (once a draw).
async function heroDrawRate(context, { scrolling }) {
  const ctx = await browser.newContext(context);
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__draws = 0;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...a) {
      if (this.canvas.dataset.ascii === 'hero') window.__draws++;
      return clear.apply(this, a);
    };
  });
  await page.goto(`${origin}/en/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const rate = await page.evaluate(async (scrolling) => {
    const frames = { n: 0 };
    let on = true;
    const tick = () => on && (frames.n++, requestAnimationFrame(tick));
    requestAnimationFrame(tick);
    const start = window.__draws;
    const t0 = performance.now();
    while (performance.now() - t0 < 2000) {
      // Up and down inside the hero, so it stays on screen.
      if (scrolling) scrollTo(0, (Math.sin((performance.now() - t0) / 150) + 1) * 120);
      await new Promise((r) => requestAnimationFrame(r));
    }
    on = false;
    const secs = (performance.now() - t0) / 1000;
    return { draws: (window.__draws - start) / secs, frames: frames.n / secs };
  }, scrolling);
  await ctx.close();
  return rate;
}

test('touch: the ASCII fields redraw at 30 fps, not at every frame, while scrolling', async () => {
  const { draws, frames } = await heroDrawRate(devices['iPhone 13'], { scrolling: true });
  assert.ok(frames > 50, `the test page itself only ran at ${frames.toFixed(0)} fps`);
  assert.ok(draws <= 33 && draws >= 24, `the hero field drew ${draws.toFixed(1)} times a second`);
});

test('touch: the ASCII fields keep moving at rest', async () => {
  const { draws } = await heroDrawRate(devices['iPhone 13'], { scrolling: false });
  assert.ok(draws >= 24, `the hero field drew ${draws.toFixed(1)} times a second at rest`);
});

test('desktop: the ASCII fields still draw every frame', async () => {
  const { draws, frames } = await heroDrawRate({ viewport: { width: 1280, height: 800 } }, { scrolling: false });
  assert.ok(draws > frames * 0.9, `the hero field drew ${draws.toFixed(1)} of ${frames.toFixed(1)} frames a second`);
});
