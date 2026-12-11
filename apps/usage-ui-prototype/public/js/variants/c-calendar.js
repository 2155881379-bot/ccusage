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
import { agentTotals, sortedDaily, sumCost, sumTokens } from '../derive.js';
import { heatmap } from '../charts.js';

const HEAT_DAYS = 90;

export function render(root, { data, refresh }) {
	let selectedDay = null;

	function paint() {
		const daily = sortedDaily(data).slice(-HEAT_DAYS);
		const agents = agentTotals(daily);
		const total = sumCost(daily);
		const dayRow = selectedDay ? daily.find((row) => row.period === selectedDay) : null;
		const daySessions = selectedDay
			? (data.session ?? [])
					.filter((session) => dayKey(session.metadata?.lastActivity) === selectedDay)
					.sort((a, b) => (b.totalCost ?? 0) - (a.totalCost ?? 0))
			: [];
		const recent = [...(data.session ?? [])]
			.sort((a, b) =>
				String(b.metadata?.lastActivity ?? '').localeCompare(
					String(a.metadata?.lastActivity ?? ''),
				),
			)
			.slice(0, 10);

		root.innerHTML = `
			<header class="cal-head">
				<div>
					<h1>Calendar</h1>
					<p class="muted">Last ${daily.length} days · click a square to inspect a day</p>
				</div>
				<div style="display: flex; align-items: center; gap: 14px">
					<div class="cal-total"><span>Total</span><strong>${money(total)}</strong></div>
					<button class="btn" data-refresh>Refresh</button>
				</div>
			</header>
			<section class="panel">
				<div class="panel-head"><h2>Daily cost</h2><span class="muted">${esc(fmtDay(daily[0]?.period))} – ${esc(fmtDay(daily.at(-1)?.period))} · ${tokens(sumTokens(daily))} tokens</span></div>
				${heatmap(daily.map((row) => ({ period: row.period, value: row.totalCost ?? 0 })), { selected: selectedDay })}
				<div class="heat-legend"><span>less</span>${[0.12, 0.3, 0.5, 0.72, 0.95].map((alpha) => `<span class="swatch" style="background: rgba(194, 65, 12, ${alpha})"></span>`).join('')}<span>more</span></div>
			</section>
			<section class="panel">
				<div class="panel-head"><h2>Agents</h2><span class="muted">last ${daily.length} days</span></div>
				<div class="agent-strip">${agents.map((agent) => `<span class="agent-chip"><span class="dot" style="background: ${agentColor(agent.agent)}"></span>${esc(agentLabel(agent.agent))}<strong>${money(agent.cost)}</strong></span>`).join('') || '<span class="empty">No agents.</span>'}</div>
			</section>
			<section class="panel">
				<div class="panel-head"><h2>${selectedDay ? `Sessions on ${esc(fmtDay(selectedDay))}` : 'Recent sessions'}</h2><span class="muted">${selectedDay ? `${daySessions.length} sessions` : 'latest 10'}</span></div>
				<table class="table">
					<thead><tr><th>Session</th><th>Agent</th><th>Last activity</th><th class="num">Cost</th><th class="num">Tokens</th></tr></thead>
					<tbody>${(selectedDay ? daySessions : recent).map((session) => `<tr><td class="mono">${esc(shortId(session.period))}</td><td>${esc(agentLabel(session.agent))}</td><td>${esc(fmtDay(dayKey(session.metadata?.lastActivity)))}</td><td class="num">${money(session.totalCost)}</td><td class="num">${tokens(session.totalTokens)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No sessions.</td></tr>'}</tbody>
				</table>
			</section>
			<footer class="state-line">state · window=${daily.length}d · selected=${esc(selectedDay ?? '—')} · agents=${agents.length}</footer>
			<aside class="drawer ${dayRow ? 'open' : ''}">
				${dayRow ? `<button class="close" data-close>×</button>
					<h3>${esc(fmtDay(dayRow.period))}</h3>
					<p class="muted">${money(dayRow.totalCost)} · ${tokens(dayRow.totalTokens)} tokens</p>
					<div class="drawer-section"><h4>By agent</h4>${[...(dayRow.agents ?? [])].sort((a, b) => (b.totalCost ?? 0) - (a.totalCost ?? 0)).map((agent) => `<div class="hbar"><div class="hbar-label"><span class="dot" style="background: ${agentColor(agent.agent)}"></span>${esc(agentLabel(agent.agent))}</div><div class="hbar-track"><div class="hbar-fill" style="width: ${Math.max(1, ((agent.totalCost ?? 0) / (dayRow.totalCost || 1)) * 100)}%; background: ${agentColor(agent.agent)}"></div></div><div class="hbar-value">${money(agent.totalCost)}</div></div>`).join('') || '<p class="empty">No per-agent rows.</p>'}</div>
					<div class="drawer-section"><h4>By model</h4><table class="table"><tbody>${[...(dayRow.modelBreakdowns ?? [])].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0)).map((model) => `<tr><td>${esc(model.modelName)}</td><td class="num">${money(model.cost ?? 0)}</td></tr>`).join('') || '<tr><td class="empty">No models.</td></tr>'}</tbody></table></div>
				` : ''}
			</aside>
		`;

		root.querySelectorAll('[data-day]').forEach((cell) => {
			cell.addEventListener('click', () => {
				selectedDay = cell.dataset.day;
				paint();
			});
		});
		root.querySelector('[data-close]')?.addEventListener('click', () => {
			selectedDay = null;
			paint();
		});
		root.querySelector('[data-refresh]')?.addEventListener('click', refresh);
	}

	paint();
}
