import { dayKey } from './format.js';

export function sortedDaily(data) {
	return [...(data.daily ?? [])].sort((a, b) => String(a.period).localeCompare(String(b.period)));
}

export function byRange(rows, range) {
	if (range === 'all') return rows;
	return rows.slice(-Number(range));
}

export function sumCost(rows) {
	return rows.reduce((total, row) => total + (row.totalCost ?? 0), 0);
}

export function sumTokens(rows) {
	return rows.reduce((total, row) => total + (row.totalTokens ?? 0), 0);
}

export function agentTotals(rows) {
	const map = new Map();
	for (const row of rows) {
		for (const entry of row.agents ?? []) {
			const current = map.get(entry.agent) ?? { agent: entry.agent, cost: 0, tokens: 0 };
			current.cost += entry.totalCost ?? 0;
			current.tokens += entry.totalTokens ?? 0;
			map.set(entry.agent, current);
		}
	}
	return [...map.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens);
}

export function modelTotals(rows) {
	const map = new Map();
	for (const row of rows) {
		for (const model of row.modelBreakdowns ?? []) {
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

export function sessionsIn(rows, sessions) {
	if (!rows.length) return [];
	const start = rows[0].period;
	return (sessions ?? []).filter((session) => {
		const day = dayKey(session.metadata?.lastActivity);
		return day && day >= start;
	});
}

export function projectTotals(sessions) {
	const map = new Map();
	for (const session of sessions ?? []) {
		const project = session.metadata?.projectPath;
		if (!project) continue;
		map.set(project, (map.get(project) ?? 0) + (session.totalCost ?? 0));
	}
	return [...map.entries()]
		.map(([project, cost]) => ({ project, cost }))
		.sort((a, b) => b.cost - a.cost);
}

export function topModelsOfRow(row) {
	return [...(row.modelBreakdowns ?? [])].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));
}
