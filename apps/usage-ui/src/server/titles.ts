import { createReadStream } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

export type TitleSource = () => Promise<Map<string, string>>;

const TRANSCRIPT_SCAN_FILE_LIMIT = 4096;
const TRANSCRIPT_TAIL_BYTES = 512 * 1024;
const TITLE_LINE_PREFIX = '{"type":"custom-title"';

/**
 * Reads Claude Code transcripts under the projects directory and maps each
 * session id to its custom title. Titles are optional metadata, so any
 * failure to read a file is swallowed: the payload must never fail on this.
 *
 * A transcript accumulates a new `custom-title` line every time the session
 * is renamed, so the newest name is the LAST such line — near the end of the
 * file. We scan a tail window (covering the newest rename for every real
 * transcript) and keep the last match, rather than the first, which would be
 * stale after a rename.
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
		const stream = createReadStream(file, { encoding: 'utf8' });
		let buffer = '';
		let lastTitle: string | null = null;
		let done = false;
		const finish = (title: string | null): void => {
			if (done) return;
			done = true;
			stream.destroy();
			resolveRead(title);
		};
		stream.on('data', (chunk: string) => {
			buffer += chunk;
			// Keep only the last custom-title line seen so far. A rename appends a
			// new line; the newest name is therefore the last match in the file.
			let searchStart = 0;
			for (;;) {
				const at = buffer.indexOf(TITLE_LINE_PREFIX, searchStart);
				if (at === -1) break;
				const lineEnd = buffer.indexOf('\n', at);
				if (lineEnd === -1) break; // line incomplete; wait for more data
				lastTitle = buffer.slice(at, lineEnd);
				searchStart = lineEnd + 1;
			}
			// Bound memory on very large files: keep the tail in `buffer` so a title
			// straddling a chunk boundary is not lost, while never holding the whole
			// multi-MB transcript.
			if (buffer.length > TRANSCRIPT_TAIL_BYTES) {
				buffer = buffer.slice(buffer.length - TRANSCRIPT_TAIL_BYTES);
			}
		});
		stream.on('end', () => {
			if (lastTitle === null) return finish(null);
			try {
				const parsed = JSON.parse(lastTitle) as { customTitle?: unknown };
				finish(typeof parsed.customTitle === 'string' && parsed.customTitle !== '' ? parsed.customTitle : null);
			} catch {
				finish(null);
			}
		});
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
