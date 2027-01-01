// cspell:disable
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'bun:test';
import { loadPaniniConfiguration, materialiseCspellConfig, parsePaniniConfig, readYamlFile } from '../src/config.mjs';
import { copyFixtureFile, withFixtureDirectory } from './fixtures.mjs';

describe('Panini configuration parsing', () => {
	test('reads YAML files and reports read and parse failures', async () => {
		await withFixtureDirectory('config/read-yaml', async (rootDir) => {
			assert.deepEqual(readYamlFile(path.join(rootDir, 'config.yaml'), 'config.yaml'), {
				'spell-overrides': { words: [] },
			});
			assert.throws(() => readYamlFile(rootDir, 'config.yaml'), /Cannot read config\.yaml/);
			assert.throws(
				() => readYamlFile(path.join(rootDir, 'missing.yaml'), 'missing.yaml'),
				/Cannot read missing\.yaml/,
			);
			assert.throws(
				() => readYamlFile(path.join(rootDir, 'invalid.yaml'), 'invalid.yaml'),
				/Invalid YAML in invalid\.yaml/,
			);
		});
	});

	test('validates root keys, settings and spell overrides', async () => {
		await withFixtureDirectory('config/dictionaries', (rootDir) => {
			assert.deepEqual(parsePaniniConfig({}, 'document', rootDir), {
				settings: {},
				spellOverrides: { words: [], dictionaries: {}, ignorePaths: [], ignorePatterns: [] },
			});
			assert.deepEqual(parsePaniniConfig({ settings: {} }, 'document', rootDir), {
				settings: {},
				spellOverrides: { words: [], dictionaries: {}, ignorePaths: [], ignorePatterns: [] },
			});
			const parsed = parsePaniniConfig(
				{
					'spell-overrides': {
						words: ['one', 'two'],
						'ignore-paths': ['ignored/**'],
						'ignore-patterns': ['/pattern/g'],
						dictionaries: {
							biology: '.panini/biology.txt',
							chemistry: './.panini/chemistry.txt',
						},
					},
				},
				'document',
				rootDir,
			);
			assert.deepEqual(parsed.spellOverrides, {
				words: ['one', 'two'],
				dictionaries: {
					biology: '.panini/biology.txt',
					chemistry: '.panini/chemistry.txt',
				},
				ignorePaths: ['ignored/**'],
				ignorePatterns: ['/pattern/g'],
			});

			assert.throws(() => parsePaniniConfig([], 'document', rootDir), /expected a mapping/);
			assert.throws(
				() => parsePaniniConfig({ version: '0.2' }, 'document', rootDir),
				/Unsupported Panini configuration key in document: version/,
			);
			assert.throws(() => parsePaniniConfig({ settings: [] }, 'document', rootDir), /Invalid "settings" in document/);
			assert.throws(
				() => parsePaniniConfig({ settings: { unknown: true } }, 'document', rootDir),
				/Unsupported Panini setting in document: unknown/,
			);
			assert.throws(
				() => parsePaniniConfig({ 'spell-overrides': [] }, 'document', rootDir),
				/Invalid "spell-overrides" in document/,
			);
			assert.throws(
				() => parsePaniniConfig({ 'spell-overrides': { unknown: [] } }, 'document', rootDir),
				/Unsupported spell override in document: unknown/,
			);
			for (const field of ['words', 'ignore-paths', 'ignore-patterns']) {
				assert.throws(
					() => parsePaniniConfig({ 'spell-overrides': { [field]: 'value' } }, 'document', rootDir),
					new RegExp(`Invalid "${field}" in document`),
				);
				assert.throws(
					() => parsePaniniConfig({ 'spell-overrides': { [field]: [''] } }, 'document', rootDir),
					new RegExp(`Invalid "${field}" in document`),
				);
			}
			for (const invalidPattern of ['/absolute/**', 'a\\b', '..', 'a/../b', '.']) {
				assert.throws(
					() => parsePaniniConfig({ 'spell-overrides': { 'ignore-paths': [invalidPattern] } }, 'document', rootDir),
					/Invalid "ignore-paths" in document/,
				);
			}
		});
	});

	test('validates dictionary definitions and repository path boundaries', async () => {
		const outerDir = await mkdtemp(path.join(os.tmpdir(), 'panini-config-outer-'));
		try {
			copyFixtureFile(outerDir, 'config/outside.txt', 'outside.txt');
			await withFixtureDirectory('config/dictionaries', async (rootDir) => {
				assert.throws(
					() => parsePaniniConfig({ 'spell-overrides': { dictionaries: [] } }, 'document', rootDir),
					/Invalid "dictionaries" in document/,
				);
				assert.throws(
					() =>
						parsePaniniConfig(
							{ 'spell-overrides': { dictionaries: { 'bad name': '.panini/terms.txt' } } },
							'document',
							rootDir,
						),
					/Invalid dictionary name in document/,
				);
				assert.throws(
					() => parsePaniniConfig({ 'spell-overrides': { dictionaries: { terms: 1 } } }, 'document', rootDir),
					/Invalid dictionary path in document for terms/,
				);
				for (const invalidPath of ['/absolute.txt', 'a\\b.txt', '', '..', 'a/../b', '.']) {
					assert.throws(
						() =>
							parsePaniniConfig({ 'spell-overrides': { dictionaries: { terms: invalidPath } } }, 'document', rootDir),
						/Invalid dictionary file for terms/,
					);
				}
				assert.throws(
					() =>
						parsePaniniConfig(
							{ 'spell-overrides': { dictionaries: { terms: '.panini/missing.txt' } } },
							'document',
							rootDir,
						),
					/dictionary file for terms not found/,
				);
				assert.throws(
					() =>
						parsePaniniConfig(
							{ 'spell-overrides': { dictionaries: { terms: '.panini/directory.txt' } } },
							'document',
							rootDir,
						),
					/dictionary file for terms not found/,
				);
				await symlink(path.join(outerDir, 'outside.txt'), path.join(rootDir, '.panini/outside.txt'));
				assert.throws(
					() =>
						parsePaniniConfig(
							{ 'spell-overrides': { dictionaries: { terms: '.panini/outside.txt' } } },
							'document',
							rootDir,
						),
					/path must stay inside the repository/,
				);
			});
		} finally {
			await rm(outerDir, { recursive: true, force: true });
		}
	});
});

describe('Panini configuration loading and merging', () => {
	test('loads auto-detected panini.yaml and explicit configuration files', async () => {
		await withFixtureDirectory('config/dictionaries', (rootDir) => {
			assert.deepEqual(loadPaniniConfiguration(rootDir), {
				settings: {},
				spellOverrides: { words: [], dictionaries: {}, ignorePaths: [], ignorePatterns: [] },
			});
		});
		await withFixtureDirectory('config/load', (rootDir) => {
			const loaded = loadPaniniConfiguration(rootDir);
			assert.deepEqual(loaded.spellOverrides, {
				words: ['alphaterm'],
				dictionaries: { biology: '.panini/biology.txt' },
				ignorePaths: ['ignored/**'],
				ignorePatterns: ['/one/g'],
			});
			assert.deepEqual(loaded.overlay, {
				words: ['alphaterm'],
				ignoreRegExpList: ['/one/g'],
				dictionaryDefinitions: [
					{
						name: 'panini-project-biology',
						path: path.join(rootDir, '.panini/biology.txt'),
						addWords: false,
					},
				],
				dictionaries: ['panini-project-biology'],
			});

			const explicit = loadPaniniConfiguration(rootDir, 'config/extra.yaml');
			assert.deepEqual(explicit.spellOverrides.words, ['betaterm']);
			assert.deepEqual(explicit.overlay, { words: ['betaterm'] });
			assert.throws(() => loadPaniniConfiguration(rootDir, '../outside.yaml'), /path must stay inside the repository/);
			assert.throws(() => loadPaniniConfiguration(rootDir, 'missing.yaml'), /Panini configuration file not found/);
		});
	});

	test('validates project.yaml declarations and applies declared precedence', async () => {
		const invalidProjects: Array<[string, RegExp]> = [
			['not-mapping.yaml', /Invalid project\.yaml: expected a mapping/],
			['modules-list.yaml', /"modules" must be a mapping/],
			['panini-list.yaml', /"modules\.panini" must be a mapping/],
			['configuration-list.yaml', /"modules\.panini\.configuration" must be a mapping/],
			['unknown-config-key.yaml', /Unsupported Panini configuration key in project\.yaml: unknown/],
			['files-scalar.yaml', /Invalid "files" in project\.yaml/],
			['files-number.yaml', /Invalid "files" in project\.yaml/],
			['invalid-yaml.yaml', /Invalid YAML in project\.yaml/],
		];
		await withFixtureDirectory('config/dictionaries', async (rootDir) => {
			for (const [fixtureName, pattern] of invalidProjects) {
				copyFixtureFile(rootDir, `config/invalid-project/${fixtureName}`, 'project.yaml');
				assert.throws(() => loadPaniniConfiguration(rootDir), pattern);
			}
		});
		await withFixtureDirectory('config/project-declaration', (rootDir) => {
			const loaded = loadPaniniConfiguration(rootDir);
			assert.deepEqual(loaded.spellOverrides.words, ['fileterm', 'inlineterm']);
			assert.deepEqual(loaded.spellOverrides.dictionaries, {
				biology: '.panini/biology.txt',
				chemistry: '.panini/chemistry.txt',
			});
			const explicit = loadPaniniConfiguration(rootDir, 'common.yaml');
			assert.deepEqual(explicit.spellOverrides.words, ['fileterm', 'inlineterm', 'explicitterm']);
		});
		await withFixtureDirectory('config/project-module-only', (rootDir) => {
			assert.deepEqual(loadPaniniConfiguration(rootDir).spellOverrides.words, ['detectedterm']);
		});
		await withFixtureDirectory('config/project-no-modules', (rootDir) => {
			assert.deepEqual(loadPaniniConfiguration(rootDir).spellOverrides.words, ['detectedterm']);
		});
	});

	test('materialises and cleans up temporary checker configuration', async () => {
		assert.equal(materialiseCspellConfig(undefined), undefined);
		const materialised = materialiseCspellConfig({ words: ['projectterm'] });
		assert.ok(materialised);
		const content = await readFile(materialised.path, 'utf8');
		assert.match(content, /^version: ['"]0\.2['"]/);
		assert.match(content, /words:\n {2}- projectterm/);
		assert.equal(existsSync(materialised.path), true);
		materialised.cleanup();
		assert.equal(existsSync(materialised.path), false);
	});
});
