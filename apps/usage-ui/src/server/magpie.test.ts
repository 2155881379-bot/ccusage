import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createMagpieClient, resolveGatewayAddr } from './magpie.ts';

void test('resolves the gateway addr from the config file', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'usage-ui-magpie-'));
	try {
		const path = join(dir, 'gateway.json');
		writeFileSync(path, JSON.stringify({ addr: '127.0.0.1:9999' }));
		assert.equal(await resolveGatewayAddr(path), '127.0.0.1:9999');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

void test('a missing or malformed config yields no gateway', async () => {
	assert.equal(await resolveGatewayAddr(join(tmpdir(), 'does-not-exist.json')), null);
	const dir = mkdtempSync(join(tmpdir(), 'usage-ui-magpie-'));
	try {
		const path = join(dir, 'gateway.json');
		writeFileSync(path, 'not json');
		assert.equal(await resolveGatewayAddr(path), null);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

void test('MAGPIE_GATEWAY overrides the config file', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'usage-ui-magpie-'));
	const previous = process.env['MAGPIE_GATEWAY'];
	try {
		const path = join(dir, 'gateway.json');
		writeFileSync(path, JSON.stringify({ addr: '127.0.0.1:1111' }));
		process.env['MAGPIE_GATEWAY'] = 'localhost:2222';
		assert.equal(await resolveGatewayAddr(path), 'localhost:2222');
		process.env['MAGPIE_GATEWAY'] = 'http://localhost:2223/';
		assert.equal(await resolveGatewayAddr(path), 'localhost:2223');
	} finally {
		if (previous === undefined) delete process.env['MAGPIE_GATEWAY'];
		else process.env['MAGPIE_GATEWAY'] = previous;
		rmSync(dir, { recursive: true, force: true });
	}
});

const servers: Server[] = [];

function listen(handler: (request: IncomingMessage, response: ServerResponse) => void): Promise<string> {
	return new Promise((resolveListen) => {
		const server = createServer(handler);
		server.listen(0, '127.0.0.1', () => {
			servers.push(server);
			resolveListen(`127.0.0.1:${(server.address() as AddressInfo).port}`);
		});
	});
}

after(async () => {
	await Promise.all(
		servers.map(
			(server) =>
				new Promise<void>((resolveClose) => {
					server.close(() => resolveClose());
				}),
		),
	);
});

const ROW = {
	t: '2026-12-11T20:55:06.783+08:00',
	kind: 'auto_mode_check_inferred',
	model: 'glm-5.3-flash',
	served: 'glm-5.3-flash',
	in: 681,
	out: 51,
	cache_read: 59840,
	cache_write: 0,
	reasoning: 43,
	effort: 'low',
	ms: 3235,
	ttft_ms: 2494,
	status: 200,
	stop: 'tool_calls',
	provider: 'workbuddy',
	cost: 0.002158,
	credits: 0.34,
	priced: true,
	extra_unknown_field: 'ignored',
};

void test('fetches and parses request rows for a session', async () => {
	const addr = await listen((request, response) => {
		const url = new URL(request.url ?? '/', 'http://x');
		assert.match(url.pathname, /\/v1\/magpie\/usage\/requests$/);
		assert.equal(url.searchParams.get('session'), 'sess-1');
		response.writeHead(200, { 'content-type': 'application/json' });
		response.end(JSON.stringify({ rows: [ROW, { broken: 'row without t' }] }));
	});
	const client = createMagpieClient(addr);
	const rows = await client.fetchRequests('sess-1');
	assert.equal(rows.length, 1);
	const row = rows[0];
	assert.equal(row?.at, '2026-12-11T20:55:06.783+08:00');
	assert.equal(row?.kind, 'auto_mode_check_inferred');
	assert.equal(row?.inputTokens, 681);
	assert.equal(row?.outputTokens, 51);
	assert.equal(row?.cacheReadTokens, 59840);
	assert.equal(row?.reasoningTokens, 43);
	assert.equal(row?.durationMs, 3235);
	assert.equal(row?.timeToFirstTokenMs, 2494);
	assert.equal(row?.status, 200);
	assert.equal(row?.stop, 'tool_calls');
	assert.equal(row?.provider, 'workbuddy');
	assert.equal(row?.cost, 0.002158);
	assert.equal(row?.credits, 0.34);
	assert.equal(row?.priced, true);
});

void test('a gateway error, timeout, or bad JSON yields empty rows, not a throw', async () => {
	const failing = await listen((_request, response) => {
		response.writeHead(500, { 'content-type': 'application/json' });
		response.end('{"error":"boom"}');
	});
	assert.deepEqual(await createMagpieClient(failing).fetchRequests('sess-1'), []);

	const badJson = await listen((_request, response) => {
		response.writeHead(200, { 'content-type': 'application/json' });
		response.end('not json');
	});
	assert.deepEqual(await createMagpieClient(badJson).fetchRequests('sess-1'), []);

	// No gateway at all: immediate empty result without touching the network.
	assert.deepEqual(await createMagpieClient(null).fetchRequests('sess-1'), []);

	// A hanging server exercises the timeout path.
	const hanging = await listen((_request, response) => {
		// Never respond; the client aborts after its 3s timeout.
		void response;
	});
	const started = Date.now();
	assert.deepEqual(await createMagpieClient(hanging).fetchRequests('sess-1'), []);
	assert.ok(Date.now() - started < 10_000, 'timeout path should return in seconds');
});
