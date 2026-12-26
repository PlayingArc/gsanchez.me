// The security settings that are easy to loosen by accident: how dependencies install, what CI runs,
// and what the CSP forbids. No build or network needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

test("dependencies can't run install scripts, here or in the demo builds", () => {
  assert.match(read('.npmrc'), /^ignore-scripts=true$/m);
  for (const f of ['scripts/sync-money.mjs', 'scripts/sync-tarimas.mjs']) {
    assert.match(read(f), /\['ci', '--ignore-scripts'/, f);
  }
});

test('every locked package comes from the npm registry with an integrity hash', () => {
  for (const [path, p] of Object.entries(JSON.parse(read('package-lock.json')).packages)) {
    if (!path || p.inBundle) continue; // the project itself; packages inside another's tarball
    assert.match(p.resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, path);
    assert.match(p.integrity ?? '', /^sha512-/, path);
  }
});

test('workflows pin actions to a commit, stay read-only and never run fork code with secrets', () => {
  for (const f of readdirSync(resolve(root, '.github/workflows'))) {
    const yml = read(`.github/workflows/${f}`);
    for (const [, action] of yml.matchAll(/^\s*(?:- )?uses:\s*(\S+)/gm)) assert.match(action, /@[0-9a-f]{40}$/, `${f}: ${action}`);
    assert.match(yml, /^permissions:\n  contents: read$/m, f);
    assert.doesNotMatch(yml, /pull_request_target|workflow_run|:\s*write\b|write-all/, f);
  }
});

test('every CSP keeps its restrictions, the synced demo included', () => {
  const policies = [...read('public/_headers').matchAll(/^  Content-Security-Policy: (.+)$/gm)].map((m) => m[1].split(/;\s*/));
  assert.equal(policies.length, 3);
  for (const policy of policies) {
    for (const directive of [
      "default-src 'self'", "script-src-attr 'none'", "connect-src 'self'", "frame-src 'self'", "worker-src 'none'",
      "frame-ancestors 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
    ]) assert.ok(policy.includes(directive), directive);
  }
});
