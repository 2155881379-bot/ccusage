import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const CLI_ARGS = [
	'daily',
	'--sections',
	'daily,weekly,monthly,session',
	'--by-agent',
	'--json',
	'--offline',
];

export type UsageTotals = {
	totalCost?: number;
	totalTokens?: number;
};

export type UsagePayload = {
	daily: unknown[];
	weekly: unknown[];
	monthly: unknown[];
	session: unknown[];
	totals: UsageTotals;
};

export type CliRunner = () => Promise<string>;

export class CliError extends Error {
	readonly command: string;
	readonly stderrTail: string;

	constructor(message: string, command: string, stderrTail: string) {
		super(message);
		this.name = 'CliError';
		this.command = command;
		this.stderrTail = stderrTail;
	}
}

export function repoRootFromHere(): string {
	return resolve(import.meta.dirname, '../../../..');
}

export function findCliBinary(): string {
	const fromEnv = process.env.CCUSAGE_BIN;
	if (fromEnv !== undefined && fromEnv !== '') return fromEnv;
	const root = repoRootFromHere();
	const names = process.platform === 'win32' ? ['ccusage.exe'] : ['ccusage'];
	for (const profile of ['release', 'debug'] as const) {
		for (const name of names) {
			const candidate = join(root, 'rust', 'target', profile, name);
			if (existsSync(candidate)) return candidate;
		}
	}
	return 'ccusage';
}

export function parsePayload(stdout: string): UsagePayload {
	let data: unknown;
	try {
		data = JSON.parse(stdout);
	} catch {
		throw new Error('ccusage returned invalid JSON');
	}
	const record = data as Record<string, unknown> | null;
	if (
		record === null ||
		typeof record !== 'object' ||
		!Array.isArray(record.daily) ||
		!Array.isArray(record.weekly) ||
		!Array.isArray(record.monthly) ||
		!Array.isArray(record.session) ||
		typeof record.totals !== 'object' ||
		record.totals === null
	) {
		throw new Error('ccusage returned an unexpected payload');
	}
	return record as UsagePayload;
}

export function createCliRunner(
	options: { binary?: string; cwd?: string; timeoutMs?: number } = {},
): CliRunner {
	const binary = options.binary ?? findCliBinary();
	const cwd = options.cwd ?? repoRootFromHere();
	const timeoutMs = options.timeoutMs ?? 120_000;
	const command = [binary, ...CLI_ARGS].join(' ');

	return async () => {
		const child = spawn(binary, CLI_ARGS, { cwd, windowsHide: true });
		let stdout = '';
		let stderr = '';

		return await new Promise<string>((resolveRun, rejectRun) => {
			const timer = setTimeout(() => {
				child.kill();
				rejectRun(
					new CliError(
						`ccusage timed out after ${Math.round(timeoutMs / 1000)}s`,
						command,
						tail(stderr),
					),
				);
			}, timeoutMs);

			child.stdout.setEncoding('utf8');
			child.stderr.setEncoding('utf8');
			child.stdout.on('data', (chunk: string) => {
				stdout += chunk;
			});
			child.stderr.on('data', (chunk: string) => {
				stderr += chunk;
			});
			child.on('error', (error) => {
				clearTimeout(timer);
				rejectRun(new CliError(`could not start ccusage: ${error.message}`, command, ''));
			});
			child.on('close', (code) => {
				clearTimeout(timer);
				if (code !== 0) {
					rejectRun(
						new CliError(`ccusage exited with code ${code ?? 'unknown'}`, command, tail(stderr)),
					);
					return;
				}
				resolveRun(stdout);
			});
		});
	};
}

function tail(text: string, limit = 2000): string {
	return text.slice(-limit);
}
