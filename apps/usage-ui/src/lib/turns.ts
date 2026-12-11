/** Browser-side shape of `GET /api/turns` (server: src/server/turns-endpoint.ts). */
export type TurnRequestRow = {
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
};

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
	requests: TurnRequestRow[];
};

export type TurnsPayload = {
	source: 'magpie' | 'transcript';
	turns: TurnRow[];
};
