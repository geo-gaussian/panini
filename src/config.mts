import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse, stringify } from 'yaml';

export const PANINI_CONFIG_FILE = 'panini.yaml';
export const PROJECT_CONFIG_FILE = 'project.yaml';

const CONFIG_KEYS = ['settings', 'spell-overrides'] as const;
const SPELL_OVERRIDE_KEYS = ['words', 'dictionaries', 'ignore-paths', 'ignore-patterns'] as const;
const SUPPORTED_SETTINGS = new Set<string>();

export interface PaniniSpellOverrides {
	words: string[];
	dictionaries: Record<string, string>;
	ignorePaths: string[];
	ignorePatterns: string[];
}

export interface ParsedPaniniConfig {
	settings: Record<string, unknown>;
	spellOverrides: PaniniSpellOverrides;
}

export interface LoadedPaniniConfig {
	settings: Record<string, unknown>;
	spellOverrides: PaniniSpellOverrides;
	overlay?: Record<string, unknown>;
}

export interface MaterialisedConfig {
	path: string;
	cleanup: () => void;
}

interface ProjectDeclaration {
	hasConfiguration: boolean;
	files: string[];
	inline: ParsedPaniniConfig;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readYamlFile(filePath: string, label: string): unknown {
	let content: string;
	try {
		content = readFileSync(filePath, 'utf8');
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`Cannot read ${label} at ${filePath}: ${message}`, { cause: error });
	}
	try {
		return parse(content, { uniqueKeys: true });
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`Invalid YAML in ${label} at ${filePath}: ${message}`, { cause: error });
	}
}

function resolveRepositoryFile(rootDir: string, relativePath: string, label: string): string {
	if (
		typeof relativePath !== 'string' ||
		relativePath.length === 0 ||
		relativePath.startsWith('/') ||
		relativePath.includes('\\')
	) {
		throw new Error(`Invalid ${label}: expected a repository-relative path.`);
	}
	const segments = relativePath.split('/').filter((segment) => segment.length > 0 && segment !== '.');
	if (segments.length === 0 || segments.some((segment) => segment === '..')) {
		throw new Error(`Invalid ${label}: path must stay inside the repository.`);
	}
	const normalised = segments.join('/');
	const absolutePath = path.join(rootDir, normalised);
	if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
		throw new Error(`${label} not found: ${normalised}`);
	}
	const realRoot = realpathSync(rootDir);
	const realTarget = realpathSync(absolutePath);
	const relativeTarget = path.relative(realRoot, realTarget);
	if (relativeTarget.length === 0 || relativeTarget.startsWith('..') || path.isAbsolute(relativeTarget)) {
		throw new Error(`Invalid ${label}: path must stay inside the repository.`);
	}
	return normalised;
}

function readStringList(value: unknown, field: string, label: string): string[] {
	if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || entry.trim().length === 0)) {
		throw new Error(`Invalid "${field}" in ${label}: expected a list of non-empty strings.`);
	}
	return [...value];
}

function normaliseRepositoryPattern(pattern: string, field: string, label: string): string {
	if (pattern.startsWith('/') || pattern.includes('\\')) {
		throw new Error(`Invalid "${field}" in ${label}: expected repository-relative patterns.`);
	}
	const segments = pattern.split('/').filter((segment) => segment.length > 0 && segment !== '.');
	if (segments.length === 0 || segments.includes('..')) {
		throw new Error(`Invalid "${field}" in ${label}: patterns must stay inside the repository.`);
	}
	return segments.join('/');
}

export function parsePaniniConfig(raw: unknown, label: string, rootDir: string): ParsedPaniniConfig {
	if (!isRecord(raw)) throw new Error(`Invalid Panini configuration in ${label}: expected a mapping.`);
	for (const key of Object.keys(raw).sort()) {
		if (!CONFIG_KEYS.includes(key as (typeof CONFIG_KEYS)[number])) {
			throw new Error(`Unsupported Panini configuration key in ${label}: ${key}.`);
		}
	}

	if ('settings' in raw) {
		const settings = raw.settings;
		if (!isRecord(settings)) throw new Error(`Invalid "settings" in ${label}: expected a mapping.`);
		for (const key of Object.keys(settings).sort()) {
			if (!SUPPORTED_SETTINGS.has(key)) throw new Error(`Unsupported Panini setting in ${label}: ${key}.`);
		}
	}

	const spellOverrides: PaniniSpellOverrides = {
		words: [],
		dictionaries: {},
		ignorePaths: [],
		ignorePatterns: [],
	};
	if ('spell-overrides' in raw) {
		const rawOverrides = raw['spell-overrides'];
		if (!isRecord(rawOverrides)) throw new Error(`Invalid "spell-overrides" in ${label}: expected a mapping.`);
		for (const key of Object.keys(rawOverrides).sort()) {
			if (!SPELL_OVERRIDE_KEYS.includes(key as (typeof SPELL_OVERRIDE_KEYS)[number])) {
				throw new Error(`Unsupported spell override in ${label}: ${key}.`);
			}
		}
		if ('words' in rawOverrides) spellOverrides.words = readStringList(rawOverrides.words, 'words', label);
		if ('ignore-paths' in rawOverrides) {
			spellOverrides.ignorePaths = readStringList(rawOverrides['ignore-paths'], 'ignore-paths', label).map((pattern) =>
				normaliseRepositoryPattern(pattern, 'ignore-paths', label),
			);
		}
		if ('ignore-patterns' in rawOverrides) {
			spellOverrides.ignorePatterns = readStringList(rawOverrides['ignore-patterns'], 'ignore-patterns', label);
		}
		if ('dictionaries' in rawOverrides) {
			const rawDictionaries = rawOverrides.dictionaries;
			if (!isRecord(rawDictionaries)) throw new Error(`Invalid "dictionaries" in ${label}: expected a mapping.`);
			for (const name of Object.keys(rawDictionaries).sort()) {
				if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
					throw new Error(`Invalid dictionary name in ${label}: ${name}.`);
				}
				const dictionaryPath = rawDictionaries[name];
				if (typeof dictionaryPath !== 'string') {
					throw new Error(`Invalid dictionary path in ${label} for ${name}: expected a string.`);
				}
				spellOverrides.dictionaries[name] = resolveRepositoryFile(
					rootDir,
					dictionaryPath,
					`dictionary file for ${name}`,
				);
			}
		}
	}
	return { settings: {}, spellOverrides };
}

function loadProjectDeclaration(rootDir: string): ProjectDeclaration | undefined {
	const projectPath = path.join(rootDir, PROJECT_CONFIG_FILE);
	if (!existsSync(projectPath)) return undefined;
	const raw = readYamlFile(projectPath, PROJECT_CONFIG_FILE);
	if (!isRecord(raw)) throw new Error('Invalid project.yaml: expected a mapping.');
	const modules = raw.modules;
	if (modules === undefined) return undefined;
	if (!isRecord(modules)) throw new Error('Invalid project.yaml: "modules" must be a mapping.');
	const panini = modules.panini;
	if (panini === undefined) return undefined;
	if (!isRecord(panini)) throw new Error('Invalid project.yaml: "modules.panini" must be a mapping.');
	const configuration = panini.configuration;
	if (configuration === undefined)
		return { hasConfiguration: false, files: [], inline: parsePaniniConfig({}, 'project.yaml', rootDir) };
	if (!isRecord(configuration)) {
		throw new Error('Invalid project.yaml: "modules.panini.configuration" must be a mapping.');
	}
	for (const key of Object.keys(configuration).sort()) {
		if (key !== 'files' && key !== 'settings' && key !== 'spell-overrides') {
			throw new Error(`Unsupported Panini configuration key in project.yaml: ${key}.`);
		}
	}
	const files: string[] = [];
	if ('files' in configuration) {
		const rawFiles = configuration.files;
		if (!Array.isArray(rawFiles) || rawFiles.some((entry) => typeof entry !== 'string')) {
			throw new Error(
				'Invalid "files" in project.yaml modules.panini.configuration: expected a list of repository-relative paths.',
			);
		}
		for (const entry of rawFiles) {
			files.push(resolveRepositoryFile(rootDir, entry, 'Panini configuration file'));
		}
	}
	const inlineRaw: Record<string, unknown> = {};
	if ('settings' in configuration) inlineRaw.settings = configuration.settings;
	if ('spell-overrides' in configuration) inlineRaw['spell-overrides'] = configuration['spell-overrides'];
	return {
		hasConfiguration: true,
		files,
		inline: parsePaniniConfig(inlineRaw, 'project.yaml modules.panini.configuration', rootDir),
	};
}

function uniqueStrings(values: string[]): string[] {
	return [...new Set(values)];
}

export function loadPaniniConfiguration(rootDir: string, explicitConfig?: string): LoadedPaniniConfig {
	const sources: ParsedPaniniConfig[] = [];
	const explicit = explicitConfig?.trim();
	const declaration = loadProjectDeclaration(rootDir);
	if (declaration?.hasConfiguration) {
		for (const relativePath of declaration.files) {
			const absolutePath = path.join(rootDir, relativePath);
			sources.push(parsePaniniConfig(readYamlFile(absolutePath, relativePath), relativePath, rootDir));
		}
		sources.push(declaration.inline);
		if (explicit) {
			const relativePath = resolveRepositoryFile(rootDir, explicit, 'Panini configuration file');
			const absolutePath = path.join(rootDir, relativePath);
			sources.push(parsePaniniConfig(readYamlFile(absolutePath, relativePath), relativePath, rootDir));
		}
	} else if (explicit) {
		const relativePath = resolveRepositoryFile(rootDir, explicit, 'Panini configuration file');
		const absolutePath = path.join(rootDir, relativePath);
		sources.push(parsePaniniConfig(readYamlFile(absolutePath, relativePath), relativePath, rootDir));
	} else {
		const automaticPath = path.join(rootDir, PANINI_CONFIG_FILE);
		if (existsSync(automaticPath)) {
			sources.push(parsePaniniConfig(readYamlFile(automaticPath, PANINI_CONFIG_FILE), PANINI_CONFIG_FILE, rootDir));
		}
	}

	const settings: Record<string, unknown> = {};
	const words: string[] = [];
	const ignorePaths: string[] = [];
	const ignorePatterns: string[] = [];
	const dictionaries: Record<string, string> = {};
	for (const source of sources) {
		Object.assign(settings, source.settings);
		words.push(...source.spellOverrides.words);
		ignorePaths.push(...source.spellOverrides.ignorePaths);
		ignorePatterns.push(...source.spellOverrides.ignorePatterns);
		Object.assign(dictionaries, source.spellOverrides.dictionaries);
	}

	const mergedWords = uniqueStrings(words);
	const mergedIgnorePaths = uniqueStrings(ignorePaths);
	const mergedIgnorePatterns = uniqueStrings(ignorePatterns);
	const mergedDictionaries = Object.fromEntries(
		Object.entries(dictionaries).sort(([left], [right]) => left.localeCompare(right)),
	);
	const overlay: Record<string, unknown> = {};
	if (mergedWords.length > 0) overlay.words = mergedWords;
	if (mergedIgnorePatterns.length > 0) overlay.ignoreRegExpList = mergedIgnorePatterns;
	const dictionaryNames = Object.keys(mergedDictionaries);
	if (dictionaryNames.length > 0) {
		overlay.dictionaryDefinitions = dictionaryNames.map((name) => ({
			name: `panini-project-${name}`,
			path: path.join(rootDir, mergedDictionaries[name] ?? ''),
			addWords: false,
		}));
		overlay.dictionaries = dictionaryNames.map((name) => `panini-project-${name}`);
	}
	return {
		settings,
		spellOverrides: {
			words: mergedWords,
			dictionaries: mergedDictionaries,
			ignorePaths: mergedIgnorePaths,
			ignorePatterns: mergedIgnorePatterns,
		},
		...(Object.keys(overlay).length > 0 ? { overlay } : {}),
	};
}

export function materialiseCspellConfig(overlay: Record<string, unknown> | undefined): MaterialisedConfig | undefined {
	if (!overlay) return undefined;
	const directory = mkdtempSync(path.join(os.tmpdir(), 'panini-config-'));
	const configPath = path.join(directory, 'config.yaml');
	writeFileSync(configPath, stringify({ version: '0.2', ...overlay }));
	return {
		path: configPath,
		cleanup: () => rmSync(directory, { recursive: true, force: true }),
	};
}
