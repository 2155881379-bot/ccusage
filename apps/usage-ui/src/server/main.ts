import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createUsageServer } from './app.ts';
import { createCliRunner } from './cli.ts';

const host = '127.0.0.1';
const port = resolvePort();
const distDir = resolve(import.meta.dirname, '../../dist');
const staticDir = existsSync(distDir) ? distDir : undefined;

if (staticDir === undefined) {
	console.warn(
		`No built front end at ${distDir}. Run \`pnpm build\` for the full app; the API is still available.`,
	);
}

const server = createUsageServer({ runCli: createCliRunner(), staticDir });

server.listen(port, host, () => {
	console.log(`usage-ui listening on http://${host}:${port}`);
});

process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));

function resolvePort(): number {
	const flagIndex = process.argv.indexOf('--port');
	if (flagIndex !== -1) {
		const flagValue = Number(process.argv[flagIndex + 1]);
		if (Number.isInteger(flagValue) && flagValue > 0) return flagValue;
	}
	const fromEnv = Number(process.env.PORT);
	if (Number.isInteger(fromEnv) && fromEnv > 0) return fromEnv;
	return 4317;
}
