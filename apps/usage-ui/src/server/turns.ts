import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { MagpieRequestRow } from './magpie.ts';

const TURN_SCAN_BYTES = 64 * 1024 * 1024;

/**
 * A Turn is one user message plus every Request it triggered (GLOSSARY).
 * A request joins the Turn opened by the latest boundary at or before the
 * request's timestamp; requests before the first boundary form a leading
 * unattributed Turn.
 */
export type Turn = {
	/** ISO timestamp of the opening user message; null for the unattributed lead turn. */
	openedAt: string | null;
	promptPreview: string | null;
	/** Assistant-line token totals from the transcript (fallback stats). */
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	cacheWriteTokens: number;
	reasoningTokens: number;
	models: string[];
	/** Magpie request rows joined into this turn. */
	requests: MagpieRequestRow[];
};

/**
 * Finds the transcript file for a session id under the projects directory
 * (same discovery rules as the title source: `projectsDir/**\/*.jsonl`, the
 * file name minus `.jsonl` is the session id).
 */
export async function findTranscript(projectsDir: string, sessionId: string): Promise<string | null> {
	const files = await listTranscripts(projectsDir);
	return files.find((file) => file.endsWith(`${sessionId}.jsonl`)) ?? null;
}

async function listTranscripts(root: string): Promise<string[]> {
	try {
		const entries = await readdir(root, { withFileTypes: true });
		const nested: Promise<string[]>[] = [];
		const direct: string[] = [];
		for (const entry of entries) {
			const path = join(root, entry.name);
			if (entry.isDirectory()) {
				nested.push(listTranscripts(path));
				continue;
			}
			if (entry.isFile() && entry.name.endsWith('.jsonl')) direct.push(path);
		}
		const children = await Promise.all(nested);
		return [...direct, ...children.flat()];
	} catch {
		return [];
	}
}

type Boundary = { at: string; promptPreview: string | null };

/**
 * Reads a transcript and returns, in order: user-message Turn boundaries
 * (a real prompt: string content, or a content array with text and no
 * tool_result) and per-assistant-line token stats aligned to those
 * boundaries. Missing or malformed data yields empty results, never a throw.
 */
export async function readTranscriptUsage(
	file: string,
): Promise<{ boundaries: Boundary[]; turns: Turn[] }> {
	return await new Promise((resolveRead) => {
		const boundaries: Boundary[] = [];
		const stats: { at: string; input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number; model: string | null }[] = [];
		const stream = createReadStream(file, { encoding: 'utf8' });
		let buffer = '';
		let bytes = 0;
		let failed = false;
		const finish = (): void => {
			stream.destroy();
			resolveRead({ boundaries, turns: buildFallbackTurns(boundaries, stats) });
		};
		stream.on('data', (chunk: string) => {
			buffer += chunk;
			bytes += chunk.length;
			let newlineAt = buffer.indexOf('\n');
			while (newlineAt !== -1) {
				consumeLine(buffer.slice(0, newlineAt), boundaries, stats);
				buffer = buffer.slice(newlineAt + 1);
				newlineAt = buffer.indexOf('\n');
			}
			if (bytes > TURN_SCAN_BYTES && !failed) {
				failed = true;
				finish();
			}
		});
		stream.on('end', () => {
			if (!failed) finish();
		});
		stream.on('error', () => {
			if (!failed) {
				failed = true;
				finish();
			}
		});
	});
}

function consumeLine(
	line: string,
	boundaries: Boundary[],
	stats: { at: string; input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number; model: string | null }[],
): void {
	// Cheap prefilter: `type` is not the first key in real transcript lines
	// (`{"parentUuid":...,"type":"user",...}`), so a startsWith check would
	// drop every real line.
	if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) return;
	let parsed: Record<string, unknown>;
	try {
		parsed = JSON.parse(line) as Record<string, unknown>;
	} catch {
		return;
	}
	if (parsed['type'] === 'user' && parsed['isSidechain'] !== true) {
		const message = parsed['message'] as { content?: unknown } | undefined;
		const at = parsed['timestamp'];
		if (message === undefined || typeof at !== 'string') return;
		if (isRealPrompt(message.content)) {
			boundaries.push({ at, promptPreview: promptPreviewOf(message.content) });
		}
		return;
	}
	if (parsed['type'] === 'assistant') {
		const message = parsed['message'] as { usage?: Record<string, unknown>; model?: unknown } | undefined;
		const at = parsed['timestamp'];
		if (message === undefined || typeof at !== 'string') return;
		const usage = message.usage;
		if (usage === undefined || typeof usage !== 'object') return;
		const u = usage as Record<string, unknown>;
		stats.push({
			at,
			input: readCount(u['input_tokens']),
			output: readCount(u['output_tokens']),
			cacheRead: readCount(u['cache_read_input_tokens']),
			cacheWrite: readCount(u['cache_creation_input_tokens']),
			reasoning: readCount((u['output_tokens_details'] as Record<string, unknown> | undefined)?.['thinking_tokens']),
			model: typeof message.model === 'string' && message.model !== '' ? message.model : null,
		});
	}
}

function isRealPrompt(content: unknown): boolean {
	if (typeof content === 'string') return content.trim() !== '';
	if (!Array.isArray(content)) return false;
	const blocks = content as { type?: unknown }[];
	const hasToolResult = blocks.some((block) => block?.['type'] === 'tool_result');
	const hasText = blocks.some((block) => block?.['type'] === 'text');
	return !hasToolResult && hasText;
}

function promptPreviewOf(content: unknown): string | null {
	if (typeof content === 'string') return content.slice(0, 120);
	if (!Array.isArray(content)) return null;
	for (const block of content as { type?: unknown; text?: unknown }[]) {
		if (block?.['type'] === 'text' && typeof block['text'] === 'string' && block['text'] !== '') {
			return block['text'].slice(0, 120);
		}
	}
	return null;
}

function readCount(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Fallback turns: transcript stats only, one Turn per user-message boundary. */
function buildFallbackTurns(
	boundaries: Boundary[],
	stats: { at: string; input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number; model: string | null }[],
): Turn[] {
	const turns: Turn[] = [];
	if (boundaries.length === 0) {
		if (stats.length > 0) {
			turns.push(emptyTurn(stats));
		}
		return turns;
	}
	// A lead turn collects stats before the first boundary (e.g. sidechain-free
	// transcripts whose first assistant line predates the first saved prompt).
	const lead: { at: string; input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number; model: string | null }[] = [];
	const perTurn: typeof stats[] = [];
	let currentIndex = -1;
	for (const entry of stats) {
		while (currentIndex + 1 < boundaries.length && entry.at >= boundaries[currentIndex + 1]!.at) {
			currentIndex += 1;
			perTurn[currentIndex] ??= [];
		}
		if (currentIndex === -1) lead.push(entry);
		else perTurn[currentIndex]!.push(entry);
	}
	if (lead.length > 0) turns.push(emptyTurn(lead));
	boundaries.forEach((boundary, index) => {
		turns.push({
			openedAt: boundary.at,
			promptPreview: boundary.promptPreview,
			...sumStats(perTurn[index] ?? []),
			requests: [],
		});
	});
	return turns;
}

function emptyTurn(entries: { at: string; input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number; model: string | null }[]): Turn {
	return {
		openedAt: entries[0]?.at ?? null,
		promptPreview: null,
		...sumStats(entries),
		requests: [],
	};
}

function sumStats(entries: { input: number; output: number; cacheRead: number; cacheWrite: number; reasoning: number; model: string | null }[]): Pick<Turn, 'inputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheWriteTokens' | 'reasoningTokens' | 'models'> {
	const models: string[] = [];
	for (const entry of entries) {
		if (entry.model !== null && !models.includes(entry.model)) models.push(entry.model);
	}
	return {
		inputTokens: entries.reduce((sum, entry) => sum + entry.input, 0),
		outputTokens: entries.reduce((sum, entry) => sum + entry.output, 0),
		cacheReadTokens: entries.reduce((sum, entry) => sum + entry.cacheRead, 0),
		cacheWriteTokens: entries.reduce((sum, entry) => sum + entry.cacheWrite, 0),
		reasoningTokens: entries.reduce((sum, entry) => sum + entry.reasoning, 0),
		models,
	};
}

/**
 * Joins magpie request rows into fallback turns by timestamp: each request
 * belongs to the latest Turn opened at or before the request's time; requests
 * before every boundary go to the leading unattributed Turn. Timestamps are
 * compared as instants: transcript times are UTC (Z) while magpie rows carry
 * a local offset (+08:00), so string comparison would misgroup them.
 */
export function joinRequests(turns: Turn[], requests: MagpieRequestRow[]): Turn[] {
	const sorted = [...turns].sort((a, b) => epochOf(a.openedAt) - epochOf(b.openedAt));
	const joined = sorted.map((turn) => ({ ...turn, requests: [] }));
	for (const request of requests) {
		const at = epochOf(request.at);
		let target: Turn | undefined;
		for (const turn of joined) {
			if (turn.openedAt !== null && epochOf(turn.openedAt) <= at) target = turn;
		}
		if (target === undefined) target = joined.find((turn) => turn.openedAt === null) ?? joined[0];
		if (target !== undefined) target.requests.push(request);
	}
	return joined.filter((turn) => turn.openedAt !== null || turn.requests.length > 0);
}

function epochOf(value: string | null): number {
	if (value === null) return Number.NEGATIVE_INFINITY;
	const parsed = Date.parse(value);
	return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

/** Aggregated per-turn totals for display: magpie rows win when present. */
export function turnTotals(turn: Turn): {
	cost: number | null;
	credits: number | null;
	requestCount: number;
} {
	const requestCount = turn.requests.length;
	if (requestCount === 0) return { cost: null, credits: null, requestCount: 0 };
	let cost = 0;
	let credits = 0;
	for (const request of turn.requests) {
		cost += request.cost ?? 0;
		credits += request.credits ?? 0;
	}
	return { cost, credits, requestCount };
}
