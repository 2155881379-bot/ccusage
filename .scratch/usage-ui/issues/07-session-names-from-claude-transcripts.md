# 07: Session names from Claude transcripts

**What to build:**

The Sessions view shows a readable name where one exists instead of only a
shortened session id. The usage-ui server enriches the payload after the CLI
run: it scans `~/.claude/projects/**/*.jsonl` (path configurable with
`CLAUDE_PROJECTS_DIR`), reads the first `custom-title` line of each transcript,
and maps each transcript's `sessionId` to that title. Session ids are matched by
suffix, because a Codex-style `period` embeds the session id as its last path
segment. Sessions without a match keep the shortened id.

The scan is read-only, bounded (one pass, small files only), never blocks the
CLI payload on failure, and the API shape stays additive:
each `session` row may gain an optional `title` string.

**Blocked by:** #06

**Status:** ready-for-agent

- [ ] The server extracts `sessionId`/`custom-title` pairs from Claude transcript JSONL files
- [ ] Titles attach to session rows by id suffix match; unmatched rows keep the short id
- [ ] A missing, unreadable, or empty projects directory yields no titles and no error
- [ ] `CLAUDE_PROJECTS_DIR` overrides the scan root; the scan is read-only and never fails the payload
- [ ] The Sessions table and drawer show the title when present, falling back to the shortened id
- [ ] Derivation and server tests cover extraction, suffix matching, fallback, and non-blocking failure
- [ ] Typecheck, lint, tests, and the production build pass
