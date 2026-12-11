import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { CliError, parsePayload, type CliRunner, type UsagePayload } from './cli.ts';
import { attachTitles, type TitleSource } from './titles.ts';
import type { TurnsSource } from './turns-endpoint.ts';

export type UsageServerOptions = {
	runCli: CliRunner;
	staticDir?: string;
	titles?: TitleSource;
	turns?: TurnsSource;
	invalidateTurns?: () => void;
};

const CONTENT_TYPES: Record<string, string> = {
	'.css': 'text/css; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
};

export function createUsageServer({ runCli, staticDir, titles, turns, invalidateTurns }: UsageServerOptions): Server {
	let cached: UsagePayload | null = null;
	let inFlight: Promise<UsagePayload> | null = null;

	const load = (refresh: boolean): Promise<UsagePayload> => {
		if (refresh) {
			cached = null;
			invalidateTurns?.();
		}
		const current = cached;
		if (current !== null) return Promise.resolve(current);
		if (inFlight !== null) return inFlight;
		inFlight = (async () => {
			const payload = parsePayload(await runCli());
			cached = await withTitles(payload);
			return cached;
		})().finally(() => {
			inFlight = null;
		});
		return inFlight;
	};

	const withTitles = async (payload: UsagePayload): Promise<UsagePayload> => {
		if (titles === undefined) return payload;
		try {
			const map = await titles();
			return { ...payload, session: attachTitles(payload.session as { period: string }[], map) };
		} catch {
			return payload;
		}
	};

	return createServer((request, response) => {
		void handle(request, response).catch(() => {
			if (!response.headersSent) {
				sendJson(response, 500, { error: 'unexpected server error' });
			} else {
				response.end();
			}
		});
	});

	async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
		const url = new URL(request.url ?? '/', 'http://127.0.0.1');

		if (url.pathname === '/api/usage') {
			if (request.method !== 'GET' && request.method !== 'HEAD') {
				sendJson(response, 405, { error: 'method not allowed' });
				return;
			}
			const refresh = url.searchParams.get('refresh') === '1';
			try {
				const payload = await load(refresh);
				sendJson(response, 200, payload);
			} catch (cause) {
				if (cause instanceof CliError) {
					sendJson(response, 500, {
						error: cause.message,
						command: cause.command,
						stderrTail: cause.stderrTail,
					});
				} else {
					sendJson(response, 500, {
						error: cause instanceof Error ? cause.message : String(cause),
					});
				}
			}
			return;
		}

		if (url.pathname === '/api/turns') {
			if (request.method !== 'GET' && request.method !== 'HEAD') {
				sendJson(response, 405, { error: 'method not allowed' });
				return;
			}
			const sessionId = url.searchParams.get('session') ?? '';
			if (sessionId === '' || turns === undefined) {
				sendJson(response, 400, { error: 'missing session id' });
				return;
			}
			try {
				sendJson(response, 200, await turns(sessionId));
			} catch {
				// Turns are an enhancement; a failure degrades to an empty answer.
				sendJson(response, 200, { source: 'transcript', turns: [] });
			}
			return;
		}

		if (staticDir !== undefined && (request.method === 'GET' || request.method === 'HEAD')) {
			await serveStatic(request, response, url.pathname, staticDir);
			return;
		}

		sendJson(response, 404, { error: 'not found' });
	}

	async function serveStatic(
		request: IncomingMessage,
		response: ServerResponse,
		pathname: string,
		rootDir: string,
	): Promise<void> {
		const root = resolve(rootDir);
		const decoded = decodeURIComponent(pathname);
		const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
		const file = resolve(root, relative);

		if (file !== root && !file.startsWith(root + sep)) {
			sendJson(response, 403, { error: 'forbidden' });
			return;
		}

		const body = await readFileOrNull(file);
		if (body !== null) {
			sendFile(request, response, file, body);
			return;
		}

		if (extname(file) === '') {
			const fallback = await readFileOrNull(resolve(root, 'index.html'));
			if (fallback !== null) {
				sendFile(request, response, resolve(root, 'index.html'), fallback);
				return;
			}
		}

		sendJson(response, 404, { error: 'not found' });
	}

	function sendFile(
		request: IncomingMessage,
		response: ServerResponse,
		file: string,
		body: Buffer,
	): void {
		response.writeHead(200, {
			'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
			'cache-control': extname(file) === '.html' ? 'no-store' : 'public, max-age=3600',
		});
		response.end(request.method === 'HEAD' ? undefined : body);
	}

	function sendJson(response: ServerResponse, status: number, body: unknown): void {
		const text = JSON.stringify(body);
		response.writeHead(status, {
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'no-store',
			'content-length': Buffer.byteLength(text),
		});
		response.end(text);
	}
}

async function readFileOrNull(file: string): Promise<Buffer | null> {
	try {
		return await readFile(file);
	} catch {
		return null;
	}
}
