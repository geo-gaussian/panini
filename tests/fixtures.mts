import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

export function fixturePath(relativePath: string): string {
	return path.join(FIXTURES_ROOT, relativePath);
}

function copyTree(sourceDirectory: string, targetDirectory: string): void {
	mkdirSync(targetDirectory, { recursive: true });
	for (const entry of readdirSync(sourceDirectory, { withFileTypes: true })) {
		const source = path.join(sourceDirectory, entry.name);
		const target = path.join(targetDirectory, entry.name);
		if (entry.isDirectory()) copyTree(source, target);
		else copyFileSync(source, target);
	}
}

export function copyFixture(targetRoot: string, relativeDirectory: string): void {
	copyTree(fixturePath(relativeDirectory), targetRoot);
}

export function copyFixtureFile(targetRoot: string, relativeFile: string, targetRelativePath = relativeFile): void {
	const target = path.join(targetRoot, targetRelativePath);
	mkdirSync(path.dirname(target), { recursive: true });
	copyFileSync(fixturePath(relativeFile), target);
}

export async function withFixtureDirectory(
	relativeDirectory: string,
	run: (rootDir: string) => Promise<void> | void,
): Promise<void> {
	const rootDir = await mkdtemp(path.join(os.tmpdir(), 'panini-test-'));
	try {
		copyFixture(rootDir, relativeDirectory);
		await run(rootDir);
	} finally {
		await rm(rootDir, { recursive: true, force: true });
	}
}
