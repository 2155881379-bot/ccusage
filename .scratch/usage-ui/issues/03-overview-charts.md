# 03: Overview charts with overview-plus-filtered context

**What to build:**

The main column gains its overview band: a cost-per-day area chart, cost-by-Agent bars, and a Top models table, all driven by the rail's range and Agent.

The chart plots daily Cost for every calendar day in the window, using zero for days without Usage. With All agents selected it is one solid series. With one Agent selected, the all-Agents series stays visible as a muted dashed line and the Agent's series is drawn on top in the Agent's color, with a legend naming both; the vertical scale fits the larger series. The chart always reports daily Cost and does not change when the table View changes.

Cost-by-Agent bars always show every Agent in the window, with the selected Agent highlighted; clicking a bar selects that Agent. Top models lists the six highest-Cost Models for the current selection with Cost and Tokens, and marks Models whose pricing is missing with an "unpriced" badge.

**Blocked by:** #02

**Status:** ready-for-agent

- [ ] Cost-per-day chart renders one point per calendar day in the window, including zero-Usage days
- [ ] All agents renders one solid series; a selected Agent renders its colored series over a muted dashed all-Agents series, with both named in the legend
- [ ] Y scale accommodates both series when an Agent is selected
- [ ] Cost-by-Agent bars show every Agent in the window, highlight the selection, and filter when clicked
- [ ] Top models shows the six highest-Cost Models for the current selection with Cost, Tokens, and an unpriced badge where `missingPricing` is present
- [ ] Chart stays daily across every table View
- [ ] Empty windows render an explicit empty state, not a broken chart
- [ ] Derivation tests cover series construction, dual-series maxima, Agent ranking, model aggregation, and unpriced propagation
- [ ] Typecheck, lint, and tests pass
