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
	sessionsIn,
	sortedDaily,
	sumCost,
	sumTokens,
} from '../derive.js';
import { areaChart, hBarsHTML } from '../charts.js';

const RANGES = [
	{ key: '7', label: '7d' },
	{ key: '30', label: '30d' },
	{ key: '90', label: '90d' },
	{ key: 'all', label: 'All' },
];

export function render(root, { data, refresh }) {
	let range = '30';

	function paint() {
		const daily = sortedDaily(data);
		const rows = byRange(daily, range);
		const sessions = sessionsIn(rows, data.session);
		const agents = agentTotals(rows);
		const models = modelTotals(rows).slice(0, 6);
		const topSessions = [...sessions].sort((a, b) => b.totalCost - a.totalCost).slice(0, 8);
		const cost = sumCost(rows);
		const tokenCount = sumTokens(rows);
		const maxAgent = agents[0]?.cost ?? 0;

		root.innerHTML = `
			<header class="topbar">
				<div>
					<h1>Usage</h1>
					<p class="sub">${esc(fmtDay(rows[0]?.period))} – ${esc(fmtDay(rows.at(-1)?.period))} · ${rows.length} days</p>
				</div>
				<div class="actions">
					<div class="chips">${RANGES.map((item) => `<button class="chip ${item.key === range ? 'is-on' : ''}" data-range="${item.key}">${item.label}</button>`).join('')}</div>
					<button class="btn" data-refresh>Refresh</button>
				</div>
			</header>
			<section class="kpis">
				<div class="kpi"><span>Total cost</span><strong>${money(cost)}</strong><em>${rows.length} days</em></div>
				<div class="kpi"><span>Tokens</span><strong>${tokens(tokenCount)}</strong><em>incl. cache</em></div>
				<div class="kpi"><span>Sessions</span><strong>${sessions.length}</strong><em>with activity</em></div>
				<div class="kpi"><span>Agents</span><strong>${agents.length}</strong><em>${esc(agents.slice(0, 3).map((agent) => agentLabel(agent.agent)).join(', '))}${agents.length > 3 ? '…' : ''}</em></div>
			</section>
			<section class="panel">
				<div class="panel-head"><h2>Cost per day</h2><span class="muted">${money(cost)} total</span></div>
				${areaChart(rows.map((row) => ({ label: row.period, value: row.totalCost ?? 0 })))}
			</section>
			<div class="grid-2">
				<section class="panel">
					<div class="panel-head"><h2>Cost by agent</h2><span class="muted">${agents.length} active</span></div>
					<div class="hbars">${hBarsHTML(agents.map((agent) => ({ label: agentLabel(agent.agent), value: agent.cost, color: agentColor(agent.agent) })), { max: maxAgent })}</div>
				</section>
				<section class="panel">
					<div class="panel-head"><h2>Top models</h2><span class="muted">by cost</span></div>
					<table class="table">
						<thead><tr><th>Model</th><th class="num">Cost</th><th class="num">Tokens</th></tr></thead>
						<tbody>${models.map((model) => `<tr><td>${esc(model.model)}${model.missing ? ' <span class="badge">unpriced</span>' : ''}</td><td class="num">${money(model.cost)}</td><td class="num">${tokens(model.tokens)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No model data.</td></tr>'}</tbody>
					</table>
				</section>
			</div>
			<section class="panel">
				<div class="panel-head"><h2>Most expensive sessions</h2><span class="muted">top 8</span></div>
				<table class="table">
					<thead><tr><th>Session</th><th>Agent</th><th>Last activity</th><th class="num">Cost</th><th class="num">Tokens</th></tr></thead>
					<tbody>${topSessions.map((session) => `<tr><td class="mono">${esc(shortId(session.period))}</td><td>${esc(agentLabel(session.agent))}</td><td>${esc(fmtDay(dayKey(session.metadata?.lastActivity)))}</td><td class="num">${money(session.totalCost)}</td><td class="num">${tokens(session.totalTokens)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No sessions.</td></tr>'}</tbody>
				</table>
			</section>
			<footer class="state-line">state · range=${range} · rows=${rows.length} · sessions=${sessions.length} · agents=${agents.length}</footer>
		`;

		root.querySelectorAll('[data-range]').forEach((button) => {
			button.addEventListener('click', () => {
				range = button.dataset.range;
				paint();
			});
		});
		root.querySelector('[data-refresh]')?.addEventListener('click', refresh);
	}

	paint();
}
