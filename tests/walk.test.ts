import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rename, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pairInputs } from '../src/walk.js';

test('pairInputs rejects unsupported standalone files', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
  const before = join(directory, 'before.txt');
  const after = join(directory, 'after.txt');
  await Promise.all([writeFile(before, 'before\n'), writeFile(after, 'after\n')]);

  await assert.rejects(pairInputs(before, after), { message: `Unsupported policy file: ${before}; expected .json, .yaml, or .yml` });
});

for (const contents of ['unsupported', 'empty'] as const) {
  test(`pairInputs rejects ${contents}-only directories`, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
    const before = join(directory, 'before');
    const after = join(directory, 'after');
    await Promise.all([mkdir(before), mkdir(after)]);
    if (contents === 'unsupported') {
      await Promise.all([
        writeFile(join(before, 'readme.txt'), 'before\n'),
        writeFile(join(after, 'readme.txt'), 'after\n'),
      ]);
    }

    await assert.rejects(pairInputs(before, after), /No supported policy files found; expected JSON or YAML inputs/);
  });
}

test('pairInputs ignores symlinked files and directories without traversing outside the input root', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
  const before = join(directory, 'before');
  const after = join(directory, 'after');
  const external = join(directory, 'external');
  await Promise.all([mkdir(before), mkdir(after), mkdir(external)]);
  await writeFile(join(external, 'policy.json'), '{"external":true}\\n');
  await symlink(external, join(before, 'linked-directory'));
  await symlink(join(external, 'policy.json'), join(after, 'linked-file.json'));
  await Promise.all([
    writeFile(join(before, 'policy.json'), '{}\\n'),
    writeFile(join(after, 'policy.json'), '{}\\n'),
  ]);

  assert.deepEqual(await pairInputs(before, after), [{
    relativePath: 'policy.json',
    beforePath: join(before, 'policy.json'),
    afterPath: join(after, 'policy.json'),
  }]);
});

test('pairInputs discovers supported files below real nested directories while ignoring symlinked directories', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
  const before = join(directory, 'before');
  const after = join(directory, 'after');
  const external = join(directory, 'external');
  await Promise.all([mkdir(before), mkdir(after), mkdir(external)]);
  await Promise.all([
    mkdir(join(before, 'nested')),
    mkdir(join(after, 'nested')),
    writeFile(join(external, 'outside.json'), '{"outside":true}\\n'),
  ]);
  await Promise.all([
    writeFile(join(before, 'nested', 'policy.yaml'), 'permissions: {}\\n'),
    writeFile(join(after, 'nested', 'policy.yaml'), 'permissions: {}\\n'),
    symlink(external, join(before, 'nested', 'external-link')),
    symlink(external, join(after, 'nested', 'external-link')),
  ]);

  assert.deepEqual(await pairInputs(before, after), [{
    relativePath: join('nested', 'policy.yaml'),
    beforePath: join(before, 'nested', 'policy.yaml'),
    afterPath: join(after, 'nested', 'policy.yaml'),
  }]);
});

test('pairInputs rejects a symlinked directory input root', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
  const before = join(directory, 'before');
  const after = join(directory, 'after');
  const external = join(directory, 'external');
  const linkedRoot = join(directory, 'linked-root');
  await Promise.all([mkdir(before), mkdir(after), mkdir(external)]);
  await writeFile(join(before, 'policy.json'), '{}\n');
  await writeFile(join(external, 'policy.json'), '{"external":true}\n');
  await symlink(external, linkedRoot);

  await assert.rejects(pairInputs(before, linkedRoot), {
    message: `Input root must not be a symbolic link: ${linkedRoot}`,
  });
});

test('pairInputs retains supported files while ignoring adjacent unsupported files', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
  const before = join(directory, 'before');
  const after = join(directory, 'after');
  await Promise.all([mkdir(before), mkdir(after)]);
  await Promise.all([
    writeFile(join(before, 'policy.json'), '{}\n'),
    writeFile(join(after, 'policy.json'), '{}\n'),
    writeFile(join(before, 'readme.txt'), 'before\n'),
    writeFile(join(after, 'readme.txt'), 'after\n'),
  ]);

  assert.deepEqual(await pairInputs(before, after), [{
    relativePath: 'policy.json',
    beforePath: join(before, 'policy.json'),
    afterPath: join(after, 'policy.json'),
  }]);
});


test('pairInputs refuses a nested directory swapped for an external symlink before descent', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'policydiff-walk-'));
  const before = join(directory, 'before');
  const after = join(directory, 'after');
  const external = join(directory, 'external');
  await Promise.all([mkdir(before), mkdir(after), mkdir(external)]);
  await Promise.all([
    mkdir(join(before, 'nested')),
    mkdir(join(after, 'nested')),
    writeFile(join(external, 'outside.json'), '{"external":true}\n'),
    writeFile(join(after, 'nested', 'inside.json'), '{"inside":true}\n'),
  ]);
  await rename(join(before, 'nested'), join(before, 'original-nested'));
  await symlink(external, join(before, 'nested'));

  const result = await pairInputs(before, after);
  assert.deepEqual(result.map(({ relativePath }) => relativePath), ['nested/inside.json']);
  assert.ok(result.every(({ beforePath }) => !beforePath?.includes('outside.json')));
});
