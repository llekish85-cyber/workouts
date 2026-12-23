import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VERSION } from '../src/version.js';

const files = ['index.html', ...fs.readdirSync('src').map((f) => `src/${f}`)];

test('every local import carries the current version, so Telegram loads fresh files', () => {
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    const refs = [...s.matchAll(/(?:from |src=|href=)['"](\.?\.?\/?[\w/]+\.(?:js|css))(\?v=[^'"]*)?['"]/g)];
    for (const [, path, q] of refs) {
      assert.equal(q, `?v=${VERSION}`, `${f}: ${path} without ?v=${VERSION}`);
    }
  }
});
