// What the Budget and Powdr syncs share: a throwaway checkout of the app, edits to it that fail loudly
// when the app has moved on, and the page's share tags.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildEnv } from '../build-env.mjs';

export const run = (cmd, args, cwd, env) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...buildEnv(), ...env } });

/** A fresh clone in a temp folder, of the repo or of what is committed in a local checkout. */
export function checkout(name, repo, ref, local) {
  const scratch = mkdtempSync(join(tmpdir(), `${name}-`));
  const source = join(scratch, 'app');
  const from = local ? `file://${resolve(local)}` : repo;
  run('git', ['clone', '--quiet', '--depth', '1', ...(ref ? ['--branch', ref] : []), from, source]);
  return { scratch, source };
}

/** Replaces text that must be there, so a demo never ships half patched. */
export function patch(file, ...pairs) {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file} no longer has: ${from}`);
    text = text.replaceAll(from, () => to);
  }
  writeFileSync(file, text);
}

/** The same head tags as the other demos: description, canonical, Open Graph and Twitter. */
export function shareTags(file, { path, title, description, image }) {
  const url = `https://gsanchez.me${path}`;
  const picture = `https://gsanchez.me/og/${image}.png`;
  const meta = [
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...Object.entries({
      type: 'website', site_name: 'gsanchez.me', locale: 'en_US', url, title, description,
      image: picture, 'image:width': 1200, 'image:height': 630, 'image:alt': title,
    }).map(([k, v]) => `<meta property="og:${k}" content="${v}" />`),
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...Object.entries({ title, description, image: picture, 'image:alt': title }).map(([k, v]) => `<meta name="twitter:${k}" content="${v}" />`),
  ].join('\n    ');
  const html = readFileSync(file, 'utf8');
  if (!/<title>[^<]*<\/title>/.test(html)) throw new Error(`${file} has no title`);
  writeFileSync(file, html.replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>\n    ${meta}`));
}

/** On a wide screen a phone app stays a phone: the body is its column, and holds the app's sheets too.
 *  The note on top is hidden where the app plays inside the page (onSet in crt-set.ts). */
export function phoneColumn(index, { backdrop, css = '', ink, paper }) {
  patch(index, ['</head>', `<style>
      html { background: ${backdrop}; }
      body { position: relative; display: flex; flex-direction: column; max-width: 440px; margin: 0 auto; transform: translateZ(0); }
      #root { min-height: 0; }${css && `\n      ${css}`}
      .demo-note { flex: none; margin: 0; padding: 8px 20px; background: ${paper}; color: #fff; font: 13px/1.4 system-ui, sans-serif; }
      .demo-note a { color: ${ink}; }
    </style></head>`], ['<div id="root"></div>', `<p class="demo-note"><b>Sample data</b>, reset on reload · <a href="/en/#apps">← gsanchez.me</a></p>
    <div id="root"></div>`]);
}
