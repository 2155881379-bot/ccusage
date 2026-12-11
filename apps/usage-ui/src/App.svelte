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
	import { LOCALES, LOCALE_STORAGE_KEY, getDict, readLocale, type Locale } from './lib/i18n.ts';
	import type { TurnsPayload } from './lib/turns.ts';

	const VIEW_TABS: readonly ViewKey[] = ['daily', 'weekly', 'monthly', 'sessions'];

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
	let locale = $state<Locale>(readLocale(localStorage.getItem(LOCALE_STORAGE_KEY), navigator.language));
	let payload = $state<UsagePayload | null>(null);
	let error = $state<LoadError | null>(null);
	let loading = $state(true);
	let refreshing = $state(false);
	let selected = $state<string | null>(null);
	let sessionTrigger: HTMLElement | null = null;
	let closeButton = $state<HTMLButtonElement | null>(null);
	let drawerTab = $state<'overview' | 'turns'>('overview');
	let turnsPayload = $state<TurnsPayload | null>(null);
	let turnsLoading = $state(false);
	let turnsFailed = $state(false);
	let expandedTurn = $state<number | null>(null);

	const activeTurns = $derived(turnsPayload?.turns ?? []);

	const view = $derived(payload === null ? null : deriveUsage(payload, state));
	const t = $derived(getDict(locale));
	const agentName = $derived(state.agent === 'all' ? t.allAgents : agentLabel(state.agent));
	const viewLabel = $derived(t.tabs[state.view]);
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
		localStorage.setItem(LOCALE_STORAGE_KEY, locale);
		document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
	});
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
		return state.view === 'monthly' ? formatMonth(row.period, locale) : formatDay(row.period, locale);
	}

	function openSession(trigger: HTMLElement, id: string): void {
		sessionTrigger = trigger;
		selected = id;
		drawerTab = 'overview';
	}

	function closeSession(): void {
		selected = null;
		sessionTrigger?.focus({ preventScroll: true });
	}

	async function loadTurns(sessionId: string): Promise<void> {
		turnsLoading = true;
		turnsFailed = false;
		expandedTurn = null;
		try {
			const response = await fetch(`/api/turns?session=${encodeURIComponent(sessionId)}`);
			const body: unknown = await response.json().catch(() => null);
			if (!response.ok || body === null || typeof body !== 'object') throw new Error('bad turns response');
			turnsPayload = body as TurnsPayload;
		} catch {
			turnsPayload = { source: 'transcript', turns: [] };
			turnsFailed = true;
		} finally {
			turnsLoading = false;
		}
	}

	function setDrawerTab(tab: 'overview' | 'turns'): void {
		drawerTab = tab;
		if (tab === 'turns' && turnsPayload === null && activeSession !== null) {
			void loadTurns(activeSession.id);
		}
	}

	function rangeLabel(range: RangeKey): string {
		return range === 'all' ? t.rangeAll : t.rangeDays(Number(range));
	}

	function setLocale(next: Locale): void {
		locale = next;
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
	<div class="tabs" role="tablist" aria-label={t.tableView}>
		{#each VIEW_TABS as key (key)}
			<button
				class="tab"
				class:is-on={state.view === key}
				type="button"
				role="tab"
				aria-selected={state.view === key}
				onclick={() => setView(key)}
			>
				{t.tabs[key]}
			</button>
		{/each}
	</div>
{/snippet}

{#snippet localeSwitch()}
	<div class="chips locale-chips" role="group" aria-label={t.language}>
		{#each LOCALES as [key, label] (key)}
			<button
				class="chip"
				class:is-on={locale === key}
				type="button"
				aria-pressed={locale === key}
				onclick={() => setLocale(key)}
			>
				{label}
			</button>
		{/each}
	</div>
{/snippet}

{#snippet modelName(model: ModelTotal)}
	{model.modelName}{#if model.missingPricing}<span class="badge">{t.unpriced}</span>{/if}{#if model.estimatedPricing}<span class="badge badge-est" title={t.estimatedTitle}>{t.estBadge}</span>{/if}
{/snippet}

{#if payload === null && error !== null}
	<main class="shell">
		<section class="error" role="alert">
			<h2>{t.errorTitle}</h2>
			<p>{error.message}</p>
			{#if error.command}
				<p class="muted">{t.commandPrefix}<code>{error.command}</code></p>
			{/if}
			{#if error.stderrTail}
				<pre>{error.stderrTail}</pre>
			{/if}
			<p class="muted">{t.ccusageHint}</p>
			<button class="refresh" type="button" onclick={() => load()}>{t.retry}</button>
		</section>
	</main>
{:else if payload === null}
	<main class="shell">
		<div class="kpis" aria-hidden="true">
			{#each [t.kpiCost, t.kpiTokens, t.kpiSessions, t.kpiAvgDay] as label}
				<div class="kpi skeleton"><span>{label}</span><span class="bar"></span></div>
			{/each}
		</div>
		<p class="state" aria-live="polite">{t.loading}</p>
	</main>
{:else}
	<div class="app">
		<aside class="rail">
			<div class="rail-head">
				<h1>{t.appName}</h1>
				<p class="muted">
					{#if view !== null}
						{rangeLabel(state.range)} · {formatDay(view.window.start, locale)} – {formatDay(view.window.end, locale)}
					{:else}
						{t.appSubtitle}
					{/if}
				</p>
			</div>

			<section class="rail-section">
				<h2 class="rail-label">{t.range}</h2>
				<div class="chips" role="group" aria-label={t.range}>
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

			<section class="rail-section">
				<h2 class="rail-label">{t.language}</h2>
				{@render localeSwitch()}
			</section>

			<section class="rail-section rail-agents">
				<h2 class="rail-label">{t.agents}</h2>
				<div class="agent-list">
					<button
						class="agent-row"
						class:is-on={state.agent === 'all'}
						type="button"
						aria-pressed={state.agent === 'all'}
						onclick={() => setAgent('all')}
					>
						<span class="agent-name" title={t.allAgents}><span class="dot" style="background: var(--ink)"></span>{t.allAgents}</span>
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
						<p class="muted">{t.noDailyRows}</p>
					</div>
					<div class="main-actions">
						{@render viewTabs()}
						<button
							class="refresh"
							type="button"
							onclick={() => load(true)}
							disabled={loading || refreshing}
						>
							{refreshing ? t.refreshing : t.refresh}
						</button>
					</div>
				</header>

				<section class="kpis" aria-label={t.kpiSection}>
					{#each [[t.kpiCost, money(0)], [t.kpiTokens, tokens(0)], [t.kpiSessions, '0'], [t.kpiAvgDay, money(0)]] as [label, value]}
						<div class="kpi">
							<span>{label}</span>
							<strong>{value}</strong>
							<em>{t.kpiNoDaily}</em>
						</div>
					{/each}
				</section>

				<section class="panel" role="status">
					<p class="empty">{t.emptyWindow}</p>
				</section>
			{:else}
				<header class="main-head">
					<div>
						<h2>{agentName}</h2>
						<p class="muted">
							{rangeLabel(state.range)} · {formatDay(view.window.start, locale)} – {formatDay(view.window.end, locale)}
							· {t.days(view.kpis.days)} ·
							{#if state.view === 'sessions'}
								{t.sessionsCount(sessionList.total)}
							{:else}
								{t.rows(tableRows.length)}
							{/if}
							· {t.agentsCount(view.agents.length)}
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
							{refreshing ? t.refreshing : t.refresh}
						</button>
					</div>
				</header>

				{#if state.agent !== 'all' && !view.hasUsage}
					<section class="no-usage" role="status">
						<div>
							{t.noUsageNotice(agentLabel(state.agent), rangeLabel(state.range).toLowerCase())}
						</div>
						<button class="refresh" type="button" onclick={() => setAgent('all')}>
							{t.showAllAgents}
						</button>
					</section>
				{/if}

				<section class="kpis" aria-label={t.kpiSection}>
					<div class="kpi">
						<span>{t.kpiCost}</span>
						<strong>{money(view.kpis.cost)}</strong>
						<em>
							{#if state.agent === 'all'}
								{t.daysWithUsage(view.kpis.days)}
							{:else}
								{t.percentOfAll(percent(view.kpis.cost, view.kpis.allCost), money(view.kpis.allCost))}
							{/if}
						</em>
					</div>
					<div class="kpi">
						<span>{t.kpiTokens}</span>
						<strong>{tokens(view.kpis.tokens)}</strong>
						<em>
							{#if state.agent === 'all'}
								{t.inclCache}
							{:else}
								{t.ofTotal(tokens(view.kpis.allTokens))}
							{/if}
						</em>
					</div>
					<div class="kpi">
						<span>{t.kpiSessions}</span>
						<strong>{view.kpis.sessions}</strong>
						<em>
							{#if state.agent === 'all'}
								{t.withActivity}
							{:else}
								{t.ofTotal(String(view.kpis.allSessions))}
							{/if}
						</em>
					</div>
					<div class="kpi">
						<span>{t.kpiAvgDay}</span>
						<strong>{money(view.kpis.averageCost)}</strong>
						<em>
							{state.agent === 'all'
								? t.acrossDays(view.kpis.days)
								: t.allAgentsAverage(money(view.kpis.allAverageCost))}
						</em>
					</div>
				</section>

				<section class="panel" aria-label={t.costPerDay}>
					<div class="panel-head">
						<h2>{t.costPerDay}</h2>
						<div class="chart-legend">
							{#if state.agent !== 'all'}
								<span class="legend"><span class="swatch swatch-compare"></span>{t.allAgents}</span>
							{/if}
							<span class="legend"><span class="swatch" style="background: {chartColor}"></span>{agentName}</span>
						</div>
					</div>
					{#if series === null || view.rows.length === 0}
						<p class="empty-chart">{t.noUsageInWindow}</p>
					{:else}
						<CostChart
							primary={series.primary}
							compare={series.compare}
							color={chartColor}
							label={agentName}
							compareLabel={t.allAgents}
							{locale}
						/>
					{/if}
				</section>

				<div class="overview-grid">
					<section class="panel" aria-label={t.costByAgent}>
						<div class="panel-head">
							<h2>{t.costByAgent}</h2>
							{#if state.agent !== 'all'}
								<button class="link-btn" type="button" onclick={() => setAgent('all')}>
									{t.showAllAgents}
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
								<p class="empty">{t.noAgents}</p>
							{/each}
						</div>
					</section>

					<section class="panel" aria-label={t.topModels}>
						<div class="panel-head">
							<h2>{t.topModels}</h2>
							<span class="muted">{agentName}</span>
						</div>
						{#if topModels.length === 0}
							<p class="empty">{t.noModels}</p>
						{:else}
							<table class="table">
								<thead>
									<tr><th>{t.colModel}</th><th class="num">{t.colCost}</th><th class="num">{t.colTokens}</th></tr>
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
					<section class="panel" aria-label={t.sessions}>
						<div class="panel-head">
							<h2>{t.sessions}</h2>
							<span class="muted">
								{#if sessionList.total > sessionList.rows.length}
									{t.showingOf(sessionList.rows.length, sessionList.total)}
								{:else}
									{t.sessionsCount(sessionList.total)}
								{/if}
							</span>
						</div>
						{#if sessionList.rows.length === 0}
							<p class="empty">{t.noSessions}</p>
						{:else}
							<div class="table-scroll">
								<table class="table sessions-table">
									<thead>
										<tr>
											<th>{t.colSession}</th>
											<th>{t.colAgent}</th>
											<th>{t.colLastActivity}</th>
											<th class="num">{t.colCost}</th>
											<th class="num">{t.colTokens}</th>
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
												<td>
													{#if row.title !== null}
														<span class="session-title" title={row.title}>{row.title}</span>
														<span class="muted mono session-id">{row.shortId}</span>
													{:else}
														<span class="mono">{row.shortId}</span>
													{/if}
												</td>
												<td>{agentLabel(row.agent)}</td>
												<td>{formatDay(row.day, locale)}</td>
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
					<section class="panel" aria-label={t.detailTitle(viewLabel)}>
						<div class="panel-head">
							<h2>{t.detailTitle(viewLabel)}</h2>
							<span class="muted">
								{t.rows(tableRows.length)}
							</span>
						</div>
					{#if tableRows.length === 0}
						<p class="empty">{t.noRows}</p>
					{:else}
						<div class="table-scroll">
							<table class="table period-table">
								<thead>
									<tr>
										<th>{t.colPeriod}</th>
										<th>{t.colAgent}</th>
										<th class="num">{t.colCost}</th>
										<th class="num">{t.colTokens}</th>
										<th>{t.colTopModel}</th>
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
													? t.agentsCount(row.agentCount)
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
					<section class="panel" aria-label={t.modelBreakdown}>
						<div class="panel-head">
							<h2>{t.modelBreakdown}</h2>
							<span class="muted mono">{rowLabel(activeRow)}</span>
						</div>
						{#if activeRow.models.length === 0}
							<p class="empty">{t.noModelRow}</p>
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
												<th>{t.colModel}</th>
												<th class="num">{t.colInput}</th>
												<th class="num">{t.colOutput}</th>
												<th class="num">{t.colCacheRead}</th>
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
				<div class="drawer" role="dialog" aria-modal="true" aria-label={t.sessionDetail}>
					<div class="drawer-head">
						<div>
							<h3>{activeSession.title ?? t.sessionDetail}</h3>
							<p class="muted mono">{activeSession.title === null ? '' : `${t.sessionIdLabel}: `}{activeSession.shortId}</p>
						</div>
						<button
							class="drawer-close"
							type="button"
							aria-label={t.closeSession}
							bind:this={closeButton}
							onclick={closeSession}
						>
							×
						</button>
					</div>
					<p class="muted drawer-sub">
						{agentLabel(activeSession.agent)} · {formatDay(activeSession.day, locale)} ·
						{money(activeSession.cost)} · {tokens(activeSession.tokens)} {t.tokensSuffix}
					</p>
					<div class="tabs drawer-tabs" role="tablist" aria-label={t.sessionDetail}>
						<button
							class="tab"
							class:is-on={drawerTab === 'overview'}
							type="button"
							role="tab"
							aria-selected={drawerTab === 'overview'}
							onclick={() => setDrawerTab('overview')}
						>
							{t.overviewTab}
						</button>
						<button
							class="tab"
							class:is-on={drawerTab === 'turns'}
							type="button"
							role="tab"
							aria-selected={drawerTab === 'turns'}
							onclick={() => setDrawerTab('turns')}
						>
							{t.turnsTab}
						</button>
					</div>
					{#if drawerTab === 'overview'}
						{#if activeSession.models.length === 0}
							<p class="empty">{t.noModelSession}</p>
						{:else}
							<section class="drawer-section">
								<h4>{t.modelsByCost}</h4>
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
								<h4>{t.colTokens}</h4>
								<div class="table-scroll">
									<table class="table detail-tokens">
										<thead>
											<tr>
												<th>{t.colModel}</th>
												<th class="num">{t.colInput}</th>
												<th class="num">{t.colOutput}</th>
												<th class="num">{t.colCacheRead}</th>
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
					{:else}
						<section class="drawer-section">
							<p class="muted turns-source">
								{#if turnsFailed}
									{t.turnsUnavailableNote}
								{:else if turnsPayload?.source === 'magpie'}
									{t.turnsSourceMagpie}
								{:else}
									{t.turnsNoMagpieNote}
								{/if}
							</p>
							{#if turnsLoading}
								<p class="empty">{t.turnsLoading}</p>
							{:else if activeTurns.length === 0}
								<p class="empty">{t.turnsEmpty}</p>
							{:else}
								<div class="table-scroll">
									<table class="table turns-table">
										<thead>
											<tr>
												<th>{t.turnsTitle}</th>
												<th class="num">{t.colCost}</th>
												<th class="num">{t.colTokens}</th>
												<th class="num">{t.colRequests}</th>
											</tr>
										</thead>
										<tbody>
											{#each activeTurns as turn, index (index)}
												<tr
													class:is-on={expandedTurn === index}
													tabindex="0"
													onclick={() => (expandedTurn = expandedTurn === index ? null : index)}
													onkeydown={(event) => {
														if (event.key === 'Enter' || event.key === ' ') {
															event.preventDefault();
															expandedTurn = expandedTurn === index ? null : index;
														}
													}}
												>
													<td class="turn-cell">
														<span class="turn-cell-head" title={turn.promptPreview ?? ''}>
															{turn.openedAt === null ? t.turnsUnattributed : (turn.promptPreview ?? t.turnsTitle)}
														</span>
														<span class="turn-cell-meta">
															{turn.openedAt === null ? '' : formatDay(turn.openedAt.slice(0, 10), locale)}
															{#if turn.models.length > 0}
																· {turn.models[0]}{#if turn.models.length > 1} +{turn.models.length - 1}{/if}
															{/if}
														</span>
													</td>
													<td class="num">{turn.cost === null ? '—' : money(turn.cost)}</td>
													<td class="num">{tokens(turn.inputTokens + turn.outputTokens + turn.cacheReadTokens + turn.cacheWriteTokens)}</td>
													<td class="num">{turn.requestCount}</td>
												</tr>
												{#if expandedTurn === index}
													<tr class="turn-requests-row">
														<td colspan="4">
															<div class="turn-detail">
																<div class="turn-detail-tokens">
																	<span><em>{t.colInput}</em>{tokens(turn.inputTokens)}</span>
																	<span><em>{t.colOutput}</em>{tokens(turn.outputTokens)}</span>
																	<span><em>{t.colCacheRead}</em>{tokens(turn.cacheReadTokens)}</span>
																	<span><em>{t.colThinking}</em>{tokens(turn.reasoningTokens)}</span>
																</div>
																{#if turn.requests.length === 0}
																	<p class="empty">{t.turnsNoRequests}</p>
																{:else}
																	<table class="table turn-requests">
																		<thead>
																			<tr>
																				<th>{t.colTime}</th>
																				<th>{t.colModel}</th>
																				<th>{t.colProvider}</th>
																				<th class="num">{t.colCost}</th>
																				<th class="num">{t.colLatency}</th>
																				<th class="num">{t.colTtft}</th>
																				<th class="num">{t.colStatus}</th>
																			</tr>
																		</thead>
																		<tbody>
																			{#each turn.requests as request (request.at + request.model)}
																				<tr>
																					<td class="mono">{new Date(request.at).toLocaleTimeString(locale === 'zh' ? 'zh-CN' : 'en-US')}</td>
																					<td class="turn-req-model" title={request.served ?? request.model ?? ''}>
																						{request.served ?? request.model ?? '—'}
																						{#if request.kind !== null}<span class="badge">{t.badgeAutoCall}</span>{/if}
																					</td>
																					<td class="turn-req-model" title={request.provider ?? ''}>{request.provider ?? '—'}</td>
																					<td class="num">{request.cost === null ? '—' : money(request.cost)}</td>
																					<td class="num">{request.durationMs === null ? '—' : `${(request.durationMs / 1000).toFixed(1)}s`}</td>
																					<td class="num">{request.timeToFirstTokenMs === null ? '—' : `${(request.timeToFirstTokenMs / 1000).toFixed(1)}s`}</td>
																					<td class="num">{request.status ?? '—'}</td>
																				</tr>
																			{/each}
																		</tbody>
																	</table>
																{/if}
															</div>
														</td>
													</tr>
												{/if}
											{/each}
										</tbody>
									</table>
								</div>
							{/if}
						</section>
					{/if}
				</div>
			</div>
		{/if}
	</div>
{/if}
