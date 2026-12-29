// Rebuilds the Money on Rails Budget demo and copies it to public/demos/budget/.
// Builds from a fresh clone of the repo's main branch, or of a local checkout set in BUDGET_DIR (what
// is committed there). The app needs a server and Postgres, so the demo swaps its API client for one
// that keeps an invented household in memory, and its router for one that works from static files
// (scripts/demos/budget/).
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkout, patch, run, shareTags } from './demos/demo-kit.mjs';

const overlay = resolve('scripts/demos/budget');
const target = resolve('public/demos/budget');
const { scratch, source } = checkout('budget', 'https://github.com/PlayingArc/moneyonrails-budget-app.git', 'main', process.env.BUDGET_DIR);

try {
  const web = join(source, 'apps/web');
  cpSync(join(overlay, 'demo-client.ts'), join(web, 'src/lib/demo-client.ts'));
  cpSync(join(overlay, 'router.tsx'), join(web, 'src/lib/router.tsx'));
  patch(join(web, 'src/lib/budget.tsx'), ['export const client = createClient("/api");', 'export { demoClient as client } from "./demo-client";\nimport { demoClient as client } from "./demo-client";'], [' createClient,', '']);
  // Zod tries `new Function` once, which the site's CSP refuses and reports. This has to load before any schema.
  writeFileSync(join(web, 'src/lib/no-eval.ts'), 'import { z } from "zod";\n\nz.config({ jitless: true });\n');
  patch(join(web, 'src/main.tsx'), ['import { StrictMode } from "react";', 'import "./lib/no-eval";\nimport { StrictMode } from "react";']);
  patch(join(web, 'src/app.tsx'), ['window.location.pathname.split("/")', 'address().split("/")'], ['import { navigate, useLocation }', 'import { address, navigate, useLocation }']);
  patch(join(web, 'src/shell.tsx'), ['https://dash.moneyonrails.app', '/en/demos/money-on-rails/overview'], [
    '      <div className="flex min-h-dvh">',
    `      <p className="border-b border-line bg-surface-2 px-4 py-2 text-xs text-ink-2 lg:px-[22px]"><b>Sample data:</b> an invented household. Change anything; a reload starts over. <a className="underline" href="/en/#work">← gsanchez.me</a></p>
      <div className="flex min-h-dvh">`,
  ]);
  // The theme script moves to a file, so the site's CSP needs no hash for it.
  const index = join(web, 'index.html');
  const html = readFileSync(index, 'utf8');
  const inline = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!inline) throw new Error('index.html no longer has its theme script');
  writeFileSync(join(web, 'public/theme.js'), inline[1]);
  writeFileSync(index, html.replace(inline[0], '<script src="/theme.js"></script>').replace(/\s*<link rel="manifest"[^>]*>/, ''));
  rmSync(join(web, 'public/manifest.webmanifest'), { force: true });

  // This repo's .npmrc doesn't reach the clone, so its install scripts are turned off here.
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], source);
  run("npm", ["run", "typecheck", "-w", "@mor/web"], source);
  run('npm', ['run', 'build', '-w', '@mor/web', '--', '--base', '/demos/budget/'], source);
  shareTags(join(web, 'dist/index.html'), {
    path: '/demos/budget/',
    title: 'Money on Rails Budget: demo',
    description: 'Demo of Money on Rails Budget, a self-hosted envelope budgeting app for web and iOS. On an invented household, no sign-in. Built by Gerardo Sanchez.',
    image: 'budget',
  });
  rmSync(target, { recursive: true, force: true });
  cpSync(join(web, 'dist'), target, { recursive: true });
  console.log(`Budget demo copied to ${target}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
