// Fonts are self-hosted (#59): no page asks Google for anything, every family still loads, the
// text really renders in it, and the font preloads are the files the page then uses.
// Runs against dist/ (npm test builds first) in /usr/bin/chromium, or CHROME=/path/to/chrome.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const DIST = resolve(process.env.DIST ?? 'dist');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };

let server, browser, origin;
before(async () => {
  server = createServer(async (req, res) => {
    let file = join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      if (!file.startsWith(DIST)) throw new Error('outside dist');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium' });
});
after(async () => {
  await browser?.close();
  server?.close();
});

const GOOGLE = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
// Each family at the weights the site uses, with English and Spanish text.
const FACES = ['400 16px Archivo', '800 16px Archivo', '400 16px "JetBrains Mono"', '500 16px "JetBrains Mono"', '400 16px "Xanh Mono"'];
const TEXT = ['Hello world', 'ñáé¿ Diseño'];

async function open(path) {
  const page = await browser.newPage();
  const requests = [];
  const warnings = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  // Nothing leaves the machine; Google requests are still recorded above, then refused.
  await page.route((url) => url.origin !== origin, (route) => route.abort());
  const res = await page.goto(origin + path, { waitUntil: 'load' });
  assert.equal(res.status(), 200, path);
  return { page, requests, warnings };
}

// The fonts Chrome actually drew a node's text with (not just what CSS asked for).
async function platformFonts(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  assert.ok(nodeId, `${selector} not found`);
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  return fonts;
}

const pages = [
  ['/en/', '.hero__pitch'],
  ['/es/', '.hero__pitch'],
  ['/en/demos/retail/', 'h1'],
  ['/en/twin/', '.pitch'],
];

for (const [path, selector] of pages) {
  test(`${path}: fonts are self-hosted, load, and render`, async () => {
    const { page, requests } = await open(path);
    try {
      const loaded = await page.evaluate(
        async ({ faces, text }) => {
          await document.fonts.ready;
          const out = {};
          for (const face of faces) {
            for (const t of text) {
              const got = await document.fonts.load(face, t).catch((e) => e.name);
              // check() is also true for a family with no @font-face at all, so count the faces too.
              out[`${face} / ${t}`] = Array.isArray(got) && got.length > 0 && got.every((f) => f.status === 'loaded') && document.fonts.check(face, t);
            }
          }
          return out;
        },
        { faces: FACES, text: TEXT },
      );
      for (const [k, ok] of Object.entries(loaded)) assert.ok(ok, `${path}: ${k} not loaded`);

      const fonts = await platformFonts(page, selector);
      // A variable font reports its named instance, e.g. "Archivo SemiBold".
      const archivo = fonts.find((f) => /^Archivo\b/.test(f.familyName) && f.isCustomFont);
      assert.ok(archivo, `${path} ${selector} drawn in ${JSON.stringify(fonts)}`);

      assert.deepEqual(requests.filter((u) => GOOGLE.test(u)), [], `${path} asked Google`);
    } finally {
      await page.close();
    }
  });
}

for (const path of ['/en/', '/es/']) {
  test(`${path}: font preloads are used, once`, async () => {
    const { page, requests, warnings } = await open(path);
    try {
      const preloads = await page.$$eval('link[rel=preload][as=font]', (ls) => ls.map((l) => l.href));
      assert.ok(preloads.length > 0, 'no font preloads');
      // Chrome warns about a preload unused 3 s after load; a crossorigin mismatch also fetches twice.
      await page.waitForTimeout(4000);
      for (const url of preloads) {
        assert.equal(requests.filter((u) => u === url).length, 1, `${url} requested more than once`);
      }
      assert.deepEqual(warnings.filter((w) => /preload/i.test(w)), [], 'preload warnings');
    } finally {
      await page.close();
    }
  });
}

test('the CSP no longer allows Google Fonts', async () => {
  const headers = await readFile('public/_headers', 'utf8');
  const csp = headers.split('\n').filter((l) => /Content-Security-Policy/.test(l) && l.includes(':'));
  assert.ok(csp.length > 0, 'no CSP in _headers');
  for (const line of csp) assert.doesNotMatch(line, /fonts\.(googleapis|gstatic)\.com/);
});
