// Bakes the shading on the TV's tube into two small pictures: public/tv/tube-shade.webp (the vignette,
// which eases off on hover) and public/tv/tube-glass.webp (the convex glass, with the render's own
// reflections from scripts/tv/reflections.webp). As live CSS, their blurred inset shadows were drawn
// again on every frame the page moved. The scanlines stay in crt.css, as they follow the screen's pixels.
//   [CHROME=/path/to/chrome] node scripts/tv-glass.mjs
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

// Half the tube's size on the 1200×1282 render: plenty for something this blurred, and a third of the
// download. Its corners and its place on the render are CRT.screen in crt-set.ts.
const width = 455;
const height = 336;
const radius = '6% / 8%';
const tube = { left: 12.9, top: 5.9, width: 75.8, height: 52.3 };
const reflections = readFileSync(new URL('./tv/reflections.webp', import.meta.url), 'base64');

const looks = {
  'tube-shade': `
    background:
      radial-gradient(ellipse 70% 45% at 30% 16%, rgb(255 255 255 / 0.08), transparent 70%),
      radial-gradient(ellipse at center, transparent 55%, rgb(0 0 0 / 0.65) 100%);
    box-shadow: inset 0 0 6vw rgb(0 0 0 / 0.75);`,
  // Light falls off toward the rim in a pillow (the corners darkest), a sheen bows across the
  // top-left, and the bezel's lip shades the edge.
  'tube-glass': `
    background:
      url('data:image/webp;base64,${reflections}') ${(-tube.left / tube.width) * 100}vw ${(-tube.top / tube.height) * 100}vh / ${1e4 / tube.width}vw ${1e4 / tube.height}vh,
      radial-gradient(ellipse 95% 70% at 34% 14%, rgb(255 255 255 / 0.09), transparent 55%),
      radial-gradient(ellipse 60% 16% at 50% 104%, rgb(255 255 255 / 0.05), transparent 70%),
      radial-gradient(ellipse 120% 110% at 50% 50%, transparent 62%, rgb(0 0 0 / 0.22) 84%, rgb(0 0 0 / 0.5) 100%),
      radial-gradient(ellipse 150% 70% at 50% 50%, transparent 68%, rgb(0 0 0 / 0.18) 100%),
      radial-gradient(ellipse 70% 150% at 50% 50%, transparent 68%, rgb(0 0 0 / 0.18) 100%);
    box-shadow:
      inset 0 0 0 0.5px rgb(0 0 0 / 0.9),
      inset 0 0.5vw 1vw rgb(0 0 0 / 0.5),
      inset 0 -0.3vw 0.8vw rgb(0 0 0 / 0.35);`,
};

const browser = await chromium.launch({ executablePath: process.env.CHROME }); // unset: Playwright's Chromium
const page = await browser.newPage({ viewport: { width, height } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
for (const [name, css] of Object.entries(looks)) {
  await page.setContent(`<style>body { margin: 0; } div { height: 100vh; border-radius: ${radius}; ${css} }</style><div></div>`);
  await page.waitForTimeout(200);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 90 });
  writeFileSync(`public/tv/${name}.webp`, Buffer.from(data, 'base64'));
  console.log(`tv/${name}.webp`);
}
await browser.close();
