import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('package exports support ESM and explicitly reject CommonJS', async () => {
  const manifest = JSON.parse(await readFile(resolve('package.json'), 'utf8'));
  assert.equal(manifest.exports['.'].import, './dist/src/index.js');
  assert.equal(manifest.exports['.'].require, null);
  const entry = pathToFileURL(resolve(manifest.exports['.'].import));
  const esm = await import(entry.href);
  assert.equal(typeof esm.compareInputs, 'function');
  const require = createRequire(import.meta.url);
  assert.throws(() => require(manifest.name), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
});
