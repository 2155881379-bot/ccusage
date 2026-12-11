# 09: Turn grouping from transcript boundaries

**What to build:**

The server component that turns raw data into **Turns** (per GLOSSARY: one
user message plus every Request it triggered). For a given session id it scans
the matching Claude transcript under the projects dir (`CLAUDE_PROJECTS_DIR`,
same discovery as titles) and collects user-message timestamps as Turn
boundaries. It also extracts per-`assistant`-line token stats (input, cache
read, cache write, output, thinking, model, timestamp) for the fallback view.
Grouping takes an ordered list of boundaries plus magpie request rows: each
request joins the Turn whose boundary is the latest one at or before the
request's timestamp; requests before the first boundary (e.g. magpie
`kind`-tagged auto checks) form a leading unattributed Turn. Rows keep their
`kind` so the UI can badge non-conversation calls. A missing transcript or a
session id with no boundaries yields an empty turn list, never an error.

**Blocked by:** nothing (runs parallel to #08; #10 consumes both)

**Status:** ready-for-agent

- [ ] Scans a session's transcript for user-message timestamps (bounded, read-only, reuses the projects-dir discovery)
- [ ] Extracts per-assistant-line token stats for the transcript-only fallback
- [ ] Groups magpie request rows into turns by boundary timestamps; pre-boundary rows form a leading unattributed turn
- [ ] Missing transcript / no boundaries / malformed lines yield empty or partial results, never a throw
- [ ] Unit tests cover boundary extraction, grouping, the unattributed lead turn, and graceful absence
- [ ] Typecheck, lint, tests, and the production build pass
