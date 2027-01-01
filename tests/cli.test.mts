import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'bun:test';
import { findProjectConfig, main, runCli, type SpawnFunction } from '../src/cli.mjs';

async function withFixture(
	files: Record<string, string>,
	run: (rootDir: string) => Promise<void> | void,
): Promise<void> {
	const rootDir = await mkdtemp(path.join(os.tmpdir(), 'panini-cli-'));
	try {
		for (const [relativePath, content] of Object.entries(files)) {
			const target = path.join(rootDir, relativePath);
			await writeFile(target, content);
		}
		await run(rootDir);
	} finally {
		await rm(rootDir, { recursive: true, force: true });
	}
}

function fakeSpawn(calls: Array<{ command: string; args: string[]; cwd: string }>): SpawnFunction {
	return (command, args, options) => {
		calls.push({ command, args, cwd: options.cwd });
		return { status: 0 };
	};
}

describe('Panini CLI internals', () => {
	test('finds auto-detected and explicit project configuration files', async () => {
		await withFixture({ 'cspell.config.yaml': "version: '0.2'\n" }, (rootDir) => {
			const found = findProjectConfig(rootDir);
			assert.equal(found, path.join(rootDir, 'cspell.config.yaml'));
			assert.equal(findProjectConfig(rootDir, 'cspell.config.yaml'), path.join(rootDir, 'cspell.config.yaml'));
			assert.throws(() => findProjectConfig(rootDir, 'missing.yaml'), /Project configuration not found/);
		});
		await withFixture({}, (rootDir) => {
			assert.equal(findProjectConfig(rootDir), undefined);
		});
	});

	test('runs the check command with default and explicit arguments', async () => {
		await withFixture({ 'cspell.config.yaml': "version: '0.2'\n" }, (rootDir) => {
			const calls: Array<{ command: string; args: string[]; cwd: string }> = [];
			assert.equal(runCli(['check', '--root', rootDir], { spawn: fakeSpawn(calls) }), 0);
			assert.equal(calls.length, 1);
			assert.equal(calls[0].cwd, rootDir);
			assert.ok(calls[0].args.includes('--config'));
			assert.equal(calls[0].args[calls[0].args.length - 1], '**/*');

			assert.equal(
				runCli(['--root', rootDir, '--config', 'cspell.config.yaml', 'src/**'], { spawn: fakeSpawn(calls) }),
				0,
			);
			assert.equal(calls.length, 2);
			assert.equal(calls[1].args[calls[1].args.length - 1], 'src/**');
		});
	});

	test('runs the default cspell process', async () => {
		await withFixture({}, (rootDir) => {
			assert.equal(runCli(['--root', rootDir, 'README.md']), 0);
		});
	});

	test('supports help, spawn errors and exit status fallbacks', async () => {
		const originalLog = console.log;
		const output: string[] = [];
		console.log = ((value: unknown) => {
			output.push(String(value));
		}) as typeof console.log;
		try {
			assert.equal(runCli(['--help']), 0);
			assert.match(output.join('\n'), /Usage: panini check/);
		} finally {
			console.log = originalLog;
		}

		await withFixture({}, (rootDir) => {
			assert.throws(() => runCli(['--root', path.join(rootDir, 'missing')]), /Repository root is not a directory/);
			assert.equal(runCli(['--root', rootDir], { spawn: () => ({ status: null }) }), 1);
			assert.throws(
				() => runCli(['--root', rootDir], { spawn: () => ({ error: new Error('spawn failed') }) }),
				/spawn failed/,
			);
		});
	});

	test('main sets process exit status and reports errors', async () => {
		const originalExitCode = process.exitCode;
		const originalLog = console.log;
		const originalError = console.error;
		const errors: string[] = [];
		console.log = (() => {}) as typeof console.log;
		console.error = ((value: unknown) => {
			errors.push(String(value));
		}) as typeof console.error;
		try {
			main(['--help']);
			assert.equal(process.exitCode, 0);
			main(['--root', '/definitely/missing']);
			assert.equal(process.exitCode, 1);
			assert.match(errors.join('\n'), /Repository root is not a directory/);
		} finally {
			console.log = originalLog;
			console.error = originalError;
			process.exitCode = originalExitCode ?? 0;
		}
	});
});
