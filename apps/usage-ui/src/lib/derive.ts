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

export function dailySeries(
	rows: DailyRow[],
	window: UsageWindow,
	agent: string,
): { day: string; cost: number }[] {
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
