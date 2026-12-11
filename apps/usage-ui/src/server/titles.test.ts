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

void test('uses the newest custom title when a session was renamed', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'usage-ui-rename-'));
	try {
		const sessionId = 'dddd4444-0000-0000-0000-000000000000';
		const oldTitle = JSON.stringify({ type: 'custom-title', customTitle: 'Old name', sessionId });
		const newTitle = JSON.stringify({ type: 'custom-title', customTitle: 'New name', sessionId });
		const padding = JSON.stringify({ type: 'mode', mode: 'normal' });
		writeFileSync(join(dir, `${sessionId}.jsonl`), `${oldTitle}\n${padding}\n${padding}\n${newTitle}\n`);
		const titles = await createTitleSource(dir)();
		assert.equal(titles.get(sessionId), 'New name');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

void test('reads the newest title from a long transcript via its tail', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'usage-ui-tail-'));
	try {
		const sessionId = 'eeee5555-0000-0000-0000-000000000000';
		const oldTitle = JSON.stringify({ type: 'custom-title', customTitle: 'Old name', sessionId });
		const newTitle = JSON.stringify({ type: 'custom-title', customTitle: 'New name', sessionId });
		// ~640KB of padding lines pushes the old title well past any head scan window,
		// while the new title sits at the end of the file (the rename case).
		// Each line is >2KB, so 320 lines comfortably exceed TRANSCRIPT_SCAN_BYTES (256KB).
		const paddingLine = JSON.stringify({ type: 'user', content: 'x'.repeat(2048) });
		const lines = [oldTitle];
		for (let i = 0; i < 320; i++) lines.push(paddingLine);
		lines.push(newTitle);
		writeFileSync(join(dir, `${sessionId}.jsonl`), `${lines.join('\n')}\n`);
		const titles = await createTitleSource(dir)();
		assert.equal(titles.get(sessionId), 'New name');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
