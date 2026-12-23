// The App Tarimas demo: the label follows drops on the selected pallet (#76), and boxes can be
// moved with the keyboard, with Spanish screen-reader text (#59).
// Reads public/demos/tarimas (or ROOT) in headless Chromium; CHROME=... picks another browser.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const root = process.env.ROOT ?? 'public';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let server, browser, url;

before(async () => {
  server = createServer(async (req, res) => {
    let path = normalize(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    try {
      const body = await readFile(join(root, path));
      res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}/demos/tarimas/`;
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium' });
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function open(t, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.locator('.inventory-item').first().waitFor();
  return page;
}
const box = (page, name) => page.locator('.inventory-grid [role=button]', { hasText: name });
const pallet = (page, name) => page.locator('.ant-card-small', { has: page.getByRole('heading', { name, exact: true }) });
// Each barcode prints its value as text: CEDIS, OC, (UPC, quantity)…, total, pallet number.
const label = (page) => page.locator('#printable-label svg text').allTextContents();
// dnd-kit measures the picked-up card a frame after announcing it; arrow keys need that.
const pickedUp = async (page) => {
  await page.locator('.inventory-item.dragging').waitFor();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))));
};
const tail = async (page) => (await label(page)).slice(2);

async function drag(page, name, target) {
  await box(page, name).hover();
  await page.mouse.down();
  const to = await pallet(page, target).boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await box(page, name).waitFor({ state: 'detached' });
}

const BLANCA = '02000001000014', AMARILLA = '02000001000021', AZUL = '02000001000045';

test('the label updates when boxes land on the selected pallet', async (t) => {
  const page = await open(t);
  assert.deepEqual(await tail(page), [BLANCA, '30', AZUL, '12', '42', '1']);
  await drag(page, 'Tortilla Amarilla', 'Tarima 1');
  assert.deepEqual(await tail(page), [BLANCA, '30', AZUL, '12', AMARILLA, '16', '58', '1']);
});

test('the label updates for a new pallet, and a drop elsewhere leaves it alone', async (t) => {
  const page = await open(t);
  await page.getByRole('button', { name: 'Agregar tarima' }).click();
  await pallet(page, 'Tarima 2').waitFor();
  assert.deepEqual(await tail(page), ['0', '2']);
  await drag(page, 'Tortilla Blanca', 'Tarima 2');
  assert.deepEqual(await tail(page), [BLANCA, '24', '24', '2']);
  await drag(page, 'Tortilla Amarilla', 'Tarima 1');
  assert.deepEqual(await tail(page), [BLANCA, '24', '24', '2']);
});

for (const [size, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone width', { width: 390, height: 844 }]]) {
  test(`the keyboard moves boxes between pallets, announced in Spanish (${size})`, async (t) => {
    const page = await open(t, viewport);
    const live = page.locator('[id^=DndLiveRegion]');
    const says = (text) => page.waitForFunction((x) => document.querySelector('[id^=DndLiveRegion]')?.textContent === x, text)
      .catch(async () => assert.equal(await live.textContent(), text));
    await page.getByRole('button', { name: 'Agregar tarima' }).click();
    const item = box(page, 'Tortilla Amarilla');
    assert.equal(await item.getAttribute('aria-roledescription'), 'arrastrable');
    const help = await page.locator(`[id="${await item.getAttribute('aria-describedby')}"]`).textContent();
    assert.match(help, /^Para mover un producto/);

    // Escape puts it back
    await item.focus();
    await page.keyboard.press('Enter');
    await says('Tortilla Amarilla: listo para mover.');
    await pickedUp(page);
    await page.keyboard.press('ArrowDown');
    await says('Tortilla Amarilla está sobre Tarima 1.');
    await page.keyboard.press('Escape');
    await says('Movimiento cancelado. Tortilla Amarilla regresó al inventario.');
    await page.waitForFunction(() => !document.querySelector('.inventory-item.dragging')); // it animates back
    assert.deepEqual(await tail(page), ['0', '2']);

    // Down, down, up, down: Tarima 2
    await item.focus();
    await page.keyboard.press('Space');
    await says('Tortilla Amarilla: listo para mover.');
    await pickedUp(page);
    for (const [key, name] of [['ArrowDown', 1], ['ArrowDown', 2], ['ArrowUp', 1], ['ArrowDown', 2]]) {
      await page.keyboard.press(key);
      await says(`Tortilla Amarilla está sobre Tarima ${name}.`);
    }
    await page.keyboard.press('Enter');
    await says('Tortilla Amarilla se agregó a Tarima 2.');
    await item.waitFor({ state: 'detached' });
    assert.deepEqual(await tail(page), [AMARILLA, '16', '16', '2']);
  });
}
