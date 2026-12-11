import {
	agentColor,
	agentLabel,
	dayKey,
	esc,
	fmtDay,
	money,
	shortId,
	tokens,
} from '../format.js';
import {
	agentTotals,
	byRange,
	modelTotals,
	projectTotals,
	sessionsIn,
	sortedDaily,
	sumCost,
	sumTokens,
} from '../derive.js';
import { areaChart } from '../charts.js';

const RANGES = [
	{ key: '7', label: '7d' },
	{ key: '30', label: '30d' },
	{ key: '90', label: '90d' },
	{ key: 'all', label: 'All' },
];

const MODES = [
	['daily', 'Daily'],
	['weekly', 'Weekly'],
	['monthly', 'Monthly'],
	['sessions', 'Sessions'],
];

const ACCENT = '#c2410c';

export function render(root, { data, refresh }) {
	let range = '30';
	let mode = 'daily';
	let agent = 'all';
	let selected = null;

	function paint() {
		const daily = sortedDaily(data);
		const rows = byRange(daily, range);
		const cutoff = rows[0]?.period ?? '';
		const lastKey = rows.at(-1)?.period ?? '';
		const agents = agentTotals(rows);
		const allSessions = sessionsIn(rows, data.session);
		const sessions =
			agent === 'all' ? allSessions : allSessions.filter((session) => session.agent === agent);
		const allCost = sumCost(rows);
		const allTokens = sumTokens(rows);
		const sums = agentSums(rows, agent);
		const models = modelsFor(rows, agent).slice(0, 6);
		const compare = agent === 'all' ? null : rows.map((row) => row.totalCost ?? 0);
		const points = rows.map((row) => ({ label: row.period, value: agentValue(row, agent) }));
		const chartColor = agent === 'all' ? ACCENT : agentColor(agent);
		const maxAgent = agents[0]?.cost ?? 0;
		const projects = projectTotals(data.session);
		const days = Math.max(1, rows.length);
		const filteredSessions = sessions.length;

		const tableRows = buildTableRows(rows, cutoff, lastKey, agent, sessions);
		if (!tableRows.some((row) => row.key === selected)) {
			selected = mode === 'sessions' ? null : (tableRows[0]?.key ?? null);
		}
		const detail = tableRows.find((row) => row.key === selected) ?? null;
		const rangeLabel = range === 'all' ? 'All time' : `Last ${range}d`;
		const modeLabel = MODES.find(([key]) => key === mode)?.[1] ?? 'Daily';
		const tableSection = `<section class="panel wb-table-panel">
						<div class="panel-head"><h2>${modeLabel} detail</h2><span class="muted">${tableRows.length} rows${mode === 'sessions' && filteredSessions > 50 ? ` · showing 50 of ${filteredSessions}` : ''}</span></div>
						<table class="wb-table table">
							<thead><tr>${headCells(mode)}</tr></thead>
							<tbody>${tableRows.map((row) => `<tr class="${row.key === selected ? 'is-on' : ''}" data-row="${esc(row.key)}">${row.cells}</tr>`).join('') || '<tr><td colspan="5" class="empty">No rows in this range.</td></tr>'}</tbody>
						</table>
					</section>`;
		const detailSection = mode === 'sessions' ? '' : detailHTML(detail);

		root.innerHTML = `
			<div class="wb">
				<aside class="wb-rail">
					<div>
						<h1>Usage</h1>
						<p class="muted">${esc(rangeLabel)} · ${esc(fmtDay(cutoff))} – ${esc(fmtDay(lastKey))}</p>
					</div>
					<div>
						<div class="wb-section-label" style="margin-bottom: 6px">Range</div>
						<div class="chips">${RANGES.map((item) => `<button class="chip ${item.key === range ? 'is-on' : ''}" data-range="${item.key}">${item.label}</button>`).join('')}</div>
					</div>
					<div>
						<div class="wb-section-label" style="margin-bottom: 6px">Agents</div>
						<div class="agent-list">
							<button class="agent-row ${agent === 'all' ? 'is-on' : ''}" data-agent="all">
								<span class="name">All agents</span>
								<span class="val">${money(allCost)}</span>
								<span class="track"><span class="fill" style="width: 100%; background: var(--ink)"></span></span>
							</button>
							${agents.map((entry) => `<button class="agent-row ${agent === entry.agent ? 'is-on' : ''}" data-agent="${esc(entry.agent)}">
								<span class="name"><span class="dot" style="background: ${agentColor(entry.agent)}"></span> ${esc(agentLabel(entry.agent))}</span>
								<span class="val">${money(entry.cost)}</span>
								<span class="track"><span class="fill" style="width: ${Math.max(1, (entry.cost / (maxAgent || 1)) * 100)}%; background: ${agentColor(entry.agent)}"></span></span>
							</button>`).join('')}
						</div>
					</div>
					${projects.length ? `<div class="rail-note">Project dimension: ${projects.length} project(s) recorded. Most agents do not record a project path.</div>` : ''}
					<div class="wb-rail-total"><span>${esc(agent === 'all' ? 'All agents' : agentLabel(agent))}</span><strong>${money(sums.cost)}</strong></div>
				</aside>
				<main class="wb-main">
					<header>
						<div>
							<h2>${esc(agent === 'all' ? 'All agents' : agentLabel(agent))}</h2>
							<p class="muted">${rows.length} days · ${tableRows.length} ${modeLabel.toLowerCase()} rows · ${agents.length} agents</p>
						</div>
						<div style="display: flex; align-items: center; gap: 10px">
							<div class="tabs">${MODES.map(([key, label]) => `<button class="tab ${key === mode ? 'is-on' : ''}" data-mode="${key}">${label}</button>`).join('')}</div>
							<button class="btn" data-refresh>Refresh</button>
						</div>
					</header>
					<section class="kpis">
						<div class="kpi"><span>Cost</span><strong>${money(sums.cost)}</strong><em>${agent === 'all' ? `${days} days` : `${percent(sums.cost, allCost)}% of ${money(allCost)}`}</em></div>
						<div class="kpi"><span>Tokens</span><strong>${tokens(sums.tokens)}</strong><em>${agent === 'all' ? 'incl. cache' : `of ${tokens(allTokens)}`}</em></div>
						<div class="kpi"><span>Sessions</span><strong>${filteredSessions}</strong><em>${agent === 'all' ? 'with activity' : `of ${allSessions.length}`}</em></div>
						<div class="kpi"><span>Avg / day</span><strong>${money(sums.cost / days)}</strong><em>${agent === 'all' ? 'over the range' : `all ${money(allCost / days)}`}</em></div>
					</section>
					<section class="panel">
						<div class="panel-head">
							<h2>Cost per day</h2>
							<div class="chart-legend">
								${compare ? '<span class="legend"><span class="swatch" style="background: #8a8175"></span>All agents</span>' : ''}
								<span class="legend"><span class="swatch" style="background: ${chartColor}"></span>${esc(agent === 'all' ? 'All agents' : agentLabel(agent))}</span>
							</div>
						</div>
						${areaChart(points, { height: 210, color: chartColor, compare })}
					</section>
					<div class="grid-2">
						<section class="panel">
							<div class="panel-head"><h2>Cost by agent</h2>${agent === 'all' ? '<span class="muted">click to filter</span>' : '<button class="link-btn" data-agent="all">Show all agents</button>'}</div>
							<div class="hbars">${agents.map((entry) => `<button class="hbar hbar-click ${entry.agent === agent ? 'is-on' : ''}" data-agent="${esc(entry.agent)}">
								<span class="hbar-label"><span class="dot" style="background: ${agentColor(entry.agent)}"></span>${esc(agentLabel(entry.agent))}</span>
								<span class="hbar-track"><span class="hbar-fill" style="width: ${Math.max(1, (entry.cost / (maxAgent || 1)) * 100)}%; background: ${agentColor(entry.agent)}"></span></span>
								<span class="hbar-value">${money(entry.cost)}</span>
							</button>`).join('')}</div>
						</section>
						<section class="panel">
							<div class="panel-head"><h2>Top models</h2><span class="muted">${esc(agent === 'all' ? 'all agents' : agentLabel(agent))}</span></div>
							<table class="table">
								<thead><tr><th>Model</th><th class="num">Cost</th><th class="num">Tokens</th></tr></thead>
								<tbody>${models.map((model) => `<tr><td>${esc(model.model)}${model.missing ? ' <span class="badge">unpriced</span>' : ''}</td><td class="num">${money(model.cost)}</td><td class="num">${tokens(model.tokens)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No model data.</td></tr>'}</tbody>
							</table>
						</section>
					</div>
					${tableSection}
					${mode === 'sessions' ? drawerHTML(detail) : detailSection}
					<footer class="state-line">state · range=${range} · mode=${mode} · agent=${agent} · row=${esc(selected ?? '—')}</footer>
				</main>
			</div>
		`;

		root.querySelectorAll('[data-range]').forEach((button) => {
			button.addEventListener('click', () => {
				range = button.dataset.range;
				selected = null;
				paint();
			});
		});
		root.querySelectorAll('[data-mode]').forEach((button) => {
			button.addEventListener('click', () => {
				mode = button.dataset.mode;
				selected = null;
				paint();
			});
		});
		root.querySelectorAll('[data-agent]').forEach((button) => {
			button.addEventListener('click', () => {
				agent = button.dataset.agent;
				selected = null;
				paint();
			});
		});
		root.querySelectorAll('[data-row]').forEach((row) => {
			row.addEventListener('click', () => {
				selected = row.dataset.row;
				paint();
			});
		});
		root.querySelector('[data-refresh]')?.addEventListener('click', refresh);
		root.querySelector('[data-close]')?.addEventListener('click', () => {
			selected = null;
			paint();
		});
	}

	function buildTableRows(rows, cutoff, lastKey, agent, sessions) {
		if (mode === 'sessions') {
			return [...sessions]
				.sort((a, b) =>
					String(b.metadata?.lastActivity ?? '').localeCompare(
						String(a.metadata?.lastActivity ?? ''),
					),
				)
				.slice(0, 50)
				.map((session) => ({
					key: session.period,
					label: shortId(session.period),
					models: session.modelBreakdowns ?? [],
					sub: `${agentLabel(session.agent)} · ${fmtDay(dayKey(session.metadata?.lastActivity))} · ${money(session.totalCost)} · ${tokens(session.totalTokens)} tokens`,
					cells: `<td class="mono">${esc(shortId(session.period))}</td><td>${esc(agentLabel(session.agent))}</td><td>${esc(fmtDay(dayKey(session.metadata?.lastActivity)))}</td><td class="num">${money(session.totalCost)}</td><td class="num">${tokens(session.totalTokens)}</td>`,
				}));
		}
		const source =
			mode === 'daily' ? rows : mode === 'weekly' ? (data.weekly ?? []) : (data.monthly ?? []);
		const periods =
			mode === 'daily'
				? source
				: [...source]
						.filter((row) => periodVisible(row.period, cutoff, lastKey, mode))
						.sort((a, b) => String(a.period).localeCompare(String(b.period)));
		return periods
			.map((row) => {
				const entry = agent === 'all' ? row : row.agents?.find((item) => item.agent === agent);
				if (!entry) return null;
				const top = [...(entry.modelBreakdowns ?? [])].sort(
					(a, b) => (b.cost ?? 0) - (a.cost ?? 0),
				)[0];
				const count = row.agents?.length ?? 0;
				return {
					key: row.period,
					label: row.period,
					models: entry.modelBreakdowns ?? [],
					cells: `<td class="mono">${esc(row.period)}</td><td>${esc(agent === 'all' ? `${count} agent${count === 1 ? '' : 's'}` : agentLabel(agent))}</td><td class="num">${money(entry.totalCost)}</td><td class="num">${tokens(entry.totalTokens)}</td><td>${esc(top?.modelName ?? '—')}</td>`,
				};
			})
			.filter(Boolean);
	}

	function detailHTML(detail) {
		if (!detail) {
			return '<section class="panel detail"><p class="muted">Select a row to see its model breakdown.</p></section>';
		}
		const models = [...detail.models].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));
		const max = models[0]?.cost ?? 1;
		return `<section class="panel detail">
			<div class="panel-head"><h2>Model breakdown</h2><span class="muted mono">${esc(detail.label)}</span></div>
			<div class="detail-grid">
				<div>
					${models.map((model) => `<div class="hbar"><div class="hbar-label">${esc(model.modelName)}${model.missingPricing ? ' <span class="badge">unpriced</span>' : ''}</div><div class="hbar-track"><div class="hbar-fill" style="width: ${Math.max(1, ((model.cost ?? 0) / (max || 1)) * 100)}%; background: var(--accent)"></div></div><div class="hbar-value">${money(model.cost ?? 0)}</div></div>`).join('') || '<p class="empty">No model data.</p>'}
				</div>
				<div>
					<table class="table">
						<thead><tr><th>Model</th><th class="num">Input</th><th class="num">Output</th><th class="num">Cache read</th></tr></thead>
						<tbody>${models.map((model) => `<tr><td>${esc(model.modelName)}</td><td class="num">${tokens(model.inputTokens)}</td><td class="num">${tokens(model.outputTokens)}</td><td class="num">${tokens(model.cacheReadTokens)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">—</td></tr>'}</tbody>
					</table>
				</div>
			</div>
		</section>`;
	}

	function drawerHTML(detail) {
		if (!detail) return '';
		const models = [...detail.models].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));
		const max = models[0]?.cost ?? 1;
		return `<aside class="drawer open" aria-label="Session detail">
			<button class="close" data-close aria-label="Close session detail">×</button>
			<h3>Session detail</h3>
			<p class="muted mono">${esc(detail.label)}</p>
			${detail.sub ? `<p class="drawer-sub">${esc(detail.sub)}</p>` : ''}
			<section class="drawer-section">
				<h4>Models by cost</h4>
				<div class="hbars">${models.map((model) => `<div class="hbar"><div class="hbar-label">${esc(model.modelName)}${model.missingPricing ? ' <span class="badge">unpriced</span>' : ''}</div><div class="hbar-track"><div class="hbar-fill" style="width: ${Math.max(1, ((model.cost ?? 0) / (max || 1)) * 100)}%; background: var(--accent)"></div></div><div class="hbar-value">${money(model.cost ?? 0)}</div></div>`).join('') || '<p class="empty">No model data.</p>'}</div>
			</section>
			<section class="drawer-section">
				<h4>Tokens</h4>
				<table class="table">
					<thead><tr><th>Model</th><th class="num">Input</th><th class="num">Output</th><th class="num">Cache read</th></tr></thead>
					<tbody>${models.map((model) => `<tr><td>${esc(model.modelName)}</td><td class="num">${tokens(model.inputTokens)}</td><td class="num">${tokens(model.outputTokens)}</td><td class="num">${tokens(model.cacheReadTokens)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">—</td></tr>'}</tbody>
				</table>
			</section>
		</aside>`;
	}

	paint();
}

function agentValue(row, agent) {
	if (agent === 'all') return row.totalCost ?? 0;
	return row.agents?.find((item) => item.agent === agent)?.totalCost ?? 0;
}

function agentSums(rows, agent) {
	if (agent === 'all') return { cost: sumCost(rows), tokens: sumTokens(rows) };
	let cost = 0;
	let tokenCount = 0;
	for (const row of rows) {
		const entry = row.agents?.find((item) => item.agent === agent);
		cost += entry?.totalCost ?? 0;
		tokenCount += entry?.totalTokens ?? 0;
	}
	return { cost, tokens: tokenCount };
}

function modelsFor(rows, agent) {
	if (agent === 'all') return modelTotals(rows);
	const map = new Map();
	for (const row of rows) {
		const entry = row.agents?.find((item) => item.agent === agent);
		for (const model of entry?.modelBreakdowns ?? []) {
			const current = map.get(model.modelName) ?? {
				model: model.modelName,
				cost: 0,
				tokens: 0,
				missing: false,
			};
			current.cost += model.cost ?? 0;
			current.tokens +=
				(model.inputTokens ?? 0) +
				(model.outputTokens ?? 0) +
				(model.cacheCreationTokens ?? 0) +
				(model.cacheReadTokens ?? 0);
			current.missing ||= model.missingPricing === true;
			map.set(model.modelName, current);
		}
	}
	return [...map.values()].sort((a, b) => b.cost - a.cost);
}

function percent(value, total) {
	if (!total) return 0;
	return Math.round((value / total) * 100);
}

function periodVisible(period, cutoff, lastKey, mode) {
	if (!period || !cutoff || !lastKey) return false;
	const start = mode === 'monthly' ? `${period}-01` : String(period);
	return periodEnd(period, mode) >= cutoff && start <= lastKey;
}

function periodEnd(period, mode) {
	if (mode === 'monthly') {
		const [year, month] = String(period).split('-').map(Number);
		return ymd(new Date(year, month, 0));
	}
	const date = new Date(`${period}T00:00:00`);
	date.setDate(date.getDate() + 6);
	return ymd(date);
}

function ymd(date) {
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${month}-${day}`;
}

function headCells(mode) {
	if (mode === 'sessions') {
		return '<th>Session</th><th>Agent</th><th>Last activity</th><th class="num">Cost</th><th class="num">Tokens</th>';
	}
	return '<th>Period</th><th>Agent</th><th class="num">Cost</th><th class="num">Tokens</th><th>Top model</th>';
}
