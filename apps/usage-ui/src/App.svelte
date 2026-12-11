<script lang="ts">
	import { onMount } from 'svelte';
	import { agentColor, agentLabel } from './lib/agents.ts';
	import {
		DEFAULT_STATE,
		RANGE_OPTIONS,
		deriveUsage,
		parseState,
		stateToQuery,
		type RangeKey,
		type UsagePayload,
		type UsageState,
	} from './lib/derive.ts';
	import { formatDay, money, percent, tokens } from './lib/format.ts';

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

	const view = $derived(payload === null ? null : deriveUsage(payload, state));
	const agentName = $derived(state.agent === 'all' ? 'All agents' : agentLabel(state.agent));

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
		const query = stateToQuery(state);
		history.replaceState(null, '', query === '' ? location.pathname : `${location.pathname}${query}`);
	}

	function setRange(range: RangeKey): void {
		updateState({ range });
	}

	function setAgent(agent: string): void {
		updateState({ agent });
	}

	function rangeLabel(range: RangeKey): string {
		return range === 'all' ? 'All time' : `Last ${range}d`;
	}

	onMount(() => {
		const restore = (): void => {
			state = parseState(location.search);
		};
		window.addEventListener('popstate', restore);
		void load();
		return () => window.removeEventListener('popstate', restore);
	});
</script>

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
						<span class="agent-name"><span class="dot" style="background: var(--ink)"></span>All agents</span>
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
							<span class="agent-name">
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
				<section class="state" role="status">
					No daily usage found in the loaded data. Refresh to read the CLI again.
				</section>
			{:else}
				<header class="main-head">
					<div>
						<h2>{agentName}</h2>
						<p class="muted">
							{rangeLabel(state.range)} · {formatDay(view.window.start)} – {formatDay(view.window.end)}
							· {view.kpis.days} {view.kpis.days === 1 ? 'day' : 'days'} with usage · {view.agents.length}
							{view.agents.length === 1 ? 'agent' : 'agents'}
						</p>
					</div>
					<button
						class="refresh"
						type="button"
						onclick={() => load(true)}
						disabled={loading || refreshing}
					>
						{refreshing ? 'Refreshing…' : 'Refresh'}
					</button>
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
			{/if}
		</main>
	</div>
{/if}
