import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'vite';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';

// Exercise the production entry graph, not just files imported by unit tests.
test('production build resolves entry imports and emits local browser assets', async () => {
  await build();
  const html = await readFile('dist/index.html', 'utf8');
  const localAssets = [...html.matchAll(/(?:src|href)="(\/[^\"]+)"/g)];
  assert.ok(localAssets.length > 0);
  for (const [, url] of localAssets) {
    await access(path.join('dist', url.replace(/^\//, '')));
  }
});
