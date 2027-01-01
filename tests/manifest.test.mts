import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'bun:test';
import { parse } from 'yaml';

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface ModuleManifest {
	'schema-version': number;
	name: string;
	actions: Record<string, string>;
	'local-command': { name: string };
	workflows?: Record<string, string>;
}

test('declares a valid module manifest with the canonical action entry point', () => {
	const manifest = parse(readFileSync(path.join(moduleRoot, 'module.yaml'), 'utf8')) as ModuleManifest;
	assert.equal(manifest['schema-version'], 1);
	assert.equal(manifest.name, 'panini');
	assert.deepEqual(manifest.actions, { 'spell-check': 'actions/spell-check' });
	assert.equal(manifest['local-command'].name, 'panini');
	assert.equal(manifest.workflows, undefined);
	assert.ok(existsSync(path.join(moduleRoot, manifest.actions['spell-check'] ?? '', 'action.yml')));
	const packageMetadata = JSON.parse(readFileSync(path.join(moduleRoot, 'package.json'), 'utf8')) as {
		bin?: Record<string, string>;
	};
	assert.ok(packageMetadata.bin?.[manifest['local-command'].name]);
});
