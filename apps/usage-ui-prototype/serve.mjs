#!/usr/bin/env node
// PROTOTYPE — throwaway local server for the usage UI prototype.
// Reads local usage data by spawning the ccusage CLI and keeps it in memory.
// No usage data is written to disk or committed.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '../..');
const publicDir = join(here, 'public');
const port = Number(process.env.PORT ?? 4317);

const candidates = [
	process.env.CCUSAGE_BIN,
	join(repoRoot, 'rust/target/release/ccusage.exe'),
	join(repoRoot, 'rust/target/release/ccusage'),
	join(repoRoot, 'rust/target/debug/ccusage.exe'),
	join(repoRoot, 'rust/target/debug/ccusage'),
].filter(Boolean);

const cli = candidates.find((candidate) => existsSync(candidate)) ?? 'ccusage';
const cliArgs = [
	'daily',
	'--sections',
	'daily,weekly,monthly,session',
	'--by-agent',
	'--json',
	'--offline',
];

let cached = null;
let inflight = null;

function runCli() {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(cli, cliArgs, { cwd: repoRoot, windowsHide: true });
		let stdout = '';
		let stderr = '';
		const timer = setTimeout(() => {
			child.kill();
			reject(new Error('ccusage timed out after 120s'));
		}, 120_000);
		timer.unref();
		child.stdout.on('data', (chunk) => {
			stdout += chunk;
		});
		child.stderr.on('data', (chunk) => {
			stderr += chunk;
		});
		child.on('error', (error) => {
			clearTimeout(timer);
			reject(new Error(`could not start ${cli}: ${error.message}`));
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			if (code !== 0) {
				reject(new Error(`ccusage exited ${code}\n${stderr.slice(-2000)}`));
				return;
			}
			try {
				resolvePromise(JSON.parse(stdout));
			} catch (error) {
				reject(new Error(`ccusage returned invalid JSON: ${error.message}`));
			}
		});
	});
}

function load(force) {
	if (force) cached = null;
	if (cached) return Promise.resolve(cached);
	if (!inflight) {
		inflight = runCli()
			.then((data) => {
				cached = data;
				return data;
			})
			.finally(() => {
				inflight = null;
			});
	}
	return inflight;
}

const mime = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
};

const server = createServer(async (request, response) => {
	const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
	if (url.pathname === '/api/usage') {
		try {
			const data = await load(url.searchParams.get('refresh') === '1');
			response.writeHead(200, {
				'content-type': 'application/json; charset=utf-8',
				'cache-control': 'no-store',
			});
			response.end(JSON.stringify(data));
		} catch (error) {
			response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
			response.end(String(error?.message ?? error));
		}
		return;
	}
	const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
	const file = resolve(publicDir, `.${pathname}`);
	if (file !== publicDir && !file.startsWith(publicDir + sep)) {
		response.writeHead(403);
		response.end('forbidden');
		return;
	}
	try {
		const body = await readFile(file);
		response.writeHead(200, {
			'content-type': mime[extname(file)] ?? 'application/octet-stream',
			'cache-control': 'no-store',
		});
		response.end(body);
	} catch {
		response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
		response.end('not found');
	}
});

server.listen(port, '127.0.0.1', () => {
	console.log(`\n  ccusage UI prototype → http://127.0.0.1:${port}`);
	console.log(`  data source: ${cli}`);
	console.log('  switch variants with the bottom bar or ?variant=A|B|C\n');
});
