import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

interface PackageMetadata {
	packageManager?: string;
	trustedDependencies?: unknown;
	engines?: Record<string, string>;
	devDependencies?: Record<string, string>;
	scripts?: Record<string, string>;
}

const metadata = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as PackageMetadata;
const bunfig = readFileSync(new URL('../bunfig.toml', import.meta.url), 'utf8');

test('disables dependency lifecycle scripts explicitly', () => {
	assert.deepEqual(metadata.trustedDependencies, []);
	assert.match(bunfig, /^\[install\]\nignoreScripts = true$/m);
});

test('pins the Bun package manager version', () => {
	assert.equal(metadata.packageManager, 'bun@1.5.0');
});

test('declares Bun as the runtime', () => {
	assert.match(metadata.engines?.bun ?? '', /\d/);
	assert.equal(metadata.engines?.node, undefined);
});

test('runs scripts without Node.js or tsx', () => {
	assert.equal(metadata.devDependencies?.tsx, undefined);
	assert.doesNotMatch(JSON.stringify(metadata.scripts), /\bnode\b|tsx/);
});

test('uses the Bun formatter instead of Prettier', () => {
	assert.equal(metadata.devDependencies?.prettier, undefined);
	assert.match(metadata.scripts?.['lint:format'] ?? '', /^bun fmt --check\b/);
	assert.match(metadata.scripts?.format ?? '', /^bun fmt\b/);
});

test('uses bun check instead of tsc', () => {
	assert.equal(metadata.devDependencies?.typescript, undefined);
	assert.match(metadata.scripts?.['lint:types'] ?? '', /^bun check --no-script\b/);
});

test('runs the Bun built-in linter', () => {
	assert.match(metadata.scripts?.['lint:code'] ?? '', /^bun lint --no-script\b/);
	assert.match(metadata.scripts?.lint ?? '', /lint:code/);
});
