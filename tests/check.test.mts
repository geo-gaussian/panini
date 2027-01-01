// Spell-check fixtures intentionally contain misspelled words.
// cspell:disable
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'bun:test';
import { fileURLToPath } from 'node:url';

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

async function withFixture(
	files: Record<string, string>,
	run: (rootDir: string) => Promise<void> | void,
): Promise<void> {
	const rootDir = await mkdtemp(path.join(os.tmpdir(), 'panini-check-'));
	try {
		for (const [relativePath, content] of Object.entries(files)) {
			const target = path.join(rootDir, relativePath);
			await mkdir(path.dirname(target), { recursive: true });
			await writeFile(target, content);
		}
		await run(rootDir);
	} finally {
		await rm(rootDir, { recursive: true, force: true });
	}
}

describe('Panini spelling checks', () => {
	test('accepts British English prose', async () => {
		await withFixture(
			{
				'README.md': 'This document explains behaviour, organisation, colour, centre, artefacts and initialisation.\n',
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('rejects American English spellings', async () => {
		await withFixture(
			{
				'README.md': 'This document explains behavior, organization, color and artifact.\n',
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 1, result.output);
				assert.match(result.output, /behavior|behaviour/);
				assert.match(result.output, /organization|organisation/);
			},
		);
	});

	test('accepts shared geo-gaussian vocabulary without local configuration', async () => {
		await withFixture(
			{
				'README.md':
					'GitHub TypeScript cspell pnpm prettier SpecKit Gutenberg Panini Codeberg Forgejo FreeBSD WireGuard\nBare Greek: Καλημέρα κόσμε.\n',
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('applies shared exclusions, workflow overrides and ignores .panini data', async () => {
		await withFixture(
			{
				'node_modules/ignored.md': 'mispeling\n',
				'.specify/scripts/ignored.md': 'mispeling\n',
				'.panini/notes.md': 'mispeling\n',
				'themes/token.json': '{ "mispeling": true }\n',
				'.gitignore': '# mispeling comment\n',
				'.github/workflows/ci.yaml':
					'on:\n  pull_request:\n    types: [opened, synchronize]\n    types2: [synchronize]\ncolor: red\n# actions/upload-artifact\n',
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('lets panini.yaml add words, ignore paths and ignore patterns', async () => {
		await withFixture(
			{
				'README.md': 'This mentions flurbword and customterm.\n',
				'ignored/notes.md': 'mispeling inside ignored notes.\n',
				'panini.yaml': [
					'spell-overrides:',
					'  words:',
					'    - flurbword',
					'  ignore-paths:',
					'    - ignored/**',
					'  ignore-patterns:',
					"    - '/customterm/g'",
					'',
				].join('\n'),
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
		await withFixture(
			{
				'README.md': 'This mentions flurbword.\n',
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 1, result.output);
				assert.match(result.output, /flurbword/);
			},
		);
	});

	test('loads declared files and inline configuration from project.yaml', async () => {
		await withFixture(
			{
				'README.md': 'This mentions fileterm and inlineterm and customterm.\n',
				'ignored/notes.md': 'mispeling inside ignored notes.\n',
				'project.yaml': [
					'schema-version: 1',
					'modules:',
					'  panini:',
					'    version: v0.5.0',
					'    configuration:',
					'      files:',
					'        - config/panini.yaml',
					'      spell-overrides:',
					'        words:',
					'          - inlineterm',
					'        ignore-paths:',
					'          - ignored/**',
					'        ignore-patterns:',
					"          - '/customterm/g'",
					'',
				].join('\n'),
				'config/panini.yaml': ['spell-overrides:', '  words:', '    - fileterm', ''].join('\n'),
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('loads inline project.yaml configuration without a configuration file', async () => {
		await withFixture(
			{
				'README.md': 'This mentions flurbword.\n',
				'project.yaml': [
					'schema-version: 1',
					'modules:',
					'  panini:',
					'    version: v0.5.0',
					'    configuration:',
					'      spell-overrides:',
					'        words:',
					'          - flurbword',
					'',
				].join('\n'),
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('accepts a repository-specific dictionary under .panini', async () => {
		await withFixture(
			{
				'README.md': 'This mentions flurbword.\n',
				'.panini/project-terms.txt': 'flurbword\n',
				'panini.yaml': ['spell-overrides:', '  dictionaries:', '    project-terms: .panini/project-terms.txt', ''].join(
					'\n',
				),
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('keeps the shared baseline when merging project configuration', async () => {
		await withFixture(
			{
				'README.md': 'This mentions flurbword and behavior.\n',
				'panini.yaml': ['spell-overrides:', '  words:', '    - flurbword', ''].join('\n'),
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 1, result.output);
				assert.match(result.output, /behavior|behaviour/);
			},
		);
	});

	test('supports an explicit configuration path', async () => {
		await withFixture(
			{
				'README.md': 'This mentions flurbword.\n',
				'config/panini.yaml': ['spell-overrides:', '  words:', '    - flurbword', ''].join('\n'),
			},
			(rootDir) => {
				const result = runPanini(rootDir, ['--config', 'config/panini.yaml']);
				assert.equal(result.status, 0, result.output);
			},
		);
	});

	test('limits checks to positional patterns', async () => {
		await withFixture(
			{
				'README.md': 'Valid British English behaviour.\n',
				'notes/bad.md': 'This contains a mispeling.\n',
			},
			(rootDir) => {
				const focused = runPanini(rootDir, ['README.md']);
				assert.equal(focused.status, 0, focused.output);
				const full = runPanini(rootDir);
				assert.equal(full.status, 1, full.output);
				assert.match(full.output, /mispeling/);
			},
		);
	});

	test('honours inline suppressions in a file', async () => {
		await withFixture({ 'README.md': '<!-- cspell:ignore mispeling -->\nThis contains a mispeling.\n' }, (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 0, result.output);
		});
	});

	test('fails on an unknown word', async () => {
		await withFixture({ 'README.md': 'This contains a mispeling.\n' }, (rootDir) => {
			const result = runPanini(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /mispeling/);
		});
	});

	test('rejects a missing explicit configuration file', async () => {
		await withFixture({ 'README.md': 'Valid text.\n' }, (rootDir) => {
			const result = runPanini(rootDir, ['--config', 'missing.yaml']);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /Panini configuration file not found/);
		});
	});

	test('reports invalid configuration through the CLI', async () => {
		await withFixture(
			{
				'README.md': 'Valid text.\n',
				'panini.yaml': 'version: "0.2"\n',
			},
			(rootDir) => {
				const result = runPanini(rootDir);
				assert.equal(result.status, 1, result.output);
				assert.match(result.output, /Unsupported Panini configuration key/);
			},
		);
	});

	test('checks Panini itself with its local configuration', () => {
		const result = runPanini(moduleRoot);
		assert.equal(result.status, 0, result.output);
	});

	test('runs the installed executable from a separate fixture repository', async () => {
		await withFixture({ 'README.md': 'Valid British English behaviour and organisation.\n' }, (rootDir) => {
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
