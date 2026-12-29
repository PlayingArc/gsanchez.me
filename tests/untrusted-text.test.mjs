// Text an AI agent reads but a person can't see is how instructions get smuggled into a repo or a
// page: Unicode tag characters, bidi overrides, zero-width runs. None belong in anything tracked here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
// Tags (U+E0000…), bidi controls and marks, zero-width characters, invisible operators, soft hyphen,
// blank Hangul fillers, and the variation selectors that can spell out bytes (one after an emoji is
// normal: only the supplementary ones, or two in a row, are flagged).
const HIDDEN = /[\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}\u202A-\u202E\u2060-\u2069\u200B-\u200F\u061C\u00AD\u115F\u1160\u3164\uFFA0\uFEFF]|[\uFE00-\uFE0F]{2}/u;
const BINARY = /\.(png|webp|jpg|ico|pdf|woff2|ttf)$/;
// Minified library code uses these characters in its own tables (line breaking, text measuring).
const BUNDLES = /^public\/(demos\/(tarimas|budget)\/assets|demos\/(powdr|budget-app)\/_expo|(en|es)\/demos\/money-on-rails\/_next)\//;

test('no tracked text hides characters from the reader', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' }).split('\0');
  const found = [];
  for (const f of files) {
    if (!f || BINARY.test(f) || BUNDLES.test(f) || !existsSync(resolve(root, f))) continue;
    readFileSync(resolve(root, f), 'utf8').split('\n').forEach((line, i) => {
      const m = line.match(HIDDEN);
      if (m) found.push(`${f}:${i + 1} U+${m[0].codePointAt(0).toString(16).toUpperCase()}`);
    });
  }
  assert.deepEqual(found, []);
});
