// cspell:disable
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'bun:test';
import { withFixtureDirectory } from './fixtures.mjs';

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const actionDir = path.join(moduleRoot, 'actions/spell-check');
const actionPath = path.join(actionDir, 'action.yml');
const cliPath = path.join(moduleRoot, 'src/cli.mts');

interface ActionInput {
	description?: string;
	required?: boolean;
	default?: string;
}

interface ActionStep {
	name?: string;
	uses?: string;
	shell?: string;
	'working-directory'?: string;
	env?: Record<string, string>;
	run?: string;
	with?: Record<string, unknown>;
}

interface ActionMetadata {
	name?: string;
	description?: string;
	inputs?: Record<string, ActionInput>;
	runs?: {
		using?: string;
		steps?: ActionStep[];
	};
}

function loadAction(): ActionMetadata {
	return Bun.YAML.parse(readFileSync(actionPath, 'utf8')) as ActionMetadata;
}

function runActionCommand(rootDir: string): { status: number | null; output: string } {
	const result = spawnSync(process.execPath, [cliPath, 'check', '--root', rootDir, '--config', ''], {
		cwd: moduleRoot,
		encoding: 'utf8',
	});
	return {
		status: result.status,
		output: `${result.stdout}${result.stderr}`,
	};
}

describe('Panini spell-check composite action', () => {
	test('declares a valid composite action', () => {
		const action = loadAction();
		assert.ok(action.name);
		assert.ok(action.description);
		assert.equal(action.inputs?.root?.required, false);
		assert.equal(action.inputs?.root?.default, '.');
		assert.equal(action.inputs?.config?.required, false);
		assert.equal(action.inputs?.config?.default, '');
		assert.equal(action.runs?.using, 'composite');

		const steps = action.runs?.steps ?? [];
		assert.ok(steps.length >= 3);
		for (const step of steps) {
			if (step.uses) {
				assert.match(step.uses, /@v\d+(?:\.\d+)*$/, `Unpinned action: ${step.uses}`);
			}
			if (step.run) {
				assert.ok(step.shell, `Run step has no shell: ${step.name ?? step.run}`);
				assert.doesNotMatch(step.run, /\n/, `Run step must be one command: ${step.name ?? step.run}`);
				assert.doesNotMatch(step.run, /\$\{\{\s*inputs\./, 'Action inputs must not be interpolated in shell');
			}
		}

		const check = steps.find((step) => step.name === 'Check spelling');
		assert.ok(check?.run?.includes('src/cli.mts'));
		assert.equal(check?.env?.PANINI_ROOT, '${{ inputs.root }}');
		assert.equal(check?.env?.PANINI_CONFIG, '${{ inputs.config }}');
		assert.match(check?.env?.PANINI_MODULE_ROOT ?? '', /\$\{\{\s*github\.action_path\s*\}\}/);
	});

	test('resolves the module root from its action directory', () => {
		assert.equal(path.resolve(actionDir, '../..'), moduleRoot);
		assert.ok(existsSync(path.join(path.resolve(actionDir, '../..'), 'src/cli.mts')));
	});

	test('exercises the action command with default inputs', async () => {
		await withFixtureDirectory('actions/valid', (rootDir) => {
			const result = runActionCommand(rootDir);
			assert.equal(result.status, 0, result.output);
		});
		await withFixtureDirectory('actions/invalid', (rootDir) => {
			const result = runActionCommand(rootDir);
			assert.equal(result.status, 1, result.output);
			assert.match(result.output, /mispeling/);
		});
	});
});
