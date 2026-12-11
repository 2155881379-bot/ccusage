import { createServer } from 'vite';
import { createUsageServer } from '../src/server/app.ts';
import { createCliRunner } from '../src/server/cli.ts';

const host = '127.0.0.1';
const apiPort = Number(process.env.PORT ?? 4317);

const api = createUsageServer({ runCli: createCliRunner() });
await new Promise<void>((resolveListen) => api.listen(apiPort, host, resolveListen));

const vite = await createServer();
await vite.listen();
vite.printUrls();

console.log(`usage-ui API on http://${host}:${apiPort} (Vite proxies /api to it)`);

async function shutdown(): Promise<void> {
	await vite.close();
	await new Promise<void>((resolveClose) => api.close(() => resolveClose()));
	process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
