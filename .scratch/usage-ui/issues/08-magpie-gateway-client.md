# 08: magpie gateway client

**What to build:**

A typed, injectable client for the local magpie gateway. Discovery reads
`~/.config/magpie/gateway.json` and takes its `addr` (override with the
`MAGPIE_GATEWAY` env var); a missing file, unparseable file, or failed fetch
simply means "magpie unavailable". The client calls
`GET http://<addr>/v1/magpie/usage/requests?session=<id>` with a 3-second
timeout and parses rows into a typed shape: `t`, `session`, `kind`, `model`,
`served`, `in`, `out`, `cache_read`, `cache_write`, `reasoning`, `effort`,
`ms`, `ttft_ms`, `status`, `stop`, `provider`, `cost`, `credits`, `priced`,
`up_bytes`, `down_bytes`. Unknown fields are ignored; a non-JSON or error
response returns an empty result, never a throw.

**Blocked by:** nothing (runs parallel to #09; #10 consumes both)

**Status:** ready-for-agent

- [ ] `createMagpieClient()` resolves the gateway addr from `MAGPIE_GATEWAY` or `~/.config/magpie/gateway.json`
- [ ] `fetchRequests(sessionId)` returns typed request rows; unknown fields ignored
- [ ] Gateway down, timeout (3s), non-JSON, or HTTP error yields an empty result, not a throw
- [ ] The injectable seam lets tests run without a real gateway (and one test can spin a real local HTTP server)
- [ ] Unit tests cover discovery, override, timeout, bad responses, and row parsing
- [ ] Typecheck, lint, tests, and the production build pass
