// cspell:disable
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'bun:test';
import {
	loadPaniniConfiguration,
	materialiseCspellConfig,
	PANINI_CONFIG_FILE,
	parsePaniniConfig,
	readYamlFile,
} from '../src/config.mjs';

async function withFixture(
	files: Record<string, string>,
	run: (rootDir: string) => Promise<void> | void,
): Promise<void> {
	const rootDir = await mkdtemp(path.join(os.tmpdir(), 'panini-config-'));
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

describe('Panini configuration parsing', () => {
	test('reads YAML files and reports read and parse failures', async () => {
		await withFixture({ 'config.yaml': 'spell-overrides:\n  words: []\n' }, async (rootDir) => {
			assert.deepEqual(readYamlFile(path.join(rootDir, 'config.yaml'), 'config.yaml'), {
				'spell-overrides': { words: [] },
			});
			assert.throws(() => readYamlFile(rootDir, 'config.yaml'), /Cannot read config\.yaml/);
			assert.throws(
				() => readYamlFile(path.join(rootDir, 'missing.yaml'), 'missing.yaml'),
				/Cannot read missing\.yaml/,
			);
			await writeFile(path.join(rootDir, 'invalid.yaml'), 'spell-overrides: [unclosed\n');
			assert.throws(
				() => readYamlFile(path.join(rootDir, 'invalid.yaml'), 'invalid.yaml'),
				/Invalid YAML in invalid\.yaml/,
			);
		});
	});

	test('validates root keys, settings and spell overrides', async () => {
		await withFixture(
			{
				'.panini/biology.txt': 'biologyterm\n',
				'.panini/chemistry.txt': 'chemistryterm\n',
			},
			(rootDir) => {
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
			},
		);
	});

	test('validates dictionary definitions and repository path boundaries', async () => {
		const outerDir = await mkdtemp(path.join(os.tmpdir(), 'panini-config-outer-'));
		try {
			await writeFile(path.join(outerDir, 'outside.txt'), 'outside\n');
			await withFixture({ '.panini/terms.txt': 'term\n' }, async (rootDir) => {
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
				await mkdir(path.join(rootDir, '.panini', 'directory.txt'), { recursive: true });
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
		await withFixture({}, (rootDir) => {
			assert.deepEqual(loadPaniniConfiguration(rootDir), {
				settings: {},
				spellOverrides: { words: [], dictionaries: {}, ignorePaths: [], ignorePatterns: [] },
			});
		});
		await withFixture(
			{
				[PANINI_CONFIG_FILE]: [
					'spell-overrides:',
					'  words:',
					'    - alphaterm',
					'    - alphaterm',
					'  ignore-paths:',
					'    - ignored/**',
					'    - ignored/**',
					'  ignore-patterns:',
					'    - "/one/g"',
					'    - "/one/g"',
					'  dictionaries:',
					'    biology: .panini/biology.txt',
					'',
				].join('\n'),
				'.panini/biology.txt': 'biologyterm\n',
				'config/extra.yaml': ['spell-overrides:', '  words:', '    - betaterm', ''].join('\n'),
			},
			(rootDir) => {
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
				assert.throws(
					() => loadPaniniConfiguration(rootDir, '../outside.yaml'),
					/path must stay inside the repository/,
				);
				assert.throws(() => loadPaniniConfiguration(rootDir, 'missing.yaml'), /Panini configuration file not found/);
			},
		);
	});

	test('validates project.yaml declarations and applies declared precedence', async () => {
		await withFixture({}, async (rootDir) => {
			for (const [content, pattern] of [
				['- item\n', /Invalid project\.yaml: expected a mapping/],
				['modules: []\n', /"modules" must be a mapping/],
				['modules:\n  panini: []\n', /"modules\.panini" must be a mapping/],
				['modules:\n  panini:\n    configuration: []\n', /"modules\.panini\.configuration" must be a mapping/],
				[
					'modules:\n  panini:\n    configuration:\n      unknown: true\n',
					/Unsupported Panini configuration key in project\.yaml: unknown/,
				],
				['modules:\n  panini:\n    configuration:\n      files: value\n', /Invalid "files" in project\.yaml/],
				['modules:\n  panini:\n    configuration:\n      files:\n        - 1\n', /Invalid "files" in project\.yaml/],
			] as const) {
				await writeFile(path.join(rootDir, 'project.yaml'), content);
				assert.throws(() => loadPaniniConfiguration(rootDir), pattern);
			}
		});
		await withFixture(
			{
				'project.yaml': [
					'schema-version: 1',
					'modules:',
					'  panini:',
					'    version: v0.5.0',
					'    configuration:',
					'      files:',
					'        - config/panini.yaml',
					'      settings: {}',
					'      spell-overrides:',
					'        words:',
					'          - inlineterm',
					'        dictionaries:',
					'          chemistry: .panini/chemistry.txt',
					'',
				].join('\n'),
				'config/panini.yaml': [
					'spell-overrides:',
					'  words:',
					'    - fileterm',
					'    - inlineterm',
					'  dictionaries:',
					'    biology: .panini/biology.txt',
					'    chemistry: .panini/biology.txt',
					'',
				].join('\n'),
				'common.yaml': ['spell-overrides:', '  words:', '    - explicitterm', ''].join('\n'),
				'panini.yaml': ['spell-overrides:', '  words:', '    - ignoredterm', ''].join('\n'),
				'.panini/biology.txt': 'biologyterm\n',
				'.panini/chemistry.txt': 'chemistryterm\n',
			},
			(rootDir) => {
				const loaded = loadPaniniConfiguration(rootDir);
				assert.deepEqual(loaded.spellOverrides.words, ['fileterm', 'inlineterm']);
				assert.deepEqual(loaded.spellOverrides.dictionaries, {
					biology: '.panini/biology.txt',
					chemistry: '.panini/chemistry.txt',
				});
				const explicit = loadPaniniConfiguration(rootDir, 'common.yaml');
				assert.deepEqual(explicit.spellOverrides.words, ['fileterm', 'inlineterm', 'explicitterm']);
			},
		);
		await withFixture(
			{
				'project.yaml': 'modules:\n  panini:\n    version: v0.5.0\n',
				'panini.yaml': 'spell-overrides:\n  words:\n    - detectedterm\n',
			},
			(rootDir) => {
				assert.deepEqual(loadPaniniConfiguration(rootDir).spellOverrides.words, ['detectedterm']);
			},
		);
		await withFixture(
			{
				'project.yaml': 'schema-version: 1\n',
				'panini.yaml': 'spell-overrides:\n  words:\n    - detectedterm\n',
			},
			(rootDir) => {
				assert.deepEqual(loadPaniniConfiguration(rootDir).spellOverrides.words, ['detectedterm']);
			},
		);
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
