#!/usr/bin/env bun

import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const MODULE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE_CONFIG = path.join(MODULE_ROOT, 'config/cspell.yaml');
const CSPELL_BIN = path.join(MODULE_ROOT, 'node_modules/cspell/bin.mjs');
const PROJECT_CONFIG_CANDIDATES = [
	'cspell.config.yaml',
	'cspell.config.yml',
	'.cspell.yaml',
	'.cspell.yml',
	'.cspell.config.yaml',
	'.cspell.config.yml',
	'cspell.yaml',
	'cspell.yml',
];

const USAGE = `Usage: panini check [options] [patterns...]

Options:
  --root <path>    Repository root to check (default: current directory).
  --config <path>  Project configuration overlay relative to the repository root.
  -h, --help       Show this help.

Patterns default to "**/*". Project configuration is auto-detected when present.
`;

function findProjectConfig(rootDir: string, explicitConfig?: string): string | undefined {
	const explicit = explicitConfig?.trim();
	if (explicit) {
		const configPath = path.resolve(rootDir, explicit);
		if (!existsSync(configPath)) {
			throw new Error(`Project configuration not found: ${configPath}`);
		}
		return configPath;
	}
	for (const candidate of PROJECT_CONFIG_CANDIDATES) {
		const configPath = path.join(rootDir, candidate);
		if (existsSync(configPath)) return configPath;
	}
	return undefined;
}

function main(): void {
	const rawArgs = process.argv.slice(2);
	if (rawArgs[0] === 'check') rawArgs.shift();
	if (rawArgs.includes('--help') || rawArgs.includes('-h')) {
		console.log(USAGE);
		return;
	}

	const { values, positionals } = parseArgs({
		args: rawArgs,
		options: {
			root: { type: 'string' },
			config: { type: 'string' },
		},
		allowPositionals: true,
	});

	const rootDir = path.resolve(values.root ?? process.cwd());
	if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) {
		throw new Error(`Repository root is not a directory: ${rootDir}`);
	}
	const projectConfig = findProjectConfig(rootDir, values.config);
	const patterns = positionals.length > 0 ? positionals : ['**/*'];
	const cspellArgs = ['lint', '--no-progress', '--no-must-find-files', '--config', BASELINE_CONFIG];
	if (projectConfig) cspellArgs.push('--config', projectConfig);
	cspellArgs.push(...patterns);

	const result = spawnSync(process.execPath, [CSPELL_BIN, ...cspellArgs], {
		cwd: rootDir,
		stdio: 'inherit',
	});
	if (result.error) throw result.error;
	process.exitCode = result.status ?? 1;
}

try {
	main();
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
