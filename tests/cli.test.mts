// cspell:disable
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'bun:test';
import { main, runCli, type SpawnFunction } from '../src/cli.mjs';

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

describe('Panini CLI internals', () => {
	test('runs the check command with default and explicit arguments', async () => {
		await withFixture(
			{
				'panini.yaml': [
					'spell-overrides:',
					'  words:',
					'    - flurbword',
					'  ignore-paths:',
					'    - ignored/**',
					'',
				].join('\n'),
			},
			(rootDir) => {
				const calls: Array<{ command: string; args: string[]; cwd: string; configPath?: string }> = [];
				const spawn: SpawnFunction = (command, args, options) => {
					const configIndex = args.lastIndexOf('--config');
					const configPath = configIndex >= 0 ? args[configIndex + 1] : undefined;
					calls.push({ command, args, cwd: options.cwd, ...(configPath ? { configPath } : {}) });
					return { status: 0 };
				};
				assert.equal(runCli(['check', '--root', rootDir], { spawn }), 0);
				assert.equal(calls.length, 1);
				assert.equal(calls[0]?.cwd, rootDir);
				assert.ok(calls[0]?.args.includes('--config'));
				assert.equal(calls[0]?.args.filter((arg) => arg === '--config').length, 2);
				assert.ok(calls[0]?.args.includes('--exclude'));
				assert.ok(calls[0]?.args.includes('ignored/**'));
				assert.equal(calls[0]?.args[calls[0]?.args.length - 1], '**/*');
				assert.ok(calls[0]?.configPath);
				assert.match(calls[0]?.configPath ?? '', /panini-config-/);
				assert.equal(existsSync(calls[0]?.configPath ?? ''), false);

				assert.equal(runCli(['--root', rootDir, '--config', 'panini.yaml', 'src/**'], { spawn }), 0);
				assert.equal(calls.length, 2);
				assert.equal(calls[1]?.args[calls[1]?.args.length - 1], 'src/**');
			},
		);
	});

	test('runs without a temporary configuration when no overrides exist', async () => {
		await withFixture({}, (rootDir) => {
			const calls: Array<{ args: string[] }> = [];
			const spawn: SpawnFunction = (_command, args) => {
				calls.push({ args });
				return { status: 0 };
			};
			assert.equal(runCli(['--root', rootDir, 'README.md'], { spawn }), 0);
			assert.equal(calls[0]?.args.filter((arg) => arg === '--config').length, 1);
			assert.equal(runCli(['--root', rootDir, 'README.md']), 0);
		});
	});

	test('supports help, spawn errors, cleanup failures and exit status fallbacks', async () => {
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

		await withFixture({ 'panini.yaml': 'spell-overrides:\n  words:\n    - flurbword\n' }, (rootDir) => {
			assert.throws(() => runCli(['--root', path.join(rootDir, 'missing')]), /Repository root is not a directory/);
			assert.equal(runCli(['--root', rootDir], { spawn: () => ({ status: null }) }), 1);
			let capturedPath = '';
			assert.throws(
				() =>
					runCli(['--root', rootDir], {
						spawn: (_command, args) => {
							capturedPath = args[args.lastIndexOf('--config') + 1] ?? '';
							return { error: new Error('spawn failed') };
						},
					}),
				/spawn failed/,
			);
			assert.equal(existsSync(capturedPath), false);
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
