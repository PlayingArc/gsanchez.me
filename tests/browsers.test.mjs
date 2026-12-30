// The page in all three engines, under the CSP it ships with. Needs Playwright's own browsers
// (`npx playwright-core install chromium firefox webkit`); an engine that isn't there is skipped.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import * as playwright from 'playwright-core';

const dist = resolve(import.meta.dirname, '../dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.txt': 'text/plain' };
const headers = readFileSync(join(dist, '_headers'), 'utf8');
const csp = (path) => headers.match(new RegExp(`^${path.replaceAll('*', '\\*')}\\n(?:  .*\\n)*?  Content-Security-Policy: (.+)$`, 'm'))[1];
const SITE = csp('/*');
const MONEY = csp('/en/demos/money-on-rails/*');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server, base;
before(async () => {
  server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    let p = join(dist, decodeURIComponent(pathname));
    if (existsSync(`${p}.html`)) p = `${p}.html`;
    else if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!p.startsWith(dist) || !existsSync(p)) return res.writeHead(404).end();
    if (pathname.startsWith('/demos/tarimas/')) await sleep(Number(req.headers['x-slow'] ?? 0)); // ms to hold App Tarimas back
    res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream', 'content-security-policy': pathname.includes('/money-on-rails/') ? MONEY : SITE });
    res.end(readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

// A few at a time: each page is heavy, and all of them at once time out on a busy machine.
describe('engines', { concurrency: 3 }, () => {
  for (const name of ['chromium', 'firefox', 'webkit']) {
    const installed = existsSync(playwright[name].executablePath());
    describe(name, { concurrency: 4, skip: !installed && 'not installed' }, () => {
      let browser;
      const problems = [];
      before(async () => { browser = await playwright[name].launch(); });
      after(() => browser?.close());

      const open = async (path, options = {}) => {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...options });
        page.setDefaultTimeout(15000);
        page.on('pageerror', (e) => problems.push(`${path}: ${e.message} ${e.stack ?? ''}`));
        page.on('console', (m) => /content.security.policy/i.test(m.text()) && problems.push(`${path}: ${m.text().slice(0, 300)}`));
        await page.goto(base + path);
        return page;
      };
      const toTv = async (page) => {
        await page.$eval('[data-crt]', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForSelector('.crt.has-signal');
      };

      test('every channel shows a picture on the TV, not a black screen', async () => {
        const page = await open('/en/');
        await toTv(page);
        const probe = await browser.newPage();
        for (let i = 0; i < (await page.$$('[data-crt-ch]')).length; i++) {
          await page.click(`.pager__tick[data-crt-go="${i}"]`);
          await page.waitForSelector(`[data-crt-ch="${i}"].is-live`);
          await page.waitForTimeout(1200); // the snow and the fade-in
          const box = await page.locator('.crt__screen').boundingBox();
          const clip = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.3, width: box.width * 0.4, height: box.height * 0.4 };
          const png = (await page.screenshot({ clip })).toString('base64');
          const light = await probe.evaluate(async (src) => {
            const img = new Image();
            img.src = src;
            await img.decode();
            const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
            c.drawImage(img, 0, 0);
            const { data } = c.getImageData(0, 0, img.width, img.height);
            let max = 0;
            for (let k = 0; k < data.length; k += 4) max = Math.max(max, data[k + 1]);
            return max;
          }, `data:image/png;base64,${png}`);
          assert.ok(light > 120, `channel ${i + 1}: brightest pixel is ${light}/255`);
        }
        await probe.close();
        await page.close();
      });

      // Each filter ran again on every frame its picture moved: 20 fps as the set came on, on a fast desktop.
      test('nothing on the TV is drawn through a filter, not even while it tunes', async () => {
        const page = await open('/en/');
        await page.evaluate(() => {
          window.filtered = new Set();
          const look = () => {
            for (const e of document.querySelectorAll('.crt__screen, .crt__ch, .crt__live, .crt__dash, .crt__bars, .crt__snow'))
              if (getComputedStyle(e).filter !== 'none') window.filtered.add(e.className);
            requestAnimationFrame(look);
          };
          look();
        });
        await toTv(page);
        await page.click('.pager__tick[data-crt-go="1"]');
        await page.waitForSelector('[data-crt-ch="1"].is-live');
        await page.waitForTimeout(500);
        assert.deepEqual(await page.evaluate(() => [...window.filtered]), []);
        await page.close();
      });

      test('a link to a section lands on its heading, just below the header', async () => {
        for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
          const page = await open('/en/', { viewport, reducedMotion: 'reduce' });
          for (const id of ['about', 'experience', 'work', 'apps']) {
            await page.locator(`.index a[href="#${id}"]`).evaluate((a) => a.click());
            await page.waitForTimeout(300);
            // The header changes with the next frame, which a busy machine can take longer over; the assert below reports a miss.
            await page.waitForFunction((id) => document.querySelector('[data-header]').dataset.on === document.getElementById(id).dataset.theme, id, { timeout: 5000 }).catch(() => {});
            const [gap, on, theme] = await page.evaluate((id) => {
              const header = document.querySelector('[data-header]');
              const section = document.getElementById(id);
              return [section.querySelector('.section__head').getBoundingClientRect().top - header.offsetHeight, header.dataset.on, section.dataset.theme];
            }, id);
            assert.ok(gap >= 0 && gap <= 40, `#${id} at ${viewport.width}px: heading ${gap}px below the header`);
            assert.equal(on, theme, `#${id} at ${viewport.width}px: the header wears its colours`);
          }
          await page.close();
        }
      });

      test('flipping channels keeps the page still, and one channel name shows at a time', async () => {
        const page = await open('/en/');
        await toTv(page);
        await page.$eval('.pager', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const y = await page.evaluate(() => scrollY);
        const places = () => page.$$eval('.crt, .pager', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.top, r.width]; }));
        const still = await places();
        for (const i of [2, 1, 3, 2]) {
          await page.click(`.pager__tick[data-crt-go="${i}"]`);
          await page.waitForSelector(`[data-panel="${i}"]:not([hidden])`);
          await page.waitForTimeout(100);
          assert.equal(await page.evaluate(() => scrollY), y, `channel ${i + 1}`);
          assert.deepEqual(await places(), still, `channel ${i + 1}: the TV and the pager stay put`);
        }
        await page.hover('.pager__tick[data-crt-go="1"]');
          const shown = await page.$$eval('.pager__tick small', (els) => els.flatMap((e, i) => (getComputedStyle(e).opacity === '0' ? [] : [i])));
        assert.deepEqual(shown, [1]);
        await page.close();
      });

      const phone = { viewport: { width: 390, height: 844 }, hasTouch: true };
      const toPosters = async (page) => {
        await page.$eval('.stage', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await inFront(page, 0);
      };
      const inFront = (page, i) =>
        page.waitForFunction((i) => {
          const on = [...document.querySelectorAll('[data-panel]:not([hidden])')];
          const tick = document.querySelector('.pager__tick[aria-pressed="true"]');
          return document.querySelector('.crt.has-signal') && on.length === 1 && on[0].dataset.panel === String(i) && tick?.dataset.crtGo === String(i);
        }, i);

      test('on a phone each channel is a poster: where the swipe rests goes live', async () => {
        for (const path of ['/en/', '/es/']) {
          const page = await open(path, phone);
          await toPosters(page);
          await page.waitForSelector('[data-screen="0"] .is-live');
          // One poster along. (WebKit only snaps after a finger's scroll, so a script has to go all the way.)
          await page.$eval('.stage', (e) => e.scrollBy({ left: e.querySelector('[data-panel="1"]').offsetLeft - e.querySelector('[data-panel="0"]').offsetLeft, behavior: 'smooth' }));
          await inFront(page, 1);
          await page.waitForSelector('[data-screen="1"] .is-live');
          await page.click('.pager__tick[data-crt-go="3"]'); // the last one can snap too
          await inFront(page, 3);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'the page itself does not scroll sideways');
          const cut = await page.$$eval('.panel__title', (els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
          assert.deepEqual(cut, [], 'every title fits its poster');
          await page.close();
        }
      });

      test('a tap brings a peeking poster to the front, and opens the one in front', async () => {
        const page = await open('/en/', phone);
        await toPosters(page);
        const peek = await page.locator('[data-panel="1"]').boundingBox();
        await page.touchscreen.tap(peek.x + 10, peek.y + 200);
        await inFront(page, 1);
        await page.waitForSelector('[data-screen="1"] .is-live');
        await page.waitForTimeout(400); // the snap settles
        const { x, y } = await page.locator('[data-screen="1"]').boundingBox();
        await page.touchscreen.tap(x + 40, y + 40);
        await page.waitForURL((u) => u.pathname === '/en/demos/money-on-rails/overview');
        await page.close();
      });

      // Scrolls to a step of a phone app's story: 0 its name, 1 the summary, 2 to 4 features, 5 the details.
      const toStep = (page, i, step) =>
        page.evaluate(([i, step]) => {
          const card = document.querySelectorAll('[data-app]')[i];
          const pin = card.querySelector('.app__pin');
          const track = card.offsetHeight - pin.offsetHeight;
          scrollTo({ top: scrollY + card.getBoundingClientRect().top - parseFloat(getComputedStyle(pin).top) + (track * step) / 5 - (step === 5 ? 80 : 0), behavior: 'instant' });
        }, [i, step]);

      // Once its story has got to a step (it follows the scroll a touch behind, longer on a busy machine), the
      // mouse over a phone, moving as a hand does: that's what starts its app.
      const point = async (page, href, step) => {
        await page.waitForFunction(([href, step]) => document.querySelectorAll(`[data-app="${href}"] .app__step`)[step - 1].classList.contains('is-on'), [href, step]);
        await page.waitForTimeout(500); // the phone settles
        const { x, y, width, height } = await page.locator(`[data-app="${href}"] .phone`).boundingBox();
        await page.mouse.move(x + width / 2, y + height * 0.4);
        await page.mouse.move(x + width / 2 + 12, y + height * 0.4 + 8, { steps: 3 });
        await page.locator(`[data-app="${href}"] .is-live`).waitFor();
      };

      test('scrolling tells each phone app\'s story in pictures, and pointing at the phone starts the app there', async () => {
        const page = await open('/en/');
        const powdr = page.locator('[data-app="/demos/powdr/"]');
        const budget = page.locator('[data-app="/demos/budget-app/"]');
        await toStep(page, 0, 1);
        await page.waitForFunction(() => document.querySelector('[data-app="/demos/powdr/"] .phone__shot.is-on').naturalWidth);
        for (const [i, step, src] of [[0, 1, 'powdr'], [0, 2, 'powdr-2'], [0, 3, 'powdr-3'], [0, 4, 'powdr-4'], [1, 1, 'budget'], [1, 2, 'budget-2'], [1, 3, 'budget-3'], [1, 4, 'budget-4']]) {
          await toStep(page, i, step);
          await [powdr, budget][i].locator(`.phone__shot.is-on[src="/apps/${src}.webp"]`).waitFor();
        }
        assert.equal(await page.locator('[data-app] iframe').count(), 0, 'nothing has started');
        await toStep(page, 0, 2);
        await powdr.locator('.app__step.is-on', { hasText: 'Pick a goal' }).waitFor();
        await point(page, '/demos/powdr/', 2);
        await powdr.frameLocator('iframe').getByText('Your goals').first().waitFor();
        // Scrolling on goes back to the pictures.
        await toStep(page, 1, 2);
        await powdr.locator('.crt__ch:not(.is-live)').waitFor({ state: 'attached' });
        await point(page, '/demos/budget-app/', 2);
        await budget.frameLocator('iframe').getByText('Add to Checking').waitFor();
        await toStep(page, 1, 3); // closes that sheet first
        await point(page, '/demos/budget-app/', 3);
        await budget.frameLocator('iframe').getByText('Retirement fund').waitFor();
        assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'the apps leave the focus alone');
        // The links are in the last step, and Tab still finds them.
        await budget.locator('.panel__links a').first().focus();
        await budget.locator('.app__step.is-on', { hasText: 'Open full size' }).waitFor();
        await page.close();
      });

      test('a wheel over the iPhone scrolls the page until the app is clicked', async () => {
        const page = await open('/en/');
        const budget = page.locator('[data-app="/demos/budget-app/"]');
        await toStep(page, 1, 5);
        await budget.locator('.app__step.is-on', { hasText: 'Open full size' }).waitFor();
        await page.waitForTimeout(800); // the phone settles
        const box = await budget.locator('.phone').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        const y = await page.evaluate(() => scrollY);
        await page.mouse.wheel(0, 30);
        await page.waitForFunction((y) => scrollY > y, y);
        await page.waitForTimeout(500);
        // The first click already counts in the app: here, on its Settings tab.
        const now = await budget.locator('.phone').boundingBox();
        await page.mouse.click(now.x + now.width * 0.88, now.y + now.height * 0.925);
        const app = budget.frameLocator('iframe');
        await app.getByText('Dark', { exact: true }).click();
        await budget.locator('.phone__glass.is-dark').waitFor(); // the status bar follows the app
        await page.close();
      });

      test('after someone has used an app, scrolling on picks its story up again', async () => {
        // What is really on show in the app, not just somewhere under it.
        const showing = (page, href, words) =>
          page.waitForFunction(([href, words]) => {
            const f = document.querySelector(`[data-app="${href}"] .is-live iframe`);
            const doc = f?.contentDocument;
            const el = doc && [...doc.querySelectorAll('h1, [role="heading"], div, span')].filter((e) => e.textContent.trim() === words && !e.children.length).find((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width);
            if (!el) return false;
            const was = f.inert;
            f.inert = false;
            void f.offsetWidth;
            const b = el.getBoundingClientRect();
            const hit = doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            f.inert = was;
            return !!hit && (el.contains(hit) || hit.contains(el));
          }, [href, words]);
        const page = await open('/en/');
        const use = async (href, step, target) => {
          const phone = page.locator(`[data-app="${href}"] .phone`);
          await point(page, href, step);
          await phone.click({ position: { x: 90, y: 6 } }); // thaws it, by its edge so nothing in the app is pressed
          await target(phone.frameLocator('iframe'));
        };
        // Left in the middle of a workout.
        await toStep(page, 0, 1);
        await use('/demos/powdr/', 1, async (app) => {
          await app.getByRole('button', { name: /^(start|do it today)/i }).first().click();
          await app.getByText('Warm up', { exact: true }).last().waitFor();
        });
        // On the way the phone never goes blank: the app or a picture of it is always drawn.
        await page.evaluate(() => {
          window.blank = 0;
          const chan = document.querySelector('[data-app="/demos/powdr/"] [data-app-screen]');
          const look = () => {
            const app = chan.classList.contains('is-live') && chan.querySelector('iframe')?.contentDocument?.querySelector('#root')?.innerText.length > 20;
            const shot = chan.querySelector('.phone__shot.is-on');
            if (!app && !(shot.naturalWidth && getComputedStyle(shot).visibility === 'visible')) window.blank++;
            requestAnimationFrame(look);
          };
          look();
        });
        await toStep(page, 0, 3);
        await point(page, '/demos/powdr/', 3);
        await showing(page, '/demos/powdr/', 'Your plan');
        assert.equal(await page.evaluate(() => window.blank), 0);
        // Left with a purchase half typed, which would ask before closing.
        await toStep(page, 1, 2);
        await use('/demos/budget-app/', 2, (app) => app.getByRole('button', { name: '7', exact: true }).click());
        await toStep(page, 1, 3);
        await point(page, '/demos/budget-app/', 3);
        await showing(page, '/demos/budget-app/', 'Retirement fund');
        // Left on another tab: no need to start over.
        await use('/demos/budget-app/', 3, (app) => app.getByTestId('tab-settings').click());
        await toStep(page, 1, 4);
        await point(page, '/demos/budget-app/', 4);
        await showing(page, '/demos/budget-app/', 'Transactions');
        await page.close();
      });

      test('a demo going back in its own history leaves the page where it is', async () => {
        const page = await open('/en/');
        // Come in by the menu, so the page has somewhere to go back to: its top.
        await page.locator('header a[href$="#apps"]').first().click();
        await page.waitForFunction(() => location.hash === '#apps' && scrollY > 1000);
        await page.waitForTimeout(1500);
        await page.evaluate(() => {
          window.moved = 0;
          addEventListener('popstate', () => window.moved++);
        });
        const app = page.locator('[data-app="/demos/budget-app/"]');
        const to = (step) =>
          app.evaluate((el, k) => scrollTo({ top: scrollY + el.getBoundingClientRect().top + innerHeight * 0.68 * k, behavior: 'instant' }), step);
        const frame = app.frameLocator('iframe');
        // Its story opens a form and closes it again, which is a step back in the app.
        for (let round = 0; round < 3; round++) {
          await to(2);
          await point(page, '/demos/budget-app/', 2);
          await frame.locator('[aria-label="Close"]').first().waitFor();
          await page.waitForTimeout(500);
          const y = await page.evaluate(() => scrollY);
          await to(3);
          await point(page, '/demos/budget-app/', 3);
          await frame.locator('[aria-label="Close"]').first().waitFor({ state: 'detached' });
          await page.waitForTimeout(500);
          assert.ok((await page.evaluate(() => scrollY)) > y, 'the page went back up');
        }
        assert.equal(await page.evaluate(() => window.moved), 0, 'the page itself went back');
        assert.ok(page.url().endsWith('#apps'), page.url());
        // Nor do the demos leave anything behind for the Back button to go through.
        await page.goBack();
        assert.ok(page.url().endsWith('/en/'), page.url());
        await page.close();
      });

      test('with reduced motion the phone apps stand side by side', async () => {
        const page = await open('/en/', { reducedMotion: 'reduce' });
        await page.$eval('#apps', (e) => e.scrollIntoView({ behavior: 'instant' }));
        const tops = await page.$$eval('.phone', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
        assert.equal(tops[0], tops[1]);
        await page.close();
      });

      test('on a phone the phone apps are posters, not an iPhone in a phone, and a tap opens one', async () => {
        const page = await open('/es/', phone);
        await page.$eval('[data-apps]', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const first = page.locator('[data-app]').first();
        await first.locator('.is-live').waitFor();
        assert.equal(await page.locator('.phone__island:visible, .phone__bar:visible').count(), 0);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'the page itself does not scroll sideways');
        const { x, y } = await first.locator('.phone').boundingBox();
        await page.touchscreen.tap(x + 40, y + 40);
        await page.waitForURL((u) => u.pathname === '/demos/powdr/');
        await page.close();
      });

      test('with a mouse, a demo starts once someone points at it, never on the way past', async () => {
        const page = await open('/en/');
        await page.evaluate(() => {
          window.moved = -Infinity;
          window.early = []; // how long the page had been still when each demo started
          addEventListener('scroll', () => (window.moved = performance.now()), true);
          new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => n.tagName === 'IFRAME' && window.early.push(performance.now() - window.moved)))).observe(document, { subtree: true, childList: true });
        });
        await page.waitForTimeout(2500);
        assert.equal(await page.locator('iframe').count(), 0, 'none before they are scrolled to');
        // Down to the TV and around it until it has tuned in and beyond, with the mouse moving over it and gone
        // again before the page comes to rest.
        await page.mouse.move(640, 400);
        const wander = () =>
          page.evaluate(async () => {
            const set = document.querySelector('[data-crt]');
            const y = scrollY + set.getBoundingClientRect().top - 100;
            const from = performance.now();
            window.rest = false;
            for (let i = 0; !window.rest && performance.now() - from < 60000; i++) {
              scrollTo({ top: Math.min(scrollY + 60, y + (i % 2) * 20), behavior: 'instant' });
              await new Promise((r) => setTimeout(r, 30));
            }
          });
        const hover = async () => {
          for (let i = 0, on = 0; on < 15; i++) {
            await page.mouse.move(640 + (i % 2) * 9, 400);
            await page.waitForTimeout(100);
            if (await page.$('.crt.has-signal')) on++;
          }
          await page.mouse.move(2, 2);
          await page.waitForTimeout(300);
          await page.evaluate(() => (window.rest = true));
        };
        await Promise.all([wander(), hover()]);
        const shot = await page.$eval('[data-crt-ch="0"] .crt__shot', (e) => [e.naturalWidth > 0, e.checkVisibility({ visibilityProperty: true })]);
        assert.deepEqual(shot, [true, true], 'its picture is on the TV');
        // Stopping there doesn't start it either, with the mouse somewhere else.
        await page.waitForTimeout(2500);
        assert.equal(await page.locator('iframe').count(), 0, 'none on the way past');
        assert.match(await page.textContent('[data-crt-tag]'), /Preview/);
        await page.locator('.crt__screen').hover({ position: { x: 100, y: 100 } });
        await page.mouse.move(640, 400, { steps: 4 });
        await page.waitForSelector('[data-crt-ch="0"].is-live');
        const early = await page.evaluate(() => window.early);
        assert.ok(early.length && early.every((ms) => ms >= 390), `started ${early} ms after the last scroll`);
        await page.close();
      });

      test('a scroll takes away a demo that is still loading, and it starts over after', async () => {
        const page = await open('/en/', { extraHTTPHeaders: { 'x-slow': '1500' } });
        await toTv(page);
        await page.click('.pager__tick[data-crt-go="2"]');
        await page.waitForSelector('[data-crt-ch="2"] iframe', { state: 'attached' });
        await page.evaluate(() => {
          window.first = document.querySelector('[data-crt-ch="2"] iframe');
          scrollBy({ top: 30, behavior: 'instant' });
        });
        await page.waitForFunction(() => !window.first.isConnected);
        await page.waitForSelector('[data-crt-ch="2"].is-live');
        await page.close();
      });

      test('on a phone a demo starts only once in front', async () => {
        const small = await open('/en/', phone);
        const apps = small.locator('[data-app]');
        await small.waitForTimeout(2500);
        assert.equal(await small.locator('iframe').count(), 0, 'a phone loads none it may not get to');
        await small.$eval('[data-apps]', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await apps.nth(0).locator('.is-live').waitFor();
        assert.equal(await apps.nth(1).locator('iframe').count(), 0, 'the one peeking in shows its picture');
        await small.$eval('[data-apps]', (e) => e.scrollBy({ left: e.scrollWidth, behavior: 'smooth' }));
        await apps.nth(1).locator('.is-live').waitFor();
        await small.close();
      });

      test('the channels move between the posters and the TV as the window crosses over', async () => {
        const page = await open('/en/', phone);
        await toPosters(page);
        await page.click('.pager__tick[data-crt-go="2"]');
        await inFront(page, 2);
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.waitForSelector('.crt__screen [data-crt-ch="2"].is-live:not([hidden])');
        assert.equal(await page.$$eval('.crt__screen .crt__ch', (els) => els.length), 4);
        await page.setViewportSize(phone.viewport);
        await page.waitForSelector('[data-screen="2"] .is-live');
        await inFront(page, 2);
        await page.close();
      });

      test('stepping inside a demo that is still loading goes to the demo', async () => {
        const page = await open('/en/', { extraHTTPHeaders: { 'x-slow': '6000' } }); // longer than the set waits for it
        await toTv(page);
        await page.click('.pager__tick[data-crt-go="2"]');
        await page.waitForSelector('[data-crt-ch="2"] iframe', { state: 'attached' });
        await page.$eval('[data-panel="2"] [data-launch]', (a) => a.click());
        await page.waitForURL((u) => u.pathname === '/demos/tarimas/' || u.protocol === 'about:', { timeout: 20000, waitUntil: 'commit' });
        assert.equal(new URL(page.url()).pathname, '/demos/tarimas/');
        await page.close();
      });

      test('the ASCII fields draw no text while they run, and stop once covered', async () => {
        const page = await open('/en/');
        await page.waitForTimeout(1200);
        const count = () =>
          page.evaluate(async () => {
            // Its cells are drawn by WebGL, or one by one where that isn't on a real graphics card.
            const n = { fillText: 0, drawImage: 0, drawArrays: 0 };
            const undo = [];
            for (const [proto, k] of [[CanvasRenderingContext2D.prototype, 'fillText'], [CanvasRenderingContext2D.prototype, 'drawImage'], [WebGLRenderingContext.prototype, 'drawArrays']]) {
              const own = proto[k];
              proto[k] = function (...a) { n[k]++; return own.apply(this, a); };
              undo.push(() => (proto[k] = own));
            }
            await new Promise((r) => setTimeout(r, 800));
            undo.forEach((f) => f());
            return { text: n.fillText, cells: n.drawImage + n.drawArrays };
          });
        // It starts once the graphics card is ready for it, which takes a busy machine a while.
        let running;
        for (let i = 0; i < 8 && !running?.cells; i++) running = await count();
        assert.ok(running.cells > 0, 'the hero field is moving');
        assert.equal(running.text, 0, 'text is set once, in the atlas');
        await page.$eval('#about', (e) => e.scrollIntoView({ behavior: 'instant' }));
        // The browser reports the field covered in its own time, longer on a busy machine: give it a few looks.
        let drawn;
        for (let i = 0; i < 5 && drawn !== 0; i++) drawn = (await count()).cells;
        assert.equal(drawn, 0, 'nothing drawn under the header');
        await page.close();
      });

      test('the ASCII fields start without their font, and take it when it lands', async () => {
        const page = await browser.newPage();
        let land;
        const held = new Promise((r) => (land = r));
        await page.route('**/*mono*.woff2', async (route) => {
          await held;
          await route.continue();
        });
        await page.addInitScript(() => {
          window.set = 0; // how many times glyphs have been set
          const { fillText } = CanvasRenderingContext2D.prototype;
          CanvasRenderingContext2D.prototype.fillText = function (...a) { window.set++; return fillText.apply(this, a); };
        });
        await page.goto(`${base}/en/`, { waitUntil: 'commit' });
        await page.waitForFunction(() => window.set > 0, null, { timeout: 15000 });
        const before = await page.evaluate(() => window.set);
        land();
        await page.waitForFunction((n) => window.set > n, before, { timeout: 15000 });
        await page.close();
      });

      test('every page runs under the CSP: no violations, no errors', async () => {
        await Promise.all(
          ['/', '/es/', '/en/twin/', '/demos/powdr/', '/demos/budget-app/', '/demos/budget/', '/demos/tarimas/', '/es/demos/money-on-rails/plan'].map(async (path) => {
            const page = await open(path);
            await page.waitForTimeout(800);
            await page.close();
          }),
        );
        // Through the demo's own tabs, as a visitor would.
        const page = await open('/en/demos/money-on-rails/overview');
        for (const tab of ['money-flow', 'plan', 'plan-quality']) {
          await page.locator(`a[href$="/money-on-rails/${tab}"]:visible`).first().click();
          await page.waitForFunction((t) => location.pathname.endsWith(`/${t}`), tab); // no load event: it's a pushState
        }
        await page.close();
        assert.deepEqual(problems, []);
      });
    });
  }
});
