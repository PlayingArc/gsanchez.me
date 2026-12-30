// Rebuilds the Powdr demo and copies it to public/demos/powdr/.
// Builds the phone app's web version from a fresh clone of the repo, or of a local checkout set in
// POWDR_DIR (what is committed there). POWDR_REF picks the branch. The demo swaps the phone's database
// for one in memory that starts from an invented athlete, and has no sync server (scripts/demos/powdr/).
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkout, patch, phoneColumn, run, shareTags } from './demos/demo-kit.mjs';

const overlay = resolve('scripts/demos/powdr');
const target = resolve('public/demos/powdr');
const base = '/demos/powdr';
// Version 1 isn't merged to main yet; change this once it is.
const ref = process.env.POWDR_REF ?? 'version-1';
// Each gets its own copy of the page, so a reload there works from static files.
const screens = ['today', 'goal', 'plans', 'progress', 'library', 'settings'];

const { scratch, source } = checkout('powdr', 'https://github.com/PlayingArc/powdr.git', ref, process.env.POWDR_DIR);

try {
  const app = join(source, 'apps/mobile');
  for (const f of ['db.ts', 'sync.ts', 'demo-seed.ts']) cpSync(join(overlay, f), join(app, 'src/lib', f));
  patch(join(app, 'src/lib/rest.ts'), [
    'const { granted } = await Notifications.requestPermissionsAsync();',
    'const granted = false as boolean; // The demo never asks a visitor for notifications.',
  ]);
  // The browser's tab bar floats at the top, over the note; here it sits at the bottom, as on a phone.
  patch(join(app, 'src/ui/kit.tsx'), ["Platform.OS === 'web' ? 24 : 72", '72']);
  // A row of tabs that a browser would squash to half its height.
  patch(join(app, 'src/app/(tabs)/progress.tsx'), ['style={{ flexGrow: 0 }}', 'style={{ flexGrow: 0, flexShrink: 0 }}']);
  // Only what the web build needs: the page carries this file, and signing details have no place there.
  const config = join(app, 'app.json');
  const { expo } = JSON.parse(readFileSync(config, 'utf8'));
  const { name, slug, version, userInterfaceStyle, web, experiments } = expo;
  writeFileSync(config, JSON.stringify({
    expo: { name, slug, version, userInterfaceStyle, web, scheme: 'powdr', plugins: ['expo-router'], experiments: { ...experiments, baseUrl: base } },
  }));

  // This repo's .npmrc doesn't reach the clone, so its install scripts are turned off here.
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], source);
  run('npm', ['run', 'typecheck', '-w', '@powdr/mobile'], source);
  run('npx', ['--no-install', 'expo', 'export', '--platform', 'web'], app, { CI: '1', EXPO_NO_TELEMETRY: '1' });

  const dist = join(app, 'dist');
  rmSync(join(dist, 'metadata.json'), { force: true });

  const index = join(dist, 'index.html');
  phoneColumn(index, {
    backdrop: '#c9beff', paper: '#1c1836', ink: '#ffdb5c',
    css: "[class*='navigationMenuRoot'] { top: auto !important; bottom: 16px; box-shadow: 0 2px 14px rgb(28 24 54 / 0.18); }",
  });
  shareTags(index, {
    path: `${base}/`,
    title: 'Powdr: demo',
    description: 'Demo of Powdr, a goal-based workout app that treats calisthenics and weights the same and works out every set. On an invented athlete, no sign-in. Built by Gerardo Sanchez.',
    image: 'powdr',
  });
  for (const s of screens) cpSync(index, join(dist, `${s}.html`));

  rmSync(target, { recursive: true, force: true });
  cpSync(dist, target, { recursive: true });
  console.log(`Powdr demo copied to ${target}`);
  console.log('Now retake its pictures: npm run og:images -- http://localhost:4321 stills (see README)');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
