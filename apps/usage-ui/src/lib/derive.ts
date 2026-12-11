export type RangeKey = '7' | '30' | '90' | 'all';
export type ViewKey = 'daily' | 'weekly' | 'monthly' | 'sessions';

export type UsageState = {
	range: RangeKey;
	agent: string;
	view: ViewKey;
};

export const DEFAULT_STATE: UsageState = { range: '30', agent: 'all', view: 'daily' };

export const RANGE_OPTIONS: readonly (readonly [RangeKey, string])[] = [
	['7', '7d'],
	['30', '30d'],
	['90', '90d'],
	['all', 'All'],
];

export type ModelUsage = {
	modelName: string;
	cost?: number;
	inputTokens?: number;
	outputTokens?: number;
	cacheCreationTokens?: number;
	cacheReadTokens?: number;
	missingPricing?: boolean;
	estimatedPricing?: boolean;
};

export type AgentUsage = {
	agent: string;
	totalCost?: number;
	totalTokens?: number;
	modelBreakdowns?: ModelUsage[];
};

export type DailyRow = {
	period: string;
	totalCost?: number;
	totalTokens?: number;
	agents?: AgentUsage[];
	modelBreakdowns?: ModelUsage[];
};

export type SessionRow = {
	period: string;
	agent: string;
	totalCost?: number;
	totalTokens?: number;
	metadata?: { lastActivity?: string };
	modelBreakdowns?: ModelUsage[];
	/** Display name enriched by the server; absent when the Agent has none. */
	title?: string;
};

export type UsagePayload = {
	daily: DailyRow[];
	weekly: DailyRow[];
	monthly: DailyRow[];
	session: SessionRow[];
	totals: { totalCost?: number; totalTokens?: number };
};

export type UsageWindow = {
	start: string;
	end: string;
	/** Every calendar day in the window, ascending, including days with no Usage. */
	days: string[];
};

export type AgentTotal = {
	agent: string;
	cost: number;
	tokens: number;
	/** Cost relative to the costliest Agent in the window, 0–1. */
	share: number;
};

export type UsageKpis = {
	cost: number;
	tokens: number;
	sessions: number;
	averageCost: number;
	allCost: number;
	allTokens: number;
	allSessions: number;
	allAverageCost: number;
	/** Days in the window that have a daily row. */
	days: number;
	calendarDays: number;
};

export type UsageView = {
	window: UsageWindow;
	rows: DailyRow[];
	agents: AgentTotal[];
	kpis: UsageKpis;
	hasUsage: boolean;
};

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_WINDOW_DAYS = 36_600;

export function parseState(search: string): UsageState {
	const params = new URLSearchParams(search);
	const range = params.get('range');
	const view = params.get('view');
	const agent = params.get('agent');
	return {
		range: isRangeKey(range) ? range : DEFAULT_STATE.range,
		agent: agent === null || agent.trim() === '' ? DEFAULT_STATE.agent : agent,
		view: isViewKey(view) ? view : DEFAULT_STATE.view,
	};
}

export function stateToQuery(state: UsageState): string {
	const params = new URLSearchParams();
	if (state.range !== DEFAULT_STATE.range) params.set('range', state.range);
	if (state.agent !== DEFAULT_STATE.agent) params.set('agent', state.agent);
	if (state.view !== DEFAULT_STATE.view) params.set('view', state.view);
	const query = params.toString();
	return query === '' ? '' : `?${query}`;
}

export function windowFor(daily: DailyRow[], range: RangeKey): UsageWindow | null {
	let oldest = '';
	let newest = '';
	for (const row of daily) {
		const day = dayOf(row.period);
		if (day === '') continue;
		if (oldest === '' || day < oldest) oldest = day;
		if (newest === '' || day > newest) newest = day;
	}
	if (oldest === '' || newest === '') return null;
	const start = range === 'all' ? oldest : addDays(newest, -(Number(range) - 1));
	return { start, end: newest, days: enumerateDays(start, newest) };
}

export function rowsInWindow(daily: DailyRow[], window: UsageWindow): DailyRow[] {
	return daily
		.filter((row) => {
			const day = dayOf(row.period);
			return day !== '' && day >= window.start && day <= window.end;
		})
		.sort((left, right) => left.period.localeCompare(right.period));
}

export type DailyPoint = { day: string; cost: number };

export type ChartSeries = {
	primary: DailyPoint[];
	compare: DailyPoint[] | null;
	/** The larger maximum of the two series, so one Y scale fits both. */
	max: number;
};

export function chartSeries(rows: DailyRow[], window: UsageWindow, agent: string): ChartSeries {
	const primary = dailySeries(rows, window, agent);
	if (agent === 'all') return { primary, compare: null, max: maxCost(primary) };
	const compare = dailySeries(rows, window, 'all');
	return { primary, compare, max: Math.max(maxCost(primary), maxCost(compare)) };
}

export type ModelTotal = {
	modelName: string;
	cost: number;
	tokens: number;
	inputTokens: number;
	outputTokens: number;
	cacheCreationTokens: number;
	cacheReadTokens: number;
	missingPricing: boolean;
	estimatedPricing: boolean;
};

export type PeriodView = 'daily' | 'weekly' | 'monthly';

export type PeriodTableRow = {
	key: string;
	period: string;
	agentCount: number;
	cost: number;
	tokens: number;
	topModel: string | null;
	models: ModelTotal[];
};

export function modelTotals(rows: DailyRow[], agent: string): ModelTotal[] {
	const totals = new Map<string, ModelTotal>();
	for (const row of rows) {
		const breakdowns =
			agent === 'all'
				? (row.modelBreakdowns ?? [])
				: (row.agents?.find((entry) => entry.agent === agent)?.modelBreakdowns ?? []);
		for (const model of breakdowns) {
			const current = totals.get(model.modelName) ?? {
				modelName: model.modelName,
				cost: 0,
				tokens: 0,
				inputTokens: 0,
				outputTokens: 0,
				cacheCreationTokens: 0,
				cacheReadTokens: 0,
				missingPricing: false,
				estimatedPricing: false,
			};
			const inputTokens = model.inputTokens ?? 0;
			const outputTokens = model.outputTokens ?? 0;
			const cacheCreationTokens = model.cacheCreationTokens ?? 0;
			const cacheReadTokens = model.cacheReadTokens ?? 0;
			current.cost += model.cost ?? 0;
			current.inputTokens += inputTokens;
			current.outputTokens += outputTokens;
			current.cacheCreationTokens += cacheCreationTokens;
			current.cacheReadTokens += cacheReadTokens;
			current.tokens += inputTokens + outputTokens + cacheCreationTokens + cacheReadTokens;
			current.missingPricing ||= model.missingPricing === true;
			current.estimatedPricing ||= model.estimatedPricing === true;
			totals.set(model.modelName, current);
		}
	}
	return [...totals.values()].sort(
		(left, right) =>
			right.cost - left.cost ||
			right.tokens - left.tokens ||
			left.modelName.localeCompare(right.modelName),
	);
}

export function periodRows(
	payload: Pick<UsagePayload, 'daily' | 'weekly' | 'monthly'>,
	view: PeriodView,
	window: UsageWindow,
	agent: string,
): PeriodTableRow[] {
	const source =
		view === 'daily'
			? rowsInWindow(payload.daily, window)
			: (view === 'weekly' ? payload.weekly : payload.monthly)
					.filter((row) => overlapsWindow(row.period, view, window))
					.sort((left, right) => left.period.localeCompare(right.period));
	const table: PeriodTableRow[] = [];
	for (const row of source) {
		const entry = agent === 'all' ? row : row.agents?.find((item) => item.agent === agent);
		if (entry === undefined) continue;
		const cost = agent === 'all' ? (row.totalCost ?? 0) : (entry.totalCost ?? 0);
		const tokens = agent === 'all' ? (row.totalTokens ?? 0) : (entry.totalTokens ?? 0);
		if (cost === 0 && tokens === 0) continue;
		const models = modelTotals([row], agent);
		table.push({
			key: row.period,
			period: row.period,
			agentCount:
				row.agents?.filter(
					(item) => (item.totalCost ?? 0) !== 0 || (item.totalTokens ?? 0) !== 0,
				).length ?? 0,
			cost,
			tokens,
			topModel: models[0]?.modelName ?? null,
			models,
		});
	}
	return table;
}

export function agentTotals(rows: DailyRow[]): AgentTotal[] {
	const totals = new Map<string, { agent: string; cost: number; tokens: number }>();
	for (const row of rows) {
		for (const entry of row.agents ?? []) {
			const current = totals.get(entry.agent) ?? { agent: entry.agent, cost: 0, tokens: 0 };
			current.cost += entry.totalCost ?? 0;
			current.tokens += entry.totalTokens ?? 0;
			totals.set(entry.agent, current);
		}
	}
	const ranked = [...totals.values()]
		.filter((entry) => entry.cost !== 0 || entry.tokens !== 0)
		.sort(
			(left, right) =>
				right.cost - left.cost ||
				right.tokens - left.tokens ||
				left.agent.localeCompare(right.agent),
		);
	const max = ranked[0]?.cost ?? 0;
	return ranked.map((entry) => ({
		...entry,
		share: max > 0 ? Math.min(1, entry.cost / max) : 0,
	}));
}

export function sessionsInWindow(
	sessions: SessionRow[],
	window: UsageWindow | null,
	range: RangeKey,
	agent = 'all',
): SessionRow[] {
	if (window === null) return [];
	return sessions.filter((session) => {
		if (agent !== 'all' && session.agent !== agent) return false;
		const day = dayOf(session.metadata?.lastActivity);
		if (day === '') return range === 'all';
		return day >= window.start && day <= window.end;
	});
}

export const SESSION_LIMIT = 50;

export type SessionTableRow = {
	id: string;
	shortId: string;
	/** Server-enriched display name; null when the Agent has no title data. */
	title: string | null;
	agent: string;
	lastActivity: string;
	day: string;
	cost: number;
	tokens: number;
	models: ModelTotal[];
};

export type SessionList = {
	rows: SessionTableRow[];
	total: number;
};

export function sessionRows(
	sessions: SessionRow[],
	window: UsageWindow | null,
	range: RangeKey,
	agent: string,
	limit = SESSION_LIMIT,
): SessionList {
	const filtered = sessionsInWindow(sessions, window, range, agent)
		.map((session) => ({ session, lastActivity: session.metadata?.lastActivity ?? '' }))
		.sort(
			(left, right) =>
				right.lastActivity.localeCompare(left.lastActivity) ||
				left.session.period.localeCompare(right.session.period),
		);
	return {
		total: filtered.length,
		rows: filtered.slice(0, limit).map(({ session }) => ({
			id: session.period,
			shortId: shortSessionId(session.period),
			title: session.title ?? null,
			agent: session.agent,
			lastActivity: session.metadata?.lastActivity ?? '',
			day: dayOf(session.metadata?.lastActivity),
			cost: session.totalCost ?? 0,
			tokens: session.totalTokens ?? 0,
			models: modelTotals([session], 'all'),
		})),
	};
}

export function shortSessionId(id: string): string {
	return id.length > 16 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function dailySeries(
	rows: DailyRow[],
	window: UsageWindow,
	agent: string,
): DailyPoint[] {
	const byDay = new Map<string, DailyRow>();
	for (const row of rows) {
		const day = dayOf(row.period);
		if (day !== '') byDay.set(day, row);
	}
	return window.days.map((day) => {
		const row = byDay.get(day);
		const cost =
			row === undefined
				? 0
				: agent === 'all'
					? (row.totalCost ?? 0)
					: (row.agents?.find((entry) => entry.agent === agent)?.totalCost ?? 0);
		return { day, cost };
	});
}

export function deriveUsage(
	payload: Pick<UsagePayload, 'daily' | 'session'>,
	state: UsageState,
): UsageView | null {
	const window = windowFor(payload.daily, state.range);
	if (window === null) return null;
	const rows = rowsInWindow(payload.daily, window);
	const agents = agentTotals(rows);
	const allSessions = sessionsInWindow(payload.session, window, state.range);
	const sessions = sessionsInWindow(payload.session, window, state.range, state.agent);
	const all = sumsFor(rows, 'all');
	const filtered = sumsFor(rows, state.agent);
	const days = rows.length;
	const kpis: UsageKpis = {
		cost: filtered.cost,
		tokens: filtered.tokens,
		sessions: sessions.length,
		averageCost: days > 0 ? filtered.cost / days : 0,
		allCost: all.cost,
		allTokens: all.tokens,
		allSessions: allSessions.length,
		allAverageCost: days > 0 ? all.cost / days : 0,
		days,
		calendarDays: window.days.length,
	};
	const hasUsage =
		state.agent === 'all' ||
		sessions.length > 0 ||
		filtered.cost !== 0 ||
		filtered.tokens !== 0 ||
		agents.some((entry) => entry.agent === state.agent);
	return { window, rows, agents, kpis, hasUsage };
}

function overlapsWindow(period: string, view: PeriodView, window: UsageWindow): boolean {
	const start = view === 'monthly' ? `${period}-01` : period;
	const end = view === 'monthly' ? monthEnd(period) : addDays(period, 6);
	if (!DAY_PATTERN.test(start) || !DAY_PATTERN.test(end)) return false;
	return end >= window.start && start <= window.end;
}

function monthEnd(period: string): string {
	const [year, month] = period.split('-').map(Number);
	if (year === undefined || month === undefined) return '';
	return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function maxCost(points: DailyPoint[]): number {
	let max = 0;
	for (const point of points) {
		if (point.cost > max) max = point.cost;
	}
	return max;
}

function sumsFor(rows: DailyRow[], agent: string): { cost: number; tokens: number } {
	let cost = 0;
	let tokens = 0;
	for (const row of rows) {
		if (agent === 'all') {
			cost += row.totalCost ?? 0;
			tokens += row.totalTokens ?? 0;
			continue;
		}
		const entry = row.agents?.find((item) => item.agent === agent);
		cost += entry?.totalCost ?? 0;
		tokens += entry?.totalTokens ?? 0;
	}
	return { cost, tokens };
}

function dayOf(value: string | undefined): string {
	if (value === undefined) return '';
	const day = value.slice(0, 10);
	return DAY_PATTERN.test(day) ? day : '';
}

function addDays(day: string, delta: number): string {
	const [year, month, date] = day.split('-').map(Number);
	const time = Date.UTC(year ?? 0, (month ?? 1) - 1, (date ?? 1) + delta);
	return new Date(time).toISOString().slice(0, 10);
}

function enumerateDays(start: string, end: string): string[] {
	const days: string[] = [];
	let day = start;
	while (day <= end && days.length < MAX_WINDOW_DAYS) {
		days.push(day);
		day = addDays(day, 1);
	}
	return days;
}

function isRangeKey(value: string | null): value is RangeKey {
	return value === '7' || value === '30' || value === '90' || value === 'all';
}

function isViewKey(value: string | null): value is ViewKey {
	return value === 'daily' || value === 'weekly' || value === 'monthly' || value === 'sessions';
}
