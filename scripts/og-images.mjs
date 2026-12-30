// Screenshots the built site into the 1200×630 share pictures under public/og/ (Open Graph, Twitter).
// Serve a build first (`npm run build && npm run preview`), then:
//   [CHROME=/path/to/chrome] npm run og:images [-- http://localhost:4321 [name…]]
// Also the pictures that stand in for the live demos until they start: each channel's first screen under
// public/tv/ (Work.astro) and each screen of the phone apps' stories under public/apps/ (Apps.astro). Take
// those alone with `npm run og:images -- http://localhost:4321 stills`.
// Re-run it when the hero or a demo changes how it looks, so after every sync:*.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TOUR } from '../src/scripts/tour.ts';

const base = process.argv[2] ?? 'http://localhost:4321';
const executablePath = process.env.CHROME; // unset: Playwright's Chromium
const out = resolve('public/og');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ viewport: { width: 1200, height: 630 } });

const only = process.argv.slice(3); // names to take, or all of them

async function shoot(name, path, prepare = async () => {}) {
  if (only.length && !only.includes(name)) return;
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await prepare(page);
  await page.waitForTimeout(2500); // let the ASCII and chart intros settle
  await page.screenshot({ path: `${out}/${name}.png` });
  await page.close();
  console.log(`${name}.png ← ${path}`);
}

// The hero's live clock would freeze at whatever time the picture was taken.
const hideClock = (page) => page.addStyleTag({ content: '[data-clock] { visibility: hidden; }' });

// An order with two products on the first pallet, so the label shows real barcodes.
async function fillTarimas(page) {
  await page.getByPlaceholder('1001').fill('4500123456');
  await page.getByPlaceholder('1234').fill('7482');
  for (const [i, qty] of [[0, '12'], [1, '8'], [2, '20']]) {
    await page.locator('.ant-select').first().click();
    await page.locator('.ant-select-item-option').nth(i).click();
    await page.locator('.ant-input-number input').first().fill(qty);
    await page.getByRole('button', { name: /Agregar item/ }).click();
  }
  await page.getByRole('button', { name: /Agregar tarima/ }).click();
  await page.getByRole('button', { name: /Agregar tarima/ }).click();
  for (const product of ['Tortilla Blanca', 'Tortilla Amarilla']) {
    const from = await page.getByText(product, { exact: true }).last().boundingBox();
    const to = await page.getByText('Tarima 1').boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 + 10, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  }
  await page.getByText('Tarima 1').click();
}

for (const l of ['en', 'es']) {
  await shoot(`home-${l}`, `/${l}/`, hideClock);
  await shoot(`money-${l}`, `/${l}/demos/money-on-rails/overview`);
}
await shoot('powdr', '/demos/powdr/');
await shoot('budget', '/demos/budget/');
await shoot('budget-app', '/demos/budget-app/');
await shoot('tarimas', '/demos/tarimas/', fillTarimas);

// The stand-ins, laid out as the demos play here and without their note (see onSet in crt-set.ts).
// Chromium writes the WebP; Playwright only saves PNG and JPEG.
async function still(page, file) {
  await page.waitForTimeout(1500); // its charts draw themselves in
  const cdp = await page.context().newCDPSession(page);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 82 });
  writeFileSync(`public/${file}.webp`, Buffer.from(data, 'base64'));
  console.log(`${file}.webp`);
}
async function demo(viewport, deviceScaleFactor, path, css = '') {
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: `.dz-frame { display: none !important; } html { scrollbar-width: none; } ${css}` });
  return page;
}

if (!only.length || only.includes('stills')) {
  for (const [name, path] of [
    ['budget', '/demos/budget/'],
    ['money-en', '/en/demos/money-on-rails/overview'],
    ['money-es', '/es/demos/money-on-rails/overview'],
    ['tarimas', '/demos/tarimas/'],
  ]) {
    const page = await demo({ width: 1024, height: 755 }, 1.5, path); // the tube's shape, at LIVE_W
    await still(page, `tv/${name}`);
    await page.close();
  }
  // The first screen, then one for each feature: steps 2 to 4 of the story.
  const css = '.demo-note { display: none !important; } [role="tab"]:focus-visible { outline: 0 !important; box-shadow: none !important; }' +
    ' body > div[style*="safe-area-inset"] { padding-bottom: 26px !important; }';
  mkdirSync(resolve('public/apps'), { recursive: true });
  for (const [name, path] of [['powdr', '/demos/powdr/'], ['budget', '/demos/budget-app/']]) {
    const page = await demo({ width: 393, height: 798 }, 2, path, css);
    await still(page, `apps/${name}`);
    for (const step of [2, 3, 4]) {
      const sheet = page.locator('[aria-label="Close"]');
      if (await sheet.count()) await sheet.first().click();
      const to = TOUR[path][step];
      await page.getByTestId(to).or(page.getByRole('tab', { name: to, exact: true })).first().click();
      await page.mouse.move(0, 0);
      await still(page, `apps/${name}-${step}`);
    }
    await page.close();
  }
}

await browser.close();
