import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export type MagpieRequestRow = {
	at: string;
	kind: string | null;
	model: string | null;
	served: string | null;
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	cacheWriteTokens: number;
	reasoningTokens: number;
	effort: string | null;
	durationMs: number | null;
	timeToFirstTokenMs: number | null;
	status: number | null;
	stop: string | null;
	provider: string | null;
	cost: number | null;
	credits: number | null;
	priced: boolean;
};

export type MagpieClient = {
	fetchRequests: (sessionId: string) => Promise<MagpieRequestRow[]>;
};

const REQUEST_TIMEOUT_MS = 3_000;
const DEFAULT_GATEWAY_ADDR = '127.0.0.1:3425';

/**
 * Resolves the magpie gateway address: the MAGPIE_GATEWAY env var wins,
 * then ~/.config/magpie/gateway.json's `addr`. Returns null when magpie is
 * not installed or its config is unreadable — magpie is an enhancement, so
 * absence is a normal state, not an error.
 */
export async function resolveGatewayAddr(
	gatewayConfigPath?: string,
): Promise<string | null> {
	const override = process.env['MAGPIE_GATEWAY'];
	if (override !== undefined && override !== '') return normalizeAddr(override);
	const path = gatewayConfigPath ?? join(homedir(), '.config', 'magpie', 'gateway.json');
	try {
		const parsed = JSON.parse(await readFile(path, 'utf8')) as { addr?: unknown };
		if (typeof parsed.addr === 'string' && parsed.addr !== '') return normalizeAddr(parsed.addr);
	} catch {
		return null;
	}
	return null;
}

function normalizeAddr(addr: string): string {
	return addr.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

/** Creates a client for the magpie gateway's per-request usage API. */
export function createMagpieClient(addr: string | null): MagpieClient {
	return {
		fetchRequests: async (sessionId: string): Promise<MagpieRequestRow[]> => {
			if (addr === null) return [];
			const url = `http://${addr}/v1/magpie/usage/requests?session=${encodeURIComponent(sessionId)}`;
			const response = await fetchWithTimeout(url);
			if (response === null || !response.ok) return [];
			return parseRows(await response.text());
		},
	};
}

async function fetchWithTimeout(url: string): Promise<Response | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
	try {
		return await fetch(url, { signal: controller.signal });
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

type RawRow = Record<string, unknown>;

function parseRows(text: string): MagpieRequestRow[] {
	let parsed: { rows?: unknown };
	try {
		parsed = JSON.parse(text) as { rows?: unknown };
	} catch {
		return [];
	}
	if (!Array.isArray(parsed.rows)) return [];
	return parsed.rows
		.filter((row): row is RawRow => row !== null && typeof row === 'object' && !Array.isArray(row))
		.map(parseRow)
		.filter((row): row is MagpieRequestRow => row !== null);
}

function parseRow(row: RawRow): MagpieRequestRow | null {
	const at = row['t'];
	if (typeof at !== 'string' || at === '') return null;
	return {
		at,
		kind: readString(row['kind']),
		model: readString(row['model']),
		served: readString(row['served']),
		inputTokens: readNumber(row['in']),
		outputTokens: readNumber(row['out']),
		cacheReadTokens: readNumber(row['cache_read']),
		cacheWriteTokens: readNumber(row['cache_write']),
		reasoningTokens: readNumber(row['reasoning']),
		effort: readString(row['effort']),
		durationMs: readNumberOrNull(row['ms']),
		timeToFirstTokenMs: readNumberOrNull(row['ttft_ms']),
		status: readNumberOrNull(row['status']),
		stop: readString(row['stop']),
		provider: readString(row['provider']),
		cost: readNumberOrNull(row['cost']),
		credits: readNumberOrNull(row['credits']),
		priced: row['priced'] === true,
	};
}

function readString(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null;
}

function readNumber(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readNumberOrNull(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
