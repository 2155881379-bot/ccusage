import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { MagpieClient, MagpieRequestRow } from './magpie.ts';
import { createTurnsSource } from './turns-endpoint.ts';

const root = mkdtempSync(join(tmpdir(), 'usage-ui-turns-endpoint-'));
const sessionId = 'aaaa1111-0000-0000-0000-000000000000';

before(() => {
	const project = join(root, 'D--some-project');
	mkdirSync(project, { recursive: true });
	writeFileSync(
		join(project, `${sessionId}.jsonl`),
		`${JSON.stringify({ type: 'user', timestamp: '2026-12-01T10:01:00Z', isSidechain: false, message: { role: 'user', content: 'First question' } })}\n` +
			`${JSON.stringify({ type: 'assistant', timestamp: '2026-12-01T10:01:05Z', message: { role: 'assistant', model: 'claude-opus-5-5', usage: { input_tokens: 200, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens_details: { thinking_tokens: 5 } } } })}\n`,
	);
});

after(() => {
	rmSync(root, { recursive: true, force: true });
});

function request(at: string, cost: number): MagpieRequestRow {
	return {
		at,
		kind: null,
		model: 'glm-5.3-flash',
		served: 'glm-5.3-flash',
		inputTokens: 0,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheWriteTokens: 0,
		reasoningTokens: 0,
		effort: null,
		durationMs: null,
		timeToFirstTokenMs: null,
		status: 200,
		stop: null,
		provider: 'workbuddy',
		cost,
		credits: null,
		priced: true,
	};
}

function fakeMagpie(rows: MagpieRequestRow[], calls: { count: number } = { count: 0 }): MagpieClient {
	return {
		fetchRequests: async () => {
			calls.count += 1;
			return rows;
		},
	};
}

void test('joins magpie rows into turns and marks the source', async () => {
	const calls = { count: 0 };
	const { source } = createTurnsSource({
		magpie: fakeMagpie([request('2026-12-01T10:01:10Z', 0.01), request('2026-12-01T10:01:20Z', 0.02)], calls),
		projectsDir: root,
	});
	const payload = await source(sessionId);
	assert.equal(payload.source, 'magpie');
	assert.equal(payload.turns.length, 1);
	const turn = payload.turns[0];
	assert.equal(turn?.promptPreview, 'First question');
	assert.equal(turn?.cost, 0.03);
	assert.equal(turn?.requestCount, 2);
	assert.equal(turn?.requests.length, 2);
	assert.equal(turn?.requests[0]?.provider, 'workbuddy');
	assert.equal(turn?.inputTokens, 200);
});

void test('falls back to transcript source when magpie has no rows', async () => {
	const { source } = createTurnsSource({ magpie: fakeMagpie([]), projectsDir: root });
	const payload = await source(sessionId);
	assert.equal(payload.source, 'transcript');
	assert.equal(payload.turns.length, 1);
	assert.equal(payload.turns[0]?.cost, null);
	assert.equal(payload.turns[0]?.requestCount, 0);
	assert.equal(payload.turns[0]?.outputTokens, 20);
});

void test('caches per session and invalidates on refresh', async () => {
	const calls = { count: 0 };
	const { source, invalidate } = createTurnsSource({
		magpie: fakeMagpie([request('2026-12-01T10:01:10Z', 0.01)], calls),
		projectsDir: root,
	});
	await source(sessionId);
	await source(sessionId);
	assert.equal(calls.count, 1);
	invalidate();
	await source(sessionId);
	assert.equal(calls.count, 2);
});

void test('an unknown session id answers with an empty transcript payload', async () => {
	const { source } = createTurnsSource({ magpie: fakeMagpie([]), projectsDir: root });
	const payload = await source('no-such-session');
	assert.equal(payload.source, 'transcript');
	assert.equal(payload.turns.length, 0);
});
