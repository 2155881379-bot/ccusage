import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createUsageServer } from './app.ts';
import { CliError, type CliRunner } from './cli.ts';

const PAYLOAD = JSON.stringify({
	daily: [{ period: '2026-01-01', totalCost: 1 }],
	weekly: [{ period: '2025-12-29', totalCost: 1 }],
	monthly: [{ period: '2026-01', totalCost: 1 }],
	session: [{ period: 'session-1', totalCost: 1 }],
	totals: { totalCost: 1, totalTokens: 10 },
});

async function withServer(
	runCli: CliRunner,
	run: (base: string) => Promise<void>,
): Promise<void> {
	const server = createUsageServer({ runCli });
	await new Promise<void>((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
	const address = server.address() as AddressInfo;
	try {
		await run(`http://127.0.0.1:${address.port}`);
	} finally {
		await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
	}
}

void test('serves the parsed usage payload', async () => {
	let calls = 0;
	await withServer(
		async () => {
			calls += 1;
			return PAYLOAD;
		},
		async (base) => {
			const response = await fetch(`${base}/api/usage`);
			assert.equal(response.status, 200);
			const body = (await response.json()) as { totals: { totalCost: number } };
			assert.equal(body.totals.totalCost, 1);
			assert.equal(calls, 1);
		},
	);
});

void test('caches the payload until a refresh is requested', async () => {
	let calls = 0;
	await withServer(
		async () => {
			calls += 1;
			return PAYLOAD;
		},
		async (base) => {
			await fetch(`${base}/api/usage`);
			await fetch(`${base}/api/usage`);
			assert.equal(calls, 1);
			await fetch(`${base}/api/usage?refresh=1`);
			assert.equal(calls, 2);
		},
	);
});

void test('concurrent requests share one CLI run', async () => {
	let calls = 0;
	let release: (() => void) | undefined;
	const gate = new Promise<void>((resolveGate) => {
		release = resolveGate;
	});
	const runCli = async (): Promise<string> => {
		calls += 1;
		await gate;
		return PAYLOAD;
	};
	await withServer(runCli, async (base) => {
		const first = fetch(`${base}/api/usage`);
		const second = fetch(`${base}/api/usage`);
		await new Promise((resolveWait) => setTimeout(resolveWait, 50));
		assert.equal(calls, 1);
		release?.();
		const responses = await Promise.all([first, second]);
		assert.deepEqual(
			responses.map((response) => response.status),
			[200, 200],
		);
	});
});

void test('surfaces a CLI failure with command and stderr tail', async () => {
	const runCli: CliRunner = async () => {
		throw new CliError('ccusage exited with code 1', 'ccusage daily --json', 'boom: bad log');
	};
	await withServer(runCli, async (base) => {
		const response = await fetch(`${base}/api/usage`);
		assert.equal(response.status, 500);
		const body = (await response.json()) as {
			error: string;
			command: string;
			stderrTail: string;
		};
		assert.equal(body.error, 'ccusage exited with code 1');
		assert.equal(body.command, 'ccusage daily --json');
		assert.equal(body.stderrTail, 'boom: bad log');
	});
});

void test('rejects output that is not JSON', async () => {
	await withServer(
		async () => 'not json',
		async (base) => {
			const response = await fetch(`${base}/api/usage`);
			assert.equal(response.status, 500);
			const body = (await response.json()) as { error: string };
			assert.match(body.error, /invalid JSON/);
		},
	);
});
