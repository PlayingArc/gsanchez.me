// Checks the built site (dist/) for the carry-over review findings in #59. Run `npm test`,
// which builds first. The browser checks use playwright-core with the system Chromium
// (CHROME=/path/to/chrome to override).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const dist = resolve(import.meta.dirname, '../dist');
const read = (p) => readFileSync(join(dist, p), 'utf8');
const pages = { en: read('en/index.html'), es: read('es/index.html') };

describe('page copy and metadata', () => {
  test('the title states the role', () => {
    for (const html of Object.values(pages)) {
      assert.match(html, /<title>Gerardo Sanchez · AI Engineer<\/title>/);
    }
  });

  test('the hero index and the Work header count the demos in the same words', () => {
    for (const [html, words] of [[pages.en, 'live demos'], [pages.es, 'demos en vivo']]) {
      const hero = html.match(new RegExp(`>(\\d+) ${words}<`));
      const work = html.match(new RegExp(`section__aside[^>]*>(\\d+) ${words}<`));
      assert.ok(hero && work, `both say "n ${words}"`);
      assert.equal(Number(hero[1]), Number(work[1]));
      assert.doesNotMatch(html, /live dashboard demos/);
    }
  });

  test('a JSON-LD Person describes Gerardo', () => {
    for (const html of Object.values(pages)) {
      const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
      assert.ok(json, 'has JSON-LD');
      const person = JSON.parse(json[1]);
      assert.equal(person['@type'], 'Person');
      assert.ok(person.name && person.jobTitle && person.sameAs.length);
    }
  });
});

// Names a browser's page translation would mangle ("Dinero sobre rieles", "Casa Sinsonte").
const names = ['Money on Rails', 'App Tarimas', 'Casa Zenzontle', 'Molara Dental'];
const named = {
  'en/index.html': ['Money on Rails', 'App Tarimas', 'Casa Zenzontle', 'Molara Dental'],
  'es/index.html': ['Money on Rails', 'App Tarimas', 'Casa Zenzontle', 'Molara Dental'],
  'en/twin/index.html': ['Money on Rails', 'App Tarimas'],
  'es/twin/index.html': ['Money on Rails', 'App Tarimas'],
  'en/demos/retail/index.html': ['Casa Zenzontle'],
  'es/demos/retail/index.html': ['Casa Zenzontle'],
  'en/demos/clinic/index.html': ['Molara Dental'],
  'es/demos/clinic/index.html': ['Molara Dental'],
};

describe('names are left untranslated', () => {
  for (const [file, expected] of Object.entries(named)) {
    test(`${file}: every element that is just a name has translate="no"`, () => {
      const html = read(file);
      const found = new Set();
      for (const name of names) {
        const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        for (const m of html.matchAll(new RegExp(`<([a-z][a-z0-9]*)\\b([^>]*)>\\s*${esc}\\s*</\\1>`, 'g'))) {
          if (m[1] === 'title') continue;
          found.add(name);
          assert.match(m[2], /\btranslate="no"/, `${m[0]} in ${file}`);
        }
      }
      assert.deepEqual([...found].sort(), [...expected].sort(), `names shown on ${file}`);
    });
  }
});

describe('security headers (_headers)', () => {
  const headers = read('_headers');
  const policy = headers.match(/^\/\*\n(?:  .*\n)*?  Content-Security-Policy: (.+)$/m)?.[1];

  test('nosniff and a referrer policy on every host, HSTS on production', () => {
    assert.match(headers, /^\/\*\n(?:  .*\n)*?  X-Content-Type-Options: nosniff$/m);
    assert.match(headers, /^\/\*\n(?:  .*\n)*?  Referrer-Policy: strict-origin-when-cross-origin$/m);
    assert.match(headers, /^https:\/\/gsanchez\.me\/\*\n  Strict-Transport-Security: max-age=\d+/m);
  });

  test('an enforced CSP for the whole site, with no inline scripts let through and one outside origin', () => {
    assert.ok(policy, 'Content-Security-Policy under /*');
    assert.doesNotMatch(headers, /Report-Only/);
    const sources = [...headers.matchAll(/script-src ([^;]+)/g)].map((m) => m[1].split(' '));
    assert.equal(sources.length, 3);
    // Cloudflare Web Analytics is the only one; everything else is ours or allowed by hash.
    for (const list of sources) assert.deepEqual(list.filter((s) => !s.startsWith("'sha256-")), ["'self'", 'https://static.cloudflareinsights.com']);
  });

  test("no line is over Cloudflare's 2,000 characters", () => {
    for (const line of headers.split('\n')) assert.ok(line.length <= 2000, `${line.length}: ${line.slice(0, 60)}`);
  });

  test('the Money on Rails CSP allows its inline scripts by hash', () => {
    for (const l of ['en', 'es']) {
      const csp = headers.match(new RegExp(`^/${l}/demos/money-on-rails/\\*\\n  ! Content-Security-Policy\\n  Content-Security-Policy: (.+)$`, 'm'))?.[1];
      assert.ok(csp, l);
      const dir = join(dist, l, 'demos/money-on-rails');
      for (const f of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html'))) {
        for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
          const hash = `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`;
          assert.ok(csp.includes(hash), `${l}/${f}: run \`node scripts/sync-money.mjs --meta-only\``);
        }
      }
    }
  });

  test("the CSP allows each of the site's own inline scripts by hash", () => {
    assert.ok(policy);
    const scriptSrc = policy.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src '));
    assert.ok(scriptSrc, 'script-src');
    assert.doesNotMatch(scriptSrc, /'unsafe-inline'/);
    // Every page Astro builds; the synced Money on Rails export gets its own policy.
    const html = (dir) =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) return p.includes('money-on-rails') || p.endsWith('tarimas') ? [] : html(p);
        return f.endsWith('.html') ? [p] : [];
      });
    for (const file of html(dist)) {
      for (const m of readFileSync(file, 'utf8').matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
        if (/type="application\/ld\+json"/.test(m[1])) continue; // data, never run
        const hash = `'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`;
        assert.ok(scriptSrc.includes(hash), `${file.slice(dist.length)}: inline script ${hash} not in script-src`);
      }
    }
  });
});

// ------------------------------------------------------------------ in the browser

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
let server, browser, base;

describe('in the browser', () => {
  before(async () => {
    server = createServer((req, res) => {
      let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
      else if (!existsSync(p) && existsSync(`${p}.html`)) p = `${p}.html`;
      if (!p.startsWith(dist) || !existsSync(p)) return res.writeHead(404).end();
      res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p));
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
    const { chromium } = await import('playwright-core');
    browser = await chromium.launch({ executablePath: process.env.CHROME });
  });
  after(async () => {
    await browser?.close();
    server?.close();
  });

  test('every line of the About slogan fits on one line', async () => {
    const page = await browser.newPage();
    for (const locale of ['en', 'es']) {
      await page.goto(`${base}/${locale}/`);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const broken = await page.$$eval('.statement__line', (lines) =>
          lines.filter((l) => l.offsetHeight > parseFloat(getComputedStyle(l).fontSize) * 1.5 || l.scrollWidth > l.clientWidth + 1).map((l) => l.textContent.trim()),
        );
        assert.deepEqual(broken, [], `/${locale}/ at ${width}px`);
      }
    }
    await page.close();
  });

  test('an experience link shows a focus ring from the keyboard', async () => {
    const page = await browser.newPage();
    // No job links today; give one a link the way Experience.astro renders job.href.
    await page.route(`${base}/en/`, async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace(/<h3 class="job__role"([^>]*)>([^<]*)/, '<h3 class="job__role"$1><a href="#x" id="job-link">$2</a>');
      await route.fulfill({ response: res, body });
    });
    await page.goto(`${base}/en/`);
    await page.keyboard.press('Tab');
    await page.focus('#job-link');
    const outline = await page.$eval('#job-link', (a) => [a.matches(':focus-visible'), getComputedStyle(a).outlineStyle]);
    await page.close();
    assert.deepEqual(outline, [true, 'dashed']);
  });

  for (const [demo, select] of [['retail', '#f-store'], ['clinic', '#f-clinic']]) {
    test(`the ${demo} demo keeps its filters in the URL`, async () => {
      const page = await browser.newPage();
      await page.goto(`${base}/en/demos/${demo}/`);
      const value = await page.$eval(select, (s) => [...s.options].map((o) => o.value).find(Boolean));
      await page.selectOption(select, value);
      const search = await page.evaluate(() => location.search);
      // Options read "region:mty"; the query string holds "region=mty".
      assert.equal(search, `?${value.replace(':', '=')}`);
      await page.reload();
      assert.equal(await page.$eval(select, (s) => s.value), value);
      await page.close();
    });
  }
});
