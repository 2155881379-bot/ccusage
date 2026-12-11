# Build Spec: Session Turns — per-turn usage inside the session drawer

**Status:** ready-for-agent
**Source:** grilling session of 2026-12-11; all decisions settled (Q1–Q13). Terms **Turn** and **Request** are fixed in `GLOSSARY.md`.

## Problem Statement

The Sessions drawer shows one Session's aggregate Cost and Model breakdown. A user cannot answer "what did each of my exchanges in this conversation cost?" — the per-conversation granularity stops at the Session. The data for it exists in two local places, but neither is surfaced:

1. **magpie** (the local model-routing gateway, `127.0.0.1:3425`) records every API call with computed Cost, provider routing, latency, and status. Its rows carry the Claude session id (`/v1/magpie/usage/requests?session=<id>`), so they can be joined to a Session without any guessing.
2. **Claude transcript JSONL** carries per-`assistant`-line token counts (input / cache read / cache write / output / thinking), model, effort, stop reason, and timestamp — always available, but without Cost or latency.

## Solution

The Session drawer gains a **Turns tab**. Opening it (first click) loads, for that one Session: magpie's request rows for the session id, plus the transcript's user-message boundaries for the same session id. Requests are grouped into **Turns** — one user message plus every Request it triggered — and rendered as a table: one row per Turn, click to expand the per-Request detail. When magpie has no data for the session (gateway down, never routed, or older than magpie's history), the same table falls back to transcript-only tokens with an em-dash Cost column and a short note stating the data source.

## Grilled decisions

| # | Decision |
| --- | --- |
| Q1 | Data source: magpie first, transcript fallback, source labeled in the UI. |
| Q2 | Turn boundary: a transcript user message opens a Turn; every Request between it and the next user message belongs to it. |
| Q3 | Gateway discovery: read `~/.config/magpie/gateway.json` → `addr`, override with `MAGPIE_GATEWAY`; absent = magpie unavailable (fallback path). |
| Q4 | Cost: the Turns tab shows magpie's `cost` (its own routing-account basis). The drawer's aggregate stays the ccusage CLI basis, unchanged; the two are labeled, never merged. |
| Q5 | Non-conversation magpie calls (`kind: "auto_mode_check_inferred"` etc.) stay in the data, marked with a badge. |
| Q6 | Layout: Turn table; clicking a Turn row expands its per-Request rows. |
| Q7 | Turn row fields: time, Cost, in/out/cache-read/cache-write/thinking tokens, served model, Request count. Expanded: provider, req→served model routing, TTFT, total `ms`, status, stop, effort, kind badge. |
| Q8 | Fallback view: same table shape, Cost column shows `—`, one muted note "no magpie data — transcript stats". |
| Q9 | Scope: Claude Sessions only (the boundary scan reads Claude transcripts). |
| Q10 | Caching: per-session turns cached in server memory, invalidated on Refresh. |
| Q11 | Terms: **Turn** (one user message + its Requests) and **Request** (one API call), in GLOSSARY and i18n (`Turns` / `轮次`). |
| Q12 | Drawer entry: two tabs in the drawer — "Overview" (existing content) / "Turns" — Overview stays default. |
| Q13 | Gateway failure: 3s timeout, then silent fallback plus one muted note ("could not reach magpie — showing transcript stats"); no retry button (reopen the drawer to retry). |

## Architecture

- `apps/usage-ui/src/server/magpie.ts` — gateway discovery + typed client for `/v1/magpie/usage/requests?session=<id>`; injectable for tests; never throws into the payload path.
- `apps/usage-ui/src/server/turns.ts` — transcript boundary scan (user-message timestamps per session id) + turn grouping; joins magpie rows into turns; transcript-only fallback rows.
- `apps/usage-ui/src/server/app.ts` — `GET /api/turns?session=<id>`; per-session memory cache; Refresh invalidates; errors degrade to the fallback shape, never a 500 for the drawer.
- `apps/usage-ui/src/lib/` + `App.svelte` — drawer tabs, Turn table, expandable Request rows, i18n strings, badges.

## Non-goals

- Other Agents' turns (only Claude sessions have a boundary source).
- Editing or writing anything into magpie or the transcripts; everything is read-only.
- Any change to the drawer's Overview aggregates or the ccusage cost basis.
