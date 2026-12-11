import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { createUsageServer } from './app.ts';
import { createCliRunner } from './cli.ts';
import { createMagpieClient, resolveGatewayAddr } from './magpie.ts';
import { createTitleSource } from './titles.ts';
import { createTurnsSource } from './turns-endpoint.ts';

const host = '127.0.0.1';
const port = resolvePort();
const distDir = resolve(import.meta.dirname, '../../dist');
const staticDir = existsSync(distDir) ? distDir : undefined;
const projectsDir = resolveProjectsDir();

if (staticDir === undefined) {
	console.warn(
		`No built front end at ${distDir}. Run \`pnpm build\` for the full app; the API is still available.`,
	);
}

const gatewayAddr = await resolveGatewayAddr();
if (gatewayAddr === null) {
	console.warn('magpie gateway not found; the Turns tab will show transcript stats only.');
}

const { source: turnsSource, invalidate } = createTurnsSource({
	magpie: createMagpieClient(gatewayAddr),
	projectsDir,
});

const server = createUsageServer({
	runCli: createCliRunner(),
	staticDir,
	titles: createTitleSource(projectsDir),
	turns: turnsSource,
	invalidateTurns: invalidate,
});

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

function resolveProjectsDir(): string {
	const fromEnv = process.env.CLAUDE_PROJECTS_DIR;
	if (fromEnv !== undefined && fromEnv !== '') return fromEnv;
	return resolve(homedir(), '.claude', 'projects');
}
