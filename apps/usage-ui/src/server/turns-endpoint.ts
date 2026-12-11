import type { MagpieClient } from './magpie.ts';
import { findTranscript, joinRequests, readTranscriptUsage, turnTotals } from './turns.ts';

export type TurnsSource = (sessionId: string) => Promise<TurnsPayload>;

export type TurnRow = {
	openedAt: string | null;
	promptPreview: string | null;
	cost: number | null;
	credits: number | null;
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	cacheWriteTokens: number;
	reasoningTokens: number;
	models: string[];
	requestCount: number;
	requests: {
		at: string;
		kind: string | null;
		model: string | null;
		served: string | null;
		provider: string | null;
		cost: number | null;
		durationMs: number | null;
		timeToFirstTokenMs: number | null;
		status: number | null;
		stop: string | null;
		effort: string | null;
	}[];
};

export type TurnsPayload = {
	source: 'magpie' | 'transcript';
	turns: TurnRow[];
};

const CACHE_LIMIT = 128;

/** Creates the per-session Turns loader and its cache invalidation handle. */
export function createTurnsSource(options: {
	magpie: MagpieClient;
	projectsDir: string;
}): { source: TurnsSource; invalidate: () => void } {
	const cache = new Map<string, TurnsPayload>();
	const source: TurnsSource = async (sessionId: string): Promise<TurnsPayload> => {
		const cached = cache.get(sessionId);
		if (cached !== undefined) {
			cache.delete(sessionId);
			cache.set(sessionId, cached);
			return cached;
		}
		const payload = await load(options, sessionId);
		if (cache.size >= CACHE_LIMIT) {
			const oldest = cache.keys().next().value;
			if (oldest !== undefined) cache.delete(oldest);
		}
		cache.set(sessionId, payload);
		return payload;
	};
	return { source, invalidate: () => cache.clear() };
}

async function load(
	options: { magpie: MagpieClient; projectsDir: string },
	sessionId: string,
): Promise<TurnsPayload> {
	const [requests, transcript] = await Promise.all([
		options.magpie.fetchRequests(sessionId),
		(async () => {
			const file = await findTranscript(options.projectsDir, sessionId);
			return file === null ? { boundaries: [], turns: [] } : readTranscriptUsage(file);
		})(),
	]);
	const joined = joinRequests(transcript.turns, requests);
	return {
		source: requests.length > 0 ? 'magpie' : 'transcript',
		turns: joined
			.filter((turn) => turn.openedAt !== null || turn.requests.length > 0)
			.map((turn) => {
				const totals = turnTotals(turn);
				return {
					openedAt: turn.openedAt,
					promptPreview: turn.promptPreview,
					cost: totals.cost,
					credits: totals.credits,
					inputTokens: turn.inputTokens,
					outputTokens: turn.outputTokens,
					cacheReadTokens: turn.cacheReadTokens,
					cacheWriteTokens: turn.cacheWriteTokens,
					reasoningTokens: turn.reasoningTokens,
					models: turn.models,
					requestCount: totals.requestCount,
					requests: turn.requests.map((request) => ({
						at: request.at,
						kind: request.kind,
						model: request.model,
						served: request.served,
						provider: request.provider,
						cost: request.cost,
						durationMs: request.durationMs,
						timeToFirstTokenMs: request.timeToFirstTokenMs,
						status: request.status,
						stop: request.stop,
						effort: request.effort,
					})),
				};
			}),
	};
}
