import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

export type TitleSource = () => Promise<Map<string, string>>;

const TRANSCRIPT_SCAN_FILE_LIMIT = 4096;
const TRANSCRIPT_SCAN_BYTES = 256 * 1024;

/**
 * Reads Claude Code transcripts under the projects directory and maps each
 * session id to its custom title. Titles are optional metadata, so any
 * failure to read a file is swallowed: the payload must never fail on this.
 */
export function createTitleSource(projectsDir: string): TitleSource {
	return async () => {
		const titles = new Map<string, string>();
		const files = await listTranscripts(projectsDir);
		const bounded = files.slice(0, TRANSCRIPT_SCAN_FILE_LIMIT);
		await Promise.all(bounded.map(async (transcript) => {
			const title = await readCustomTitle(transcript.file);
			if (title !== null) titles.set(transcript.sessionId, title);
		}));
		return titles;
	};
}

type Transcript = { file: string; sessionId: string };

async function listTranscripts(root: string): Promise<Transcript[]> {
	try {
		const entries = await readdir(root, { withFileTypes: true });
		const nested: Promise<Transcript[]>[] = [];
		const direct: Transcript[] = [];
		for (const entry of entries) {
			const path = join(root, entry.name);
			if (entry.isDirectory()) {
				nested.push(listTranscripts(path));
				continue;
			}
			if (entry.isFile() && entry.name.endsWith('.jsonl')) {
				direct.push({ file: path, sessionId: entry.name.slice(0, -'.jsonl'.length) });
			}
		}
		const children = await Promise.all(nested);
		return [...direct, ...children.flat()];
	} catch {
		return [];
	}
}

async function readCustomTitle(file: string): Promise<string | null> {
	return await new Promise<string | null>((resolveRead) => {
		const stream = createReadStream(file, { encoding: 'utf8', end: TRANSCRIPT_SCAN_BYTES });
		let buffer = '';
		let done = false;
		const finish = (title: string | null): void => {
			if (done) return;
			done = true;
			stream.close();
			resolveRead(title);
		};
		stream.on('data', (chunk: string) => {
			buffer += chunk;
			const line = buffer.split('\n').find((candidate) => candidate.startsWith('{"type":"custom-title"'));
			if (line !== undefined) {
				try {
					const parsed = JSON.parse(line) as { customTitle?: unknown };
					finish(typeof parsed.customTitle === 'string' && parsed.customTitle !== '' ? parsed.customTitle : null);
				} catch {
					finish(null);
				}
				return;
			}
			if (buffer.length > TRANSCRIPT_SCAN_BYTES) finish(null);
		});
		stream.on('end', () => finish(null));
		stream.on('error', () => finish(null));
	});
}

/** Attaches titles to session periods by matching the trailing session id. */
export function attachTitles(
	sessions: { period: string }[],
	titles: Map<string, string>,
): (typeof sessions[number] & { title?: string })[] {
	return sessions.map((session) => {
		for (const [sessionId, title] of titles) {
			if (session.period.endsWith(sessionId)) return { ...session, title };
		}
		return session;
	});
}
