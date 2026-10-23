// #35: the ?scroll-log recorder for the phone test (src/scripts/scroll-log.ts).
//   npm test                         # builds, then drives /usr/bin/chromium
//   DIST=/other/dist node --test tests/scroll-log.test.mjs
// It must catch a jump and name the script that caused it, cost visitors nothing without the
// flag, and never move the page itself.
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

async function open(query = '') {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const scripts = [];
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
  await page.goto(`${origin}/en/${query}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  return { page, scripts };
}
const strip = (page) => page.locator('text=/^scroll-log/').first();

test('with ?scroll-log, a script scrolling the page back is logged as a jump, with its caller', async () => {
  const { page } = await open('?scroll-log');
  await assert.doesNotReject(strip(page).waitFor({ timeout: 3000 }), 'no scroll-log strip on screen');
  await page.mouse.wheel(0, 0);
  await page.evaluate(async () => {
    const step = (y) => new Promise((r) => { scrollTo({ top: y, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(r)); });
    for (let y = 200; y <= 2400; y += 200) await step(y); // a reader going down
    await (function suspect() { return step(1200); })(); // and the page pulled back by a script
  });
  await page.waitForTimeout(1100);
  assert.match(await strip(page).innerText(), /jumps 1\b/);
  assert.match(await strip(page).innerText(), /2400 -> 1200 \(-1200px\)/);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy log' }).click();
  const dump = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  const cause = dump.jumps[0].before.findLast((e) => e.kind === 'scrollTo');
  assert.ok(cause, 'the scrollTo before the jump is not in the log');
  assert.match(cause.from, /suspect/, 'the log does not name the function that scrolled');
  await page.context().close();
});

test('without the flag nothing extra loads or shows', async () => {
  const { page, scripts } = await open();
  assert.equal(await page.locator('text=/^scroll-log/').count(), 0);
  const withFlag = await open('?scroll-log');
  const extra = withFlag.scripts.filter((s) => !scripts.includes(s));
  assert.equal(extra.length, 1, `expected one extra chunk with the flag, got ${extra.length}`);
  await page.context().close();
  await withFlag.page.context().close();
});

test('the recorder does not move or resize the page', async () => {
  const boxes = (page) =>
    page.evaluate(() => [document.documentElement.scrollHeight, ...['.hero', '#about', '#work', '.contact'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY))]);
  const plain = await open();
  const logged = await open('?scroll-log');
  assert.deepEqual(await boxes(logged.page), await boxes(plain.page));
  assert.equal(await logged.page.evaluate(() => scrollY), 0);
  await plain.page.context().close();
  await logged.page.context().close();
});

test('&fx=off stops the ASCII fields and animations without moving anything', async () => {
  const { page } = await open('?scroll-log&fx=off');
  await strip(page).waitFor({ timeout: 3000 });
  assert.match(await strip(page).innerText(), /fx off/);
  const state = await page.evaluate(() => ({
    canvases: [...document.querySelectorAll('canvas')].map((c) => getComputedStyle(c).display),
    animated: document.getAnimations().filter((a) => a.playState === 'running').length,
  }));
  assert.ok(state.canvases.length > 0 && state.canvases.every((d) => d === 'none'), JSON.stringify(state.canvases));
  assert.equal(state.animated, 0, 'animations still running');
  await page.context().close();
});
