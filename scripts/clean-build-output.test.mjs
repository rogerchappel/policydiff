import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('clean removes compiler output but preserves unrelated dist content', () => {
  const root = mkdtempSync(join(tmpdir(), 'policydiff-clean-'));
  try {
    const dist = join(root, 'dist');
    mkdirSync(join(dist, 'src', 'nested'), { recursive: true });
    mkdirSync(join(dist, 'tests'), { recursive: true });
    mkdirSync(join(dist, 'user-data'), { recursive: true });
    writeFileSync(join(dist, 'src', 'nested', 'generated.js'), 'generated');
    writeFileSync(join(dist, 'tests', 'generated.js'), 'generated');
    writeFileSync(join(dist, 'user-data', 'keep.txt'), 'keep me');

    execFileSync(process.execPath, [fileURLToPath(new URL('./clean-build-output.mjs', import.meta.url))], { cwd: root });

    assert.equal(readFileSync(join(dist, 'user-data', 'keep.txt'), 'utf8'), 'keep me');
    assert.throws(() => readFileSync(join(dist, 'src', 'nested', 'generated.js')));
    assert.throws(() => readFileSync(join(dist, 'tests', 'generated.js')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
