import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

interface PackageMetadata {
  packageManager?: string;
  trustedDependencies?: unknown;
}

const metadata = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as PackageMetadata;

test('disables dependency lifecycle scripts explicitly', () => {
  assert.deepEqual(metadata.trustedDependencies, []);
});

test('pins the Bun package manager version', () => {
  assert.equal(metadata.packageManager, 'bun@1.5.0');
});
