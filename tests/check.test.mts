// Spell-check fixtures intentionally contain misspelled words.
// cspell:disable
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { withFixtureDirectory } from './fixtures.mjs';

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(moduleRoot, 'src/cli.mts');

interface CommandResult {
	status: number | null;
	output: string;
}

function runPanini(rootDir: string, args: string[] = []): CommandResult {
	const result = spawnSync(process.execPath, [cliPath, 'check', '--root', rootDir, ...args], {
		cwd: moduleRoot,
		encoding: 'utf8',
	});
	return {
		status: result.status,
		output: `${result.stdout}${result.stderr}`,
	};
}

describe('Panini spelling checks', () => {
	test('accepts British English prose', async () => {
		await withFixtureDirectory('check/british', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('rejects American English spellings', async () => {
		await withFixtureDirectory('check/american', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /behavior|behaviour/);
			assert.match(result.output, /organization|organisation/);
		});
	});

	test('accepts shared geo-gaussian vocabulary without local configuration', async () => {
		await withFixtureDirectory('check/shared-vocabulary', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('applies shared exclusions, workflow overrides and ignores .panini data', async () => {
		await withFixtureDirectory('check/shared-exclusions', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('lets panini.yaml add words, ignore paths and ignore patterns', async () => {
		await withFixtureDirectory('check/panini-overrides', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
		await withFixtureDirectory('check/unknown', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /flurbword/);
		});
	});

	test('loads declared files and inline configuration from project.yaml', async () => {
		await withFixtureDirectory('check/project-declaration', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('loads inline project.yaml configuration without a configuration file', async () => {
		await withFixtureDirectory('check/project-inline', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('accepts a repository-specific dictionary under .panini', async () => {
		await withFixtureDirectory('check/panini-dictionary', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('keeps the shared baseline when merging project configuration', async () => {
		await withFixtureDirectory('check/baseline-merge', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /behavior|behaviour/);
		});
	});

	test('supports an explicit configuration path', async () => {
		await withFixtureDirectory('check/explicit-config', (rootDir) => {
			const result = runPanini(rootDir, ['--config', 'config/panini.yaml']);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('limits checks to positional patterns', async () => {
		await withFixtureDirectory('check/positional', (rootDir) => {
			const focused = runPanini(rootDir, ['README.md']);
			assert.equal(focused.status, 0, focused.output);
			const full = runPanini(rootDir);
			assert.equal(full.status, 1, full.output);
			assert.match(full.output, /mispeling/);
		});
	});

	test('honours inline suppressions in a file', async () => {
		await withFixtureDirectory('check/inline-suppression', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('fails on an unknown word', async () => {
		await withFixtureDirectory('check/unknown-word', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /mispeling/);
		});
	});

	test('rejects a missing explicit configuration file', async () => {
		await withFixtureDirectory('check/valid', (rootDir) => {
			const result = runPanini(rootDir, ['--config', 'missing.yaml']);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /Panini configuration file not found/);
		});
	});

	test('reports invalid configuration through the CLI', async () => {
		await withFixtureDirectory('check/invalid-config', (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /Unsupported Panini configuration key/);
		});
	});

	test('checks Panini itself with its local configuration', () => {
		const result = runPanini(moduleRoot);
		assert.equal(result.status, 0, result.output);
	});

	test('runs the installed executable from a separate fixture repository', async () => {
		await withFixtureDirectory('check/valid-british', (rootDir) => {
			const result = spawnSync(cliPath, ['check', '--root', rootDir], {
				cwd: rootDir,
				encoding: 'utf8',
				env: {
					...process.env,
					PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}`,
				},
			});
			assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
		});
	});
});
