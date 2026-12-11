# 10: Turns tab in the session drawer

**What to build:**

The API endpoint and UI. The server exposes
`GET /api/turns?session=<id>`: it joins the magpie client (#08) and the turn
grouping (#09), aggregates Requests into Turns (summed tokens and Cost, served
model, Request count, min/max timestamps), caches per-session results in
memory, and invalidates the cache on Refresh. The response always answers with
the drawer-ready shape — turns, per-request detail, and a `source` marker
(`magpie` | `transcript` | `unavailable`) — and degrades to the
transcript-only shape when magpie has nothing. The drawer gains two tabs,
Overview (existing content, default) and Turns (new). The Turns tab renders a
Turn table: time, Cost, in/out/cache-read/cache-write/thinking tokens, served
model, Request count; clicking a row expands its per-Request rows (provider,
req→served, TTFT, total ms, status, stop, effort, kind badge). The Cost column
shows magpie's Cost basis and the aggregate stays the ccusage basis — both
labeled, never merged. When magpie is unavailable the same table shows `—` in
Cost with one muted note ("could not reach magpie — transcript stats" /
「无法连接 magpie——显示 transcript 统计」); when magpie simply has no rows for
the session, the note reads "no magpie data — transcript stats" /
「无 magpie 数据——显示 transcript 统计」. All strings go through the i18n
dictionaries (en/zh). Turns load on first tab open; failures never break the
drawer.

**Blocked by:** #08, #09

**Status:** ready-for-agent

- [ ] `GET /api/turns?session=<id>` returns turns + request detail + source marker, served from the per-session cache
- [ ] Refresh invalidates the turns cache; endpoint degrades to transcript-only instead of erroring
- [ ] Drawer has Overview/Turns tabs; Overview stays default and unchanged
- [ ] Turn table with expandable per-Request rows shows the Q7 field set
- [ ] Cost basis labeled: magpie Cost in the tab, ccusage aggregate in Overview; non-conversation calls badged by `kind`
- [ ] Fallback and unavailable states render the same table shape with `—` Cost and the correct muted note
- [ ] All new strings exist in both en and zh dictionaries; key parity test passes
- [ ] Server tests cover the endpoint contract (cache, invalidation, degradation); UI verified in the browser preview
- [ ] Typecheck, lint, tests, and the production build pass
