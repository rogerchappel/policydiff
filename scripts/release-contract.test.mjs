import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8');
const preparer = readFileSync(new URL('./prepare-release-artifact.mjs', import.meta.url), 'utf8');

test('release workflow validates an artifact without creating a release', () => {
  assert.match(workflow, /node scripts\/prepare-release-artifact\.mjs/);
  assert.doesNotMatch(workflow, /gh release create/);
});

test('release requires one exact npm pack artifact', () => {
  assert.match(preparer, /\['pack', '--json'\]/);
  assert.match(preparer, /artifacts\.length !== 1/);
  assert.match(preparer, /filename !== expectedFilename/);
});

test('non-publishing release workflow does not upload artifacts', () => {
  assert.doesNotMatch(workflow, /steps\.package\.outputs\.artifact/);
});

test('release grants exactly the permissions required to publish a GitHub release', () => {
  const permissionsBlock = workflow.match(/^permissions:\r?\n((?:  [^\r\n]+\r?\n)+)/m);
  assert.ok(permissionsBlock, 'release workflow must declare top-level permissions');

  const permissions = Object.fromEntries(
    permissionsBlock[1]
      .trimEnd()
      .split('\n')
      .map((line) => {
        const entry = line.match(/^  ([a-z-]+): (read|write|none)$/);
        assert.ok(entry, `invalid permission declaration: ${line}`);
        return [entry[1], entry[2]];
      }),
  );

  assert.deepEqual(permissions, { contents: 'read' });
});

test('non-publishing release workflow does not install publishing credentials', () => {
  assert.doesNotMatch(workflow, /npm install --global npm@11\.5\.1/);
  assert.doesNotMatch(workflow, /registry-url:/);
});

import { readFileSync as readConfig } from 'node:fs';

const releaseConfig = JSON.parse(readConfig(new URL('../releasebox.config.json', import.meta.url), 'utf8'));

test('release policy opting out of publication disables the release workflow', () => {
  assert.equal(releaseConfig.release.publishNpm, false);
  assert.equal(releaseConfig.release.createGithubRelease, false);
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /tags:/);
  assert.doesNotMatch(workflow, /gh release create/);
  assert.doesNotMatch(workflow, /contents: write|id-token: write/);
});
