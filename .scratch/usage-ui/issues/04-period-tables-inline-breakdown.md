# 04: Daily, Weekly, and Monthly tables with inline breakdown

**What to build:**

A dense period table under the Overview band, with Daily, Weekly, and Monthly View tabs in the header. The selected View changes only the table; the chart stays daily.

Daily lists days with Usage in the window, ascending. Weekly and Monthly list only buckets that overlap the visible window, ascending. Columns are the bucket label, Agent (the row's Agent count for All agents, the Agent's label for one Agent), Cost, Tokens, and Top model. Clicking a row selects it and reveals the row's Model breakdown inline below the table: cost bars plus input, output, and cache-read token columns. Selection clears when the range, Agent, or View changes, and a first row is selected by default so the panel is never pointlessly empty. An empty window shows "no rows in this range" rather than an empty frame.

**Blocked by:** #03

**Status:** ready-for-agent

- [ ] Header tabs switch the table between Daily, Weekly, and Monthly without changing the chart
- [ ] Daily rows are the Usage days in the window, ascending; Weekly and Monthly rows are the buckets overlapping the window, ascending
- [ ] With one Agent selected, rows show that Agent's Cost, Tokens, and top Model; with All agents, rows show the Agent count and combined values
- [ ] Clicking a row shows its Model cost bars and token columns inline below the table
- [ ] Changing range, Agent, or View clears the previous selection and selects a sensible default row
- [ ] Empty windows render an explicit empty row state
- [ ] Derivation tests cover daily/Weekly/Monthly window overlap at both edges, per-Agent row extraction, top-Model choice, and breakdown ordering
- [ ] Typecheck, lint, and tests pass
