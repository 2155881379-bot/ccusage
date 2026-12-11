<script lang="ts">
	import { onMount } from 'svelte';
	import CostChart from './lib/CostChart.svelte';
	import { agentColor, agentLabel } from './lib/agents.ts';
	import {
		DEFAULT_STATE,
		RANGE_OPTIONS,
		chartSeries,
		deriveUsage,
		modelTotals,
		parseState,
		periodRows,
		sessionRows,
		stateToQuery,
		type ModelTotal,
		type RangeKey,
		type UsagePayload,
		type UsageState,
		type ViewKey,
	} from './lib/derive.ts';
	import { formatDay, formatMonth, money, percent, tokens } from './lib/format.ts';

	const VIEW_TABS: readonly (readonly [ViewKey, string])[] = [
		['daily', 'Daily'],
		['weekly', 'Weekly'],
		['monthly', 'Monthly'],
		['sessions', 'Sessions'],
	];

	type LoadError = {
		message: string;
		command?: string;
		stderrTail?: string;
	};

	class ApiError extends Error {
		readonly command: string | undefined;
		readonly stderrTail: string | undefined;

		constructor(message: string, command?: string, stderrTail?: string) {
			super(message);
			this.name = 'ApiError';
			this.command = command;
			this.stderrTail = stderrTail;
		}
	}

	let state = $state<UsageState>(parseState(location.search));
	let payload = $state<UsagePayload | null>(null);
	let error = $state<LoadError | null>(null);
	let loading = $state(true);
	let refreshing = $state(false);
	let selected = $state<string | null>(null);
	let sessionTrigger: HTMLElement | null = null;
	let closeButton = $state<HTMLButtonElement | null>(null);

	const view = $derived(payload === null ? null : deriveUsage(payload, state));
	const agentName = $derived(state.agent === 'all' ? 'All agents' : agentLabel(state.agent));
	const viewLabel = $derived(VIEW_TABS.find(([key]) => key === state.view)?.[1] ?? 'Daily');
	const periodView = $derived(state.view === 'sessions' ? null : state.view);
	const tableRows = $derived(
		payload === null || view === null || periodView === null
			? []
			: periodRows(payload, periodView, view.window, state.agent),
	);
	const activeRow = $derived(
		tableRows.find((row) => row.key === selected) ?? tableRows[0] ?? null,
	);
	const detailMax = $derived(activeRow?.models[0]?.cost ?? 1);
	const sessionList = $derived(
		payload === null || view === null
			? { rows: [], total: 0 }
			: sessionRows(payload.session, view.window, state.range, state.agent),
	);
	const activeSession = $derived(
		state.view === 'sessions' && selected !== null
			? (sessionList.rows.find((row) => row.id === selected) ?? null)
			: null,
	);
	const sessionDetailMax = $derived(activeSession?.models[0]?.cost ?? 1);

	$effect(() => {
		if (activeSession !== null) closeButton?.focus();
	});
	const series = $derived(
		view === null ? null : chartSeries(view.rows, view.window, state.agent),
	);
	const topModels = $derived(
		view === null ? [] : modelTotals(view.rows, state.agent).slice(0, 6),
	);
	const chartColor = $derived(state.agent === 'all' ? '#c2410c' : agentColor(state.agent));

	async function load(refresh = false): Promise<void> {
		if (refresh) refreshing = true;
		else loading = true;
		try {
			const response = await fetch(refresh ? '/api/usage?refresh=1' : '/api/usage');
			const body: unknown = await response.json().catch(() => null);
			if (!response.ok) {
				const details = (body ?? {}) as Partial<LoadError> & { error?: string };
				throw new ApiError(
					details.error ?? `The server answered ${response.status}`,
					details.command,
					details.stderrTail,
				);
			}
			payload = body as UsagePayload;
			error = null;
		} catch (cause) {
			error = toLoadError(cause);
		} finally {
			loading = false;
			refreshing = false;
		}
	}

	function toLoadError(cause: unknown): LoadError {
		if (cause instanceof ApiError) {
			return { message: cause.message, command: cause.command, stderrTail: cause.stderrTail };
		}
		return { message: cause instanceof Error ? cause.message : String(cause) };
	}

	function updateState(patch: Partial<UsageState>): void {
		state = { ...state, ...patch };
		if (patch.range !== undefined || patch.agent !== undefined || patch.view !== undefined) {
			selected = null;
		}
		const query = stateToQuery(state);
		history.replaceState(null, '', query === '' ? location.pathname : `${location.pathname}${query}`);
	}

	function setRange(range: RangeKey): void {
		updateState({ range });
	}

	function setAgent(agent: string): void {
		updateState({ agent });
	}

	function setView(view: ViewKey): void {
		updateState({ view });
	}

	function rowLabel(row: { period: string }): string {
		return state.view === 'monthly' ? formatMonth(row.period) : formatDay(row.period);
	}

	function openSession(trigger: HTMLElement, id: string): void {
		sessionTrigger = trigger;
		selected = id;
	}

	function closeSession(): void {
		selected = null;
		sessionTrigger?.focus({ preventScroll: true });
	}

	function rangeLabel(range: RangeKey): string {
		return range === 'all' ? 'All time' : `Last ${range}d`;
	}

	onMount(() => {
		const restore = (): void => {
			state = parseState(location.search);
		};
		const handleKeydown = (event: KeyboardEvent): void => {
			if (event.key === 'Escape' && activeSession !== null) closeSession();
		};
		window.addEventListener('popstate', restore);
		window.addEventListener('keydown', handleKeydown);
		void load();
		return () => {
			window.removeEventListener('popstate', restore);
			window.removeEventListener('keydown', handleKeydown);
		};
	});
</script>

{#snippet viewTabs()}
	<div class="tabs" role="tablist" aria-label="Table view">
		{#each VIEW_TABS as [key, label] (key)}
			<button
				class="tab"
				class:is-on={state.view === key}
				type="button"
				role="tab"
				aria-selected={state.view === key}
				onclick={() => setView(key)}
			>
				{label}
			</button>
		{/each}
	</div>
{/snippet}

{#snippet modelName(model: ModelTotal)}
	{model.modelName}{#if model.missingPricing}<span class="badge">unpriced</span>{/if}{#if model.estimatedPricing}<span class="badge badge-est" title="estimated pricing">est.</span>{/if}
{/snippet}

{#if payload === null && error !== null}
	<main class="shell">
		<section class="error" role="alert">
			<h2>Could not read usage</h2>
			<p>{error.message}</p>
			{#if error.command}
				<p class="muted">Command: <code>{error.command}</code></p>
			{/if}
			{#if error.stderrTail}
				<pre>{error.stderrTail}</pre>
			{/if}
			<p class="muted">Set <code>CCUSAGE_BIN</code> to point at a ccusage binary, then retry.</p>
			<button class="refresh" type="button" onclick={() => load()}>Retry</button>
		</section>
	</main>
{:else if payload === null}
	<main class="shell">
		<div class="kpis" aria-hidden="true">
			{#each ['Cost', 'Tokens', 'Sessions', 'Avg / day'] as label}
				<div class="kpi skeleton"><span>{label}</span><span class="bar"></span></div>
			{/each}
		</div>
		<p class="state" aria-live="polite">Reading usage from ccusage…</p>
	</main>
{:else}
	<div class="app">
		<aside class="rail">
			<div class="rail-head">
				<h1>Usage</h1>
				<p class="muted">
					{#if view !== null}
						{rangeLabel(state.range)} · {formatDay(view.window.start)} – {formatDay(view.window.end)}
					{:else}
						Local usage from the ccusage CLI
					{/if}
				</p>
			</div>

			<section class="rail-section">
				<h2 class="rail-label">Range</h2>
				<div class="chips" role="group" aria-label="Range">
					{#each RANGE_OPTIONS as [key, label] (key)}
						<button
							class="chip"
							class:is-on={state.range === key}
							type="button"
							aria-pressed={state.range === key}
							onclick={() => setRange(key)}
						>
							{label}
						</button>
					{/each}
				</div>
			</section>

			<section class="rail-section rail-agents">
				<h2 class="rail-label">Agents</h2>
				<div class="agent-list">
					<button
						class="agent-row"
						class:is-on={state.agent === 'all'}
						type="button"
						aria-pressed={state.agent === 'all'}
						onclick={() => setAgent('all')}
					>
						<span class="agent-name" title="All agents"><span class="dot" style="background: var(--ink)"></span>All agents</span>
						<span class="agent-value">{money(view?.kpis.allCost)}</span>
						<span class="agent-track">
							<span class="agent-fill" style="width: 100%; background: var(--ink)"></span>
						</span>
					</button>
					{#each view?.agents ?? [] as entry (entry.agent)}
						<button
							class="agent-row"
							class:is-on={state.agent === entry.agent}
							type="button"
							aria-pressed={state.agent === entry.agent}
							onclick={() => setAgent(entry.agent)}
						>
							<span class="agent-name" title={agentLabel(entry.agent)}>
								<span class="dot" style="background: {agentColor(entry.agent)}"></span>
								{agentLabel(entry.agent)}
							</span>
							<span class="agent-value">{money(entry.cost)}</span>
							<span class="agent-track">
								<span
									class="agent-fill"
									style="width: {Math.max(1, entry.share * 100)}%; background: {agentColor(entry.agent)}"
								></span>
							</span>
						</button>
					{/each}
				</div>
			</section>

			<div class="rail-total">
				<span>{agentName}</span>
				<strong>{money(view?.kpis.cost)}</strong>
			</div>
		</aside>

		<main class="main">
			{#if error}
				<p class="error-inline" role="alert">
					Refresh failed: {error.message} — showing the last loaded data.
				</p>
			{/if}

			{#if view === null}
				<header class="main-head">
					<div>
						<h2>{agentName}</h2>
						<p class="muted">The ccusage CLI returned no daily usage rows.</p>
					</div>
					<div class="main-actions">
						{@render viewTabs()}
						<button
							class="refresh"
							type="button"
							onclick={() => load(true)}
							disabled={loading || refreshing}
						>
							{refreshing ? 'Refreshing…' : 'Refresh'}
						</button>
					</div>
				</header>

				<section class="kpis" aria-label="Usage totals">
					{#each [['Cost', money(0)], ['Tokens', tokens(0)], ['Sessions', '0'], ['Avg / day', money(0)]] as [label, value]}
						<div class="kpi">
							<span>{label}</span>
							<strong>{value}</strong>
							<em>no daily usage</em>
						</div>
					{/each}
				</section>

				<section class="panel" role="status">
					<p class="empty">No usage in this window. Refresh to read the CLI again.</p>
				</section>
			{:else}
				<header class="main-head">
					<div>
						<h2>{agentName}</h2>
						<p class="muted">
							{rangeLabel(state.range)} · {formatDay(view.window.start)} – {formatDay(view.window.end)}
							· {view.kpis.days} {view.kpis.days === 1 ? 'day' : 'days'} ·
							{#if state.view === 'sessions'}
								{sessionList.total} {sessionList.total === 1 ? 'session' : 'sessions'}
							{:else}
								{tableRows.length} {tableRows.length === 1 ? 'row' : 'rows'}
							{/if}
							· {view.agents.length}
							{view.agents.length === 1 ? 'agent' : 'agents'}
						</p>
					</div>
					<div class="main-actions">
						{@render viewTabs()}
						<button
							class="refresh"
							type="button"
							onclick={() => load(true)}
							disabled={loading || refreshing}
						>
							{refreshing ? 'Refreshing…' : 'Refresh'}
						</button>
					</div>
				</header>

				{#if state.agent !== 'all' && !view.hasUsage}
					<section class="no-usage" role="status">
						<div>
							<strong>{agentLabel(state.agent)}</strong> has no recorded usage in
							{rangeLabel(state.range).toLowerCase()}. Choose another range or go back to all agents.
						</div>
						<button class="refresh" type="button" onclick={() => setAgent('all')}>
							Show all agents
						</button>
					</section>
				{/if}

				<section class="kpis" aria-label="Usage totals">
					<div class="kpi">
						<span>Cost</span>
						<strong>{money(view.kpis.cost)}</strong>
						<em>
							{#if state.agent === 'all'}
								{view.kpis.days} {view.kpis.days === 1 ? 'day' : 'days'} with usage
							{:else}
								{percent(view.kpis.cost, view.kpis.allCost)}% of {money(view.kpis.allCost)}
							{/if}
						</em>
					</div>
					<div class="kpi">
						<span>Tokens</span>
						<strong>{tokens(view.kpis.tokens)}</strong>
						<em>
							{#if state.agent === 'all'}
								incl. cache
							{:else}
								of {tokens(view.kpis.allTokens)}
							{/if}
						</em>
					</div>
					<div class="kpi">
						<span>Sessions</span>
						<strong>{view.kpis.sessions}</strong>
						<em>
							{#if state.agent === 'all'}
								with activity
							{:else}
								of {view.kpis.allSessions}
							{/if}
						</em>
					</div>
					<div class="kpi">
						<span>Avg / day</span>
						<strong>{money(view.kpis.averageCost)}</strong>
						<em>
							{state.agent === 'all'
								? `across ${view.kpis.days} ${view.kpis.days === 1 ? 'day' : 'days'}`
								: `all agents ${money(view.kpis.allAverageCost)}`}
						</em>
					</div>
				</section>

				<section class="panel" aria-label="Cost per day">
					<div class="panel-head">
						<h2>Cost per day</h2>
						<div class="chart-legend">
							{#if state.agent !== 'all'}
								<span class="legend"><span class="swatch swatch-compare"></span>All agents</span>
							{/if}
							<span class="legend"><span class="swatch" style="background: {chartColor}"></span>{agentName}</span>
						</div>
					</div>
					{#if series === null || view.rows.length === 0}
						<p class="empty-chart">No usage in this window.</p>
					{:else}
						<CostChart
							primary={series.primary}
							compare={series.compare}
							color={chartColor}
							label={agentName}
							compareLabel="All agents"
						/>
					{/if}
				</section>

				<div class="overview-grid">
					<section class="panel" aria-label="Cost by agent">
						<div class="panel-head">
							<h2>Cost by agent</h2>
							{#if state.agent !== 'all'}
								<button class="link-btn" type="button" onclick={() => setAgent('all')}>
									Show all agents
								</button>
							{/if}
						</div>
						<div class="agent-bars">
							{#each view.agents as entry (entry.agent)}
								<button
									class="agent-bar"
									class:is-on={state.agent === entry.agent}
									type="button"
									aria-pressed={state.agent === entry.agent}
									onclick={() => setAgent(entry.agent)}
								>
									<span class="agent-bar-label" title={agentLabel(entry.agent)}>
										<span class="dot" style="background: {agentColor(entry.agent)}"></span>
										{agentLabel(entry.agent)}
									</span>
									<span class="agent-bar-track">
										<span
											class="agent-bar-fill"
											style="width: {Math.max(1, entry.share * 100)}%; background: {agentColor(entry.agent)}"
										></span>
									</span>
									<span class="agent-bar-value">{money(entry.cost)}</span>
								</button>
							{:else}
								<p class="empty">No agents in this window.</p>
							{/each}
						</div>
					</section>

					<section class="panel" aria-label="Top models">
						<div class="panel-head">
							<h2>Top models</h2>
							<span class="muted">{agentName}</span>
						</div>
						{#if topModels.length === 0}
							<p class="empty">No model data for this selection.</p>
						{:else}
							<table class="table">
								<thead>
									<tr><th>Model</th><th class="num">Cost</th><th class="num">Tokens</th></tr>
								</thead>
								<tbody>
									{#each topModels as model (model.modelName)}
										<tr>
											<td>
												{@render modelName(model)}
											</td>
											<td class="num">{money(model.cost)}</td>
											<td class="num">{tokens(model.tokens)}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						{/if}
					</section>
				</div>

				{#if state.view === 'sessions'}
					<section class="panel" aria-label="Sessions">
						<div class="panel-head">
							<h2>Sessions</h2>
							<span class="muted">
								{#if sessionList.total > sessionList.rows.length}
									showing {sessionList.rows.length} of {sessionList.total}
								{:else}
									{sessionList.total} {sessionList.total === 1 ? 'session' : 'sessions'}
								{/if}
							</span>
						</div>
						{#if sessionList.rows.length === 0}
							<p class="empty">No sessions in this range.</p>
						{:else}
							<div class="table-scroll">
								<table class="table sessions-table">
									<thead>
										<tr>
											<th>Session</th>
											<th>Agent</th>
											<th>Last activity</th>
											<th class="num">Cost</th>
											<th class="num">Tokens</th>
										</tr>
									</thead>
									<tbody>
										{#each sessionList.rows as row (row.id)}
											<tr
												class:is-on={row.id === selected}
												tabindex="0"
												onclick={(event) => openSession(event.currentTarget, row.id)}
												onkeydown={(event) => {
													if (event.key === 'Enter' || event.key === ' ') {
														event.preventDefault();
														openSession(event.currentTarget, row.id);
													}
												}}
											>
												<td class="mono">{row.shortId}</td>
												<td>{agentLabel(row.agent)}</td>
												<td>{formatDay(row.day)}</td>
												<td class="num">{money(row.cost)}</td>
												<td class="num">{tokens(row.tokens)}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						{/if}
					</section>
				{:else}
					<section class="panel" aria-label="{viewLabel} detail">
						<div class="panel-head">
							<h2>{viewLabel} detail</h2>
							<span class="muted">
								{tableRows.length} {tableRows.length === 1 ? 'row' : 'rows'}
							</span>
						</div>
					{#if tableRows.length === 0}
						<p class="empty">No rows in this range.</p>
					{:else}
						<div class="table-scroll">
							<table class="table period-table">
								<thead>
									<tr>
										<th>Period</th>
										<th>Agent</th>
										<th class="num">Cost</th>
										<th class="num">Tokens</th>
										<th>Top model</th>
									</tr>
								</thead>
								<tbody>
									{#each tableRows as row (row.key)}
										<tr
											class:is-on={row.key === activeRow?.key}
											tabindex="0"
											onclick={() => (selected = row.key)}
											onkeydown={(event) => {
												if (event.key === 'Enter' || event.key === ' ') {
													event.preventDefault();
													selected = row.key;
												}
											}}
										>
											<td class="mono">{rowLabel(row)}</td>
											<td>
												{state.agent === 'all'
													? `${row.agentCount} ${row.agentCount === 1 ? 'agent' : 'agents'}`
													: agentLabel(state.agent)}
											</td>
											<td class="num">{money(row.cost)}</td>
											<td class="num">{tokens(row.tokens)}</td>
											<td>{row.topModel ?? '—'}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</section>

				{#if activeRow !== null && tableRows.length > 0}
					<section class="panel" aria-label="Model breakdown">
						<div class="panel-head">
							<h2>Model breakdown</h2>
							<span class="muted mono">{rowLabel(activeRow)}</span>
						</div>
						{#if activeRow.models.length === 0}
							<p class="empty">No model data for this row.</p>
						{:else}
							<div class="detail-grid">
								<div class="detail-bars">
									{#each activeRow.models as model (model.modelName)}
										<div class="detail-bar">
											<div class="detail-bar-label" title={model.modelName}>
												{@render modelName(model)}
											</div>
											<div class="agent-bar-track">
												<div
													class="agent-bar-fill"
													style="width: {Math.max(1, (model.cost / detailMax) * 100)}%; background: var(--accent)"
												></div>
											</div>
											<div class="agent-bar-value">{money(model.cost)}</div>
										</div>
									{/each}
								</div>
								<div class="table-scroll">
									<table class="table detail-tokens">
										<thead>
											<tr>
												<th>Model</th>
												<th class="num">Input</th>
												<th class="num">Output</th>
												<th class="num">Cache read</th>
											</tr>
										</thead>
										<tbody>
											{#each activeRow.models as model (model.modelName)}
												<tr>
													<td>{@render modelName(model)}</td>
													<td class="num">{tokens(model.inputTokens)}</td>
													<td class="num">{tokens(model.outputTokens)}</td>
													<td class="num">{tokens(model.cacheReadTokens)}</td>
												</tr>
											{/each}
										</tbody>
									</table>
								</div>
							</div>
						{/if}
					</section>
				{/if}
				{/if}
			{/if}
		</main>

		{#if activeSession !== null}
			<div
				class="drawer-backdrop"
				role="presentation"
				onclick={(event) => {
					if (event.target === event.currentTarget) closeSession();
				}}
			>
				<div class="drawer" role="dialog" aria-modal="true" aria-label="Session detail">
					<div class="drawer-head">
						<div>
							<h3>Session detail</h3>
							<p class="muted mono">{activeSession.shortId}</p>
						</div>
						<button
							class="drawer-close"
							type="button"
							aria-label="Close session detail"
							bind:this={closeButton}
							onclick={closeSession}
						>
							×
						</button>
					</div>
					<p class="muted drawer-sub">
						{agentLabel(activeSession.agent)} · {formatDay(activeSession.day)} ·
						{money(activeSession.cost)} · {tokens(activeSession.tokens)} tokens
					</p>
					{#if activeSession.models.length === 0}
						<p class="empty">No model data for this session.</p>
					{:else}
						<section class="drawer-section">
							<h4>Models by cost</h4>
							<div class="detail-bars">
								{#each activeSession.models as model (model.modelName)}
									<div class="detail-bar">
										<div class="detail-bar-label" title={model.modelName}>
											{@render modelName(model)}
										</div>
										<div class="agent-bar-track">
											<div
												class="agent-bar-fill"
												style="width: {Math.max(1, (model.cost / sessionDetailMax) * 100)}%; background: var(--accent)"
											></div>
										</div>
										<div class="agent-bar-value">{money(model.cost)}</div>
									</div>
								{/each}
							</div>
						</section>
						<section class="drawer-section">
							<h4>Tokens</h4>
							<div class="table-scroll">
								<table class="table detail-tokens">
									<thead>
										<tr>
											<th>Model</th>
											<th class="num">Input</th>
											<th class="num">Output</th>
											<th class="num">Cache read</th>
										</tr>
									</thead>
									<tbody>
										{#each activeSession.models as model (model.modelName)}
											<tr>
												<td>{@render modelName(model)}</td>
												<td class="num">{tokens(model.inputTokens)}</td>
												<td class="num">{tokens(model.outputTokens)}</td>
												<td class="num">{tokens(model.cacheReadTokens)}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						</section>
					{/if}
				</div>
			</div>
		{/if}
	</div>
{/if}
