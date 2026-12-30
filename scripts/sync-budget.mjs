// Rebuilds the two Money on Rails Budget demos: the phone app in public/demos/budget-app/ and the web app
// in public/demos/budget/.
// Builds from a fresh clone of the repo's main branch, or of a local checkout set in BUDGET_DIR (what
// is committed there). The app needs a server and Postgres, so the demo swaps its API client for one
// that keeps an invented household in memory, and its router for one that works from static files
// (scripts/demos/budget/). The phone app is built with its web renderer and gets the same client, plus
// in-memory storage and the browser's own dialogs (scripts/demos/budget-app/).
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkout, patch, phoneColumn, run, shareTags } from './demos/demo-kit.mjs';

const overlay = resolve('scripts/demos/budget');
const target = resolve('public/demos/budget');
const appOverlay = resolve('scripts/demos/budget-app');
const appTarget = resolve('public/demos/budget-app');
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

  // The phone app.
  const app = join(source, 'apps/mobile');
  const src = (f) => join(app, 'src', f);
  for (const f of ['kv.ts', 'alert.ts']) cpSync(join(appOverlay, f), src(`data/${f}`));
  cpSync(join(overlay, 'demo-client.ts'), src('data/demo-client.ts'));
  for (const f of readdirSync(src(''), { recursive: true }).filter((f) => /\.tsx?$/.test(f) && f !== 'data/alert.ts')) {
    const text = readFileSync(src(f), 'utf8');
    let next = text.replaceAll('"expo-sqlite/kv-store"', '"@/data/kv"');
    if (/import \{[^}]*\bAlert, [^}]*\} from "react-native"/.test(next)) next = `import { Alert } from "@/data/alert";\n${next.replace(/\bAlert, /, '')}`;
    if (next !== text) writeFileSync(src(f), next);
  }
  patch(src('data/session.tsx'), ['const client = createClient(API_URL);', 'import { demoClient as client } from "@/data/demo-client";'], [' createClient,', '']);
  // A browser can't be told to go dark, so the app's own choice decides.
  patch(src('ui/theme.tsx'), ['Appearance.setColorScheme(', 'Appearance.setColorScheme?.('], ['theme: scheme === "dark"', 'theme: (appearance === "system" ? scheme : appearance) === "dark"']);
  writeFileSync(join(app, 'no-eval.js'), 'import { z } from "zod";\n\nz.config({ jitless: true });\n'); // as above
  writeFileSync(join(app, 'index.js'), 'import "./no-eval";\nimport "expo-router/entry";\n');
  patch(join(app, 'package.json'), ['"main": "expo-router/entry"', '"main": "index.js"']);
  // Only what the web build needs: the page carries this file, and app ids have no place there.
  const { expo } = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8'));
  const { name, slug, version, userInterfaceStyle } = expo;
  writeFileSync(join(app, 'app.json'), JSON.stringify({
    expo: { name, slug, version, userInterfaceStyle, scheme: 'morbudget', web: { output: 'single', bundler: 'metro' }, plugins: ['expo-router'], experiments: { baseUrl: '/demos/budget-app' } },
  }));
  // The app only ships to phones, so its web renderer is added here, at the versions Powdr uses.
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', 'react-dom@19.3.0', 'react-native-web@0.21.4'], app);
  run('npm', ['run', 'typecheck', '-w', '@mor/mobile'], source);
  run('npx', ['--no-install', 'expo', 'export', '--platform', 'web'], app, { CI: '1', EXPO_NO_TELEMETRY: '1' });
  const dist = join(app, 'dist');
  rmSync(join(dist, 'metadata.json'), { force: true });
  const page = join(dist, 'index.html');
  phoneColumn(page, { backdrop: '#dcd6f7', paper: '#1a1714', ink: '#b0a7f5' });
  shareTags(page, {
    path: '/demos/budget-app/',
    title: 'Money on Rails Budget: phone app demo',
    description: 'Demo of the Money on Rails Budget phone app, self-hosted envelope budgeting for iOS and Android. On an invented household, no sign-in. Built by Gerardo Sanchez.',
    image: 'budget-app',
  });
  // Each tab gets its own copy of the page, so a reload there works from static files.
  for (const s of ['accounts', 'transactions', 'settings']) cpSync(page, join(dist, `${s}.html`));
  rmSync(appTarget, { recursive: true, force: true });
  cpSync(dist, appTarget, { recursive: true });
  console.log(`Budget phone app demo copied to ${appTarget}`);
  console.log('Now retake its pictures: npm run og:images -- http://localhost:4321 stills (see README)');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
