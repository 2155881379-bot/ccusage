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
import { agentTotals, byRange, projectTotals, sortedDaily, sumCost } from '../derive.js';

const RANGES = ['7', '30', '90', 'all'];
const MODES = [
	['daily', 'Daily'],
	['weekly', 'Weekly'],
	['monthly', 'Monthly'],
	['sessions', 'Sessions'],
];

export function render(root, { data, refresh }) {
	let range = '30';
	let mode = 'daily';
	let agent = 'all';
	let selected = null;

	function paint() {
		const daily = byRange(sortedDaily(data), range);
		const agents = agentTotals(daily);
		const total = sumCost(daily);
		const railMax = agents[0]?.cost ?? 0;
		const projects = projectTotals(data.session);
		const projectAgents = [
			...new Set(
				(data.session ?? [])
					.filter((session) => session.metadata?.projectPath)
					.map((session) => agentLabel(session.agent)),
			),
		];

		const rows = tableRows();
		if (!rows.some((row) => row.key === selected)) selected = rows[0]?.key ?? null;
		const detail = rows.find((row) => row.key === selected) ?? null;

		root.innerHTML = `
			<div class="wb">
				<aside class="wb-rail">
					<div>
						<h1>Workbench</h1>
						<p class="muted">${esc(fmtDay(daily[0]?.period))} – ${esc(fmtDay(daily.at(-1)?.period))}</p>
					</div>
					<div>
						<div class="wb-section-label" style="margin-bottom: 6px">Range</div>
						<div class="chips">${RANGES.map((item) => `<button class="chip ${item === range ? 'is-on' : ''}" data-range="${item}">${item === 'all' ? 'All' : `${item}d`}</button>`).join('')}</div>
					</div>
					<div>
						<div class="wb-section-label" style="margin-bottom: 6px">Agents</div>
						<div class="agent-list">
							<button class="agent-row ${agent === 'all' ? 'is-on' : ''}" data-agent="all">
								<span class="name">All agents</span>
								<span class="val">${money(total)}</span>
								<span class="track"><span class="fill" style="width: 100%; background: var(--ink)"></span></span>
							</button>
							${agents.map((entry) => `<button class="agent-row ${agent === entry.agent ? 'is-on' : ''}" data-agent="${esc(entry.agent)}">
								<span class="name"><span class="dot" style="background: ${agentColor(entry.agent)}"></span> ${esc(agentLabel(entry.agent))}</span>
								<span class="val">${money(entry.cost)}</span>
								<span class="track"><span class="fill" style="width: ${Math.max(1, (entry.cost / (railMax || 1)) * 100)}%; background: ${agentColor(entry.agent)}"></span></span>
							</button>`).join('')}
						</div>
					</div>
					<div class="rail-note">Project dimension: ${projects.length} project(s) recorded${projectAgents.length ? ` (${esc(projectAgents.join(', '))})` : ''}. Most agents do not record a project path.</div>
					<div class="wb-rail-total"><span>${range === 'all' ? 'All time' : `Last ${range}d`}</span><strong>${money(total)}</strong></div>
				</aside>
				<main class="wb-main">
					<header>
						<div>
							<h2>${esc(agent === 'all' ? 'All agents' : agentLabel(agent))}</h2>
							<p class="muted">${rows.length} rows · ${esc(fmtDay(daily[0]?.period))} – ${esc(fmtDay(daily.at(-1)?.period))}</p>
						</div>
						<div style="display: flex; align-items: center; gap: 10px">
							<div class="tabs">${MODES.map(([key, label]) => `<button class="tab ${key === mode ? 'is-on' : ''}" data-mode="${key}">${label}</button>`).join('')}</div>
							<button class="btn" data-refresh>Refresh</button>
						</div>
					</header>
					<div class="wb-table-wrap">
						<table class="wb-table table">
							<thead><tr>${headCells()}</tr></thead>
							<tbody>${rows.map((row) => `<tr class="${row.key === selected ? 'is-on' : ''}" data-row="${esc(row.key)}">${row.cells}</tr>`).join('') || '<tr><td colspan="5" class="empty">No rows in this range.</td></tr>'}</tbody>
						</table>
					</div>
					${detailHTML(detail)}
					<footer class="state-line">state · mode=${mode} · agent=${agent} · range=${range} · row=${esc(selected ?? '—')}</footer>
				</main>
			</div>
		`;

		root.querySelectorAll('[data-range]').forEach((button) => {
			button.addEventListener('click', () => {
				range = button.dataset.range;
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
	}

	function tableRows() {
		if (mode === 'sessions') {
			return (data.session ?? [])
				.filter((session) => agent === 'all' || session.agent === agent)
				.sort((a, b) =>
					String(b.metadata?.lastActivity ?? '').localeCompare(
						String(a.metadata?.lastActivity ?? ''),
					),
				)
				.slice(0, 50)
				.map((session) => ({
					key: session.period,
					cells: `<td class="mono">${esc(shortId(session.period))}</td><td>${esc(agentLabel(session.agent))}</td><td>${esc(fmtDay(dayKey(session.metadata?.lastActivity)))}</td><td class="num">${money(session.totalCost)}</td><td class="num">${tokens(session.totalTokens)}</td>`,
					row: session,
					period: session.period,
				}));
		}
		const source = mode === 'daily' ? data.daily : mode === 'weekly' ? data.weekly : data.monthly;
		const rows = byRange(
			[...(source ?? [])].sort((a, b) => String(a.period).localeCompare(String(b.period))),
			range,
		);
		return rows
			.map((row) => {
				const sub = agent === 'all' ? row : row.agents?.find((entry) => entry.agent === agent);
				if (!sub) return null;
				const top = [...(sub.modelBreakdowns ?? [])].sort(
					(a, b) => (b.cost ?? 0) - (a.cost ?? 0),
				)[0];
				const count = row.metadata?.agents?.length ?? row.agents?.length ?? 0;
				const agentCell =
					agent === 'all' ? `${count} agent${count === 1 ? '' : 's'}` : agentLabel(agent);
				return {
					key: row.period,
					cells: `<td class="mono">${esc(row.period)}</td><td>${esc(agentCell)}</td><td class="num">${money(sub.totalCost)}</td><td class="num">${tokens(sub.totalTokens)}</td><td>${esc(top?.modelName ?? '—')}</td>`,
					row: sub,
					period: row.period,
				};
			})
			.filter(Boolean);
	}

	function headCells() {
		if (mode === 'sessions') {
			return '<th>Session</th><th>Agent</th><th>Last activity</th><th class="num">Cost</th><th class="num">Tokens</th>';
		}
		return '<th>Period</th><th>Agent</th><th class="num">Cost</th><th class="num">Tokens</th><th>Top model</th>';
	}

	function detailHTML(detail) {
		if (!detail) {
			return '<section class="detail"><p class="muted">Select a row to see its model breakdown.</p></section>';
		}
		const models = [...(detail.row.modelBreakdowns ?? [])].sort(
			(a, b) => (b.cost ?? 0) - (a.cost ?? 0),
		);
		const max = models[0]?.cost ?? 1;
		return `<section class="detail">
			<div class="panel-head"><h2>Model breakdown</h2><span class="muted mono">${esc(mode === 'sessions' ? shortId(detail.period) : detail.period)}</span></div>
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

	paint();
}
