import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

// Run the actual entry code with browser/WebGL boundaries replaced.
async function startApp({ fail = false } = {}) {
  const status = { textContent: '' };
  const loading = { removed: false, querySelector: () => status, remove() { this.removed = true; } };
  const messages = [];
  const viewer = {
    scene: { globe: {}, screenSpaceCameraController: {} },
    imageryLayers: { addImageryProvider() {} },
  };
  const source = (await readFile('src/main.js', 'utf8')).replace(/^import .*;\r?\n/gm, '');
  vm.runInNewContext(source, {
    document: { getElementById: () => loading, createElement: () => ({}), body: { appendChild() {} } },
    Cesium: {
      Viewer: function () { if (fail) throw new Error('WebGL unavailable'); return viewer; },
      UrlTemplateImageryProvider: function () {},
    },
    console: { log: (...args) => messages.push(args), error: (...args) => messages.push(args) },
  });
  return { status, loading, messages };
}

test('successful startup dismisses the opaque loading screen', async () => {
  const { loading } = await startApp();
  assert.equal(loading.removed, true, 'loading screen must not cover the working globe');
});

test('failed startup retains a visible error message', async () => {
  const { loading, status } = await startApp({ fail: true });
  assert.equal(loading.removed, false);
  assert.match(status.textContent, /Init failed/);
});
