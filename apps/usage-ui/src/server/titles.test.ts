import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { attachTitles, createTitleSource } from './titles.ts';

const root = mkdtempSync(join(tmpdir(), 'usage-ui-titles-'));

before(() => {
	const projectA = join(root, 'D--some-project');
	mkdirSync(projectA, { recursive: true });
	writeFileSync(
		join(projectA, 'aaaa1111-0000-0000-0000-000000000000.jsonl'),
		`${JSON.stringify({ type: 'custom-title', customTitle: 'Fix the login bug', sessionId: 'aaaa1111-0000-0000-0000-000000000000' })}\n` +
			`${JSON.stringify({ type: 'mode', mode: 'normal' })}\n`,
	);
	writeFileSync(
		join(projectA, 'bbbb2222-0000-0000-0000-000000000000.jsonl'),
		`${JSON.stringify({ type: 'mode', mode: 'normal' })}\n`,
	);
	mkdirSync(join(projectA, 'nested'), { recursive: true });
	writeFileSync(
		join(projectA, 'nested', 'cccc3333-0000-0000-0000-000000000000.jsonl'),
		`${JSON.stringify({ type: 'custom-title', customTitle: '' })}\n`,
	);
	writeFileSync(join(projectA, 'ignored.txt'), 'not a transcript\n');
});

after(() => {
	rmSync(root, { recursive: true, force: true });
});

void test('extracts titles from transcript JSONL files, recursively', async () => {
	const titles = await createTitleSource(root)();
	assert.deepEqual(
		titles.get('aaaa1111-0000-0000-0000-000000000000'),
		'Fix the login bug',
	);
	assert.equal(titles.size, 1);
});

void test('a missing projects directory yields no titles and no error', async () => {
	const titles = await createTitleSource(join(root, 'does-not-exist'))();
	assert.equal(titles.size, 0);
});

void test('attaches titles by id suffix and leaves unmatched rows alone', () => {
	const map = new Map([['aaaa1111-0000-0000-0000-000000000000', 'Fix the login bug']]);
	const rows = attachTitles(
		[
			{ period: '2026/10/27/rollout-2026-10-27T15-32-08-x_01a17c46-0dad-78c1-9dc6-e52f990cfff7' },
			{ period: 'aaaa1111-0000-0000-0000-000000000000' },
			{ period: 'plain-session' },
		],
		map,
	);
	assert.equal(rows[0]?.title, undefined);
	assert.equal(rows[1]?.title, 'Fix the login bug');
	assert.equal(rows[2]?.title, undefined);
});

void test('suffix matching prefers the longest matching id', () => {
	const map = new Map([
		['0dad-78c1', 'short'],
		['01a17c46-0dad-78c1-9dc6-e52f990cfff7', 'full'],
	]);
	const rows = attachTitles(
		[{ period: 'rollout-x_01a17c46-0dad-78c1-9dc6-e52f990cfff7' }],
		map,
	);
	assert.equal(rows[0]?.title, 'full');
});
