import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { joinRequests, readTranscriptUsage, turnTotals, type Turn } from './turns.ts';
import type { MagpieRequestRow } from './magpie.ts';

const root = mkdtempSync(join(tmpdir(), 'usage-ui-turns-'));
const sessionId = 'aaaa1111-0000-0000-0000-000000000000';

const prompt = (text: string, at: string): string =>
	JSON.stringify({ type: 'user', timestamp: at, isSidechain: false, message: { role: 'user', content: text } }) + '\n';
const toolResult = (at: string): string =>
	JSON.stringify({ type: 'user', timestamp: at, isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } }) + '\n';
const sidechain = (at: string): string =>
	JSON.stringify({ type: 'user', timestamp: at, isSidechain: true, message: { role: 'user', content: 'side prompt' } }) + '\n';
const assistant = (at: string, usage: Record<string, unknown>, model = 'claude-opus-5-5'): string =>
	JSON.stringify({ type: 'assistant', timestamp: at, message: { role: 'assistant', model, usage } }) + '\n';
const usage = (input: number, output: number, cacheRead = 0, cacheWrite = 0, reasoning = 0): Record<string, unknown> => ({
	input_tokens: input,
	output_tokens: output,
	cache_read_input_tokens: cacheRead,
	cache_creation_input_tokens: cacheWrite,
	output_tokens_details: { thinking_tokens: reasoning },
});

before(() => {
	const project = join(root, 'D--some-project');
	mkdirSync(project, { recursive: true });
	writeFileSync(
		join(project, `${sessionId}.jsonl`),
		assistant('2026-12-01T10:00:00Z', usage(100, 10)) +
			sidechain('2026-12-01T10:00:01Z') +
			prompt('First question', '2026-12-01T10:01:00Z') +
			assistant('2026-12-01T10:01:05Z', usage(200, 20, 500, 0, 5)) +
			toolResult('2026-12-01T10:01:06Z') +
			assistant('2026-12-01T10:01:07Z', usage(210, 22), 'claude-haiku-5-5') +
			prompt('Second question', '2026-12-01T10:05:00Z') +
			assistant('2026-12-01T10:05:04Z', usage(300, 30)),
	);
	writeFileSync(
		join(project, 'bbbb2222-0000-0000-0000-000000000000.jsonl'),
		`${JSON.stringify({ type: 'mode', mode: 'normal' })}\n` +
			'not json at all\n' +
			assistant('2026-12-01T11:00:00Z', usage(50, 5)),
	);
});

after(() => {
	rmSync(root, { recursive: true, force: true });
});

function request(at: string, overrides: Partial<MagpieRequestRow> = {}): MagpieRequestRow {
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
		provider: null,
		cost: 0.01,
		credits: null,
		priced: true,
		...overrides,
	};
}

void test('extracts prompt boundaries, skipping tool results and sidechains', async () => {
	const { boundaries, turns } = await readTranscriptUsage(join(root, 'D--some-project', `${sessionId}.jsonl`));
	assert.equal(boundaries.length, 2);
	assert.equal(boundaries[0]?.at, '2026-12-01T10:01:00Z');
	assert.equal(boundaries[0]?.promptPreview, 'First question');
	assert.equal(boundaries[1]?.promptPreview, 'Second question');
	assert.equal(turns.length, 3); // unattributed lead + two prompt turns
	assert.equal(turns[0]?.openedAt, '2026-12-01T10:00:00Z'); // lead: assistant before first prompt
	assert.equal(turns[1]?.promptPreview, 'First question');
});

void test('fallback turns sum transcript stats per boundary', async () => {
	const { turns } = await readTranscriptUsage(join(root, 'D--some-project', `${sessionId}.jsonl`));
	const first = turns[1];
	assert.equal(first?.inputTokens, 410); // 200 + 210
	assert.equal(first?.outputTokens, 42); // 20 + 22
	assert.equal(first?.cacheReadTokens, 500);
	assert.equal(first?.reasoningTokens, 5);
	assert.deepEqual(first?.models, ['claude-opus-5-5', 'claude-haiku-5-5']);
	const second = turns[2];
	assert.equal(second?.inputTokens, 300);
	assert.equal(second?.cacheReadTokens, 0);
});

void test('malformed and sparse transcripts never throw', async () => {
	const { boundaries, turns } = await readTranscriptUsage(join(root, 'D--some-project', 'bbbb2222-0000-0000-0000-000000000000.jsonl'));
	assert.equal(boundaries.length, 0);
	assert.equal(turns.length, 1); // one unattributed turn holding the stats
	assert.equal(turns[0]?.inputTokens, 50);
});

void test('joins magpie requests into turns by boundary timestamps', () => {
	const { turns } = {
		turns: [
			{ openedAt: null, promptPreview: null, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, models: [], requests: [] },
			{ openedAt: '2026-12-01T10:01:00Z', promptPreview: 'First question', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, models: [], requests: [] },
			{ openedAt: '2026-12-01T10:05:00Z', promptPreview: 'Second question', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, models: [], requests: [] },
		] as Turn[],
	};
	const joined = joinRequests(turns, [
		request('2026-12-01T10:00:30Z'), // before first boundary -> unattributed lead
		request('2026-12-01T10:01:10Z'),
		request('2026-12-01T10:01:20Z', { cost: 0.02 }),
		request('2026-12-01T10:05:30Z'),
	]);
	assert.equal(joined.length, 3);
	assert.equal(joined[0]?.openedAt, null);
	assert.equal(joined[0]?.requests.length, 1);
	assert.equal(joined[1]?.requests.length, 2);
	assert.equal(joined[2]?.requests.length, 1);
});

void test('joins across timezones: magpie offset times compare as instants', () => {
	const turns: Turn[] = [
		{ openedAt: '2026-12-01T10:01:00Z', promptPreview: 'First question', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, models: [], requests: [] },
		{ openedAt: '2026-12-01T10:05:00Z', promptPreview: 'Second question', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0, models: [], requests: [] },
	];
	// 18:31+08:00 == 10:31Z, after the 10:05Z boundary -> second turn.
	// 18:04:59+08:00 == 10:04:59Z, between the boundaries -> first turn.
	// String comparison would put both "+08:00" strings after both "Z" strings,
	// sending 10:04:59Z's request to the second turn.
	const joined = joinRequests(turns, [
		request('2026-12-01T18:31:00+08:00'),
		request('2026-12-01T18:04:59+08:00'),
	]);
	assert.equal(joined[0]?.requests.length, 1);
	assert.equal(joined[1]?.requests.length, 1);
});

void test('turnTotals sums magpie cost and counts requests', () => {
	const turn: Turn = {
		openedAt: '2026-12-01T10:01:00Z',
		promptPreview: 'First question',
		inputTokens: 0,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheWriteTokens: 0,
		reasoningTokens: 0,
		models: [],
		requests: [request('2026-12-01T10:01:10Z', { cost: 0.01, credits: 0.5 }), request('2026-12-01T10:01:20Z', { cost: 0.02 })],
	};
	const totals = turnTotals(turn);
	assert.equal(totals.cost, 0.03);
	assert.equal(totals.credits, 0.5);
	assert.equal(totals.requestCount, 2);
	const empty = turnTotals({ ...turn, requests: [] });
	assert.equal(empty.cost, null);
	assert.equal(empty.requestCount, 0);
});
