// The Powdr and Budget demos run with no server behind them: Powdr plans and starts a workout for its
// invented athlete, Budget's phone app records a purchase, its web app takes an edit and keeps its place on reload, and neither calls out.
// Reads public/ (or ROOT) in headless Chromium; CHROME=... picks another browser.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const root = process.env.ROOT ?? 'public';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
let server, browser, base;

before(async () => {
  server = createServer((req, res) => {
    let p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    else if (!existsSync(p) && existsSync(`${p}.html`)) p += '.html'; // as Cloudflare does
    if (!existsSync(p)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME });
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, path) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 760 } });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(`${base}/demos/`) && problems.push(r.url()));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  await page.goto(base + path);
  return { page, problems };
}

test('Powdr opens on a planned week and starts a workout', async (t) => {
  const { page, problems } = await open(t, '/demos/powdr/');
  // Whatever weekday it is, the next session has a way in.
  await page.getByRole('button', { name: /^(start|do it today)/i }).first().click();
  await page.waitForURL(/\/demos\/powdr\/workout$/);
  await page.getByText('Warm up', { exact: true }).last().waitFor();
  assert.deepEqual(problems, []);
});

test('each Powdr tab survives a reload', async (t) => {
  for (const [tab, words] of [['goal', 'One-arm push-up'], ['plans', 'Your plan'], ['progress', 'Barbell back squat']]) {
    const { page, problems } = await open(t, `/demos/powdr/${tab}`);
    await page.getByText(words).filter({ visible: true }).first().waitFor();
    assert.deepEqual(problems, [], tab);
  }
});

test('Budget undoes an edit, and a reload keeps the page you were on', async (t) => {
  const { page, problems } = await open(t, '/demos/budget/');
  await page.getByRole('button', { name: /Fill what's short/ }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  await page.getByRole('button', { name: /Fill what's short/ }).waitFor();
  await page.getByRole('link', { name: 'Reports' }).first().click();
  await page.waitForURL(/#\/reports$/);
  await page.reload();
  await page.getByRole('heading', { name: 'Reports' }).waitFor();
  assert.deepEqual(problems, []);
});

test("Budget's phone app records a purchase", async (t) => {
  const { page, problems } = await open(t, '/demos/budget-app/');
  await page.getByTestId('add-transaction').click();
  for (const key of ['7', '7']) await page.getByRole('button', { name: key, exact: true }).click();
  await page.getByText('Blue Door Cafe').last().click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByTestId('tab-transactions').click();
  await page.getByText('−$77.00').filter({ visible: true }).first().waitFor();
  assert.deepEqual(problems, []);
});

test("each tab of Budget's phone app survives a reload", async (t) => {
  for (const [tab, words] of [['accounts', 'Retirement fund'], ['transactions', 'Corner Market'], ['settings', 'Appearance']]) {
    const { page, problems } = await open(t, `/demos/budget-app/${tab}`);
    await page.getByText(words).filter({ visible: true }).first().waitFor();
    assert.deepEqual(problems, [], tab);
  }
});
