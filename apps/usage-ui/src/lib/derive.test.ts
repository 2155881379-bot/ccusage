import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	DEFAULT_STATE,
	agentTotals,
	chartSeries,
	dailySeries,
	deriveUsage,
	modelTotals,
	parseState,
	periodRows,
	rowsInWindow,
	sessionRows,
	sessionsInWindow,
	shortSessionId,
	stateToQuery,
	windowFor,
	type DailyRow,
	type SessionRow,
	type UsageState,
} from './derive.ts';

const DAILY: DailyRow[] = [
	{
		period: '2026-01-03',
		totalCost: 20,
		totalTokens: 200,
		agents: [
			{ agent: 'claude', totalCost: 15, totalTokens: 150 },
			{ agent: 'gemini', totalCost: 5, totalTokens: 50 },
		],
	},
	{
		period: '2026-01-10',
		totalCost: 5,
		totalTokens: 50,
		agents: [
			{ agent: 'codex', totalCost: 5, totalTokens: 50 },
			{ agent: 'idle', totalCost: 0, totalTokens: 0 },
		],
	},
	{
		period: '2026-01-01',
		totalCost: 10,
		totalTokens: 100,
		agents: [
			{ agent: 'claude', totalCost: 6, totalTokens: 60 },
			{ agent: 'codex', totalCost: 4, totalTokens: 40 },
		],
	},
];

const SESSIONS: SessionRow[] = [
	{
		period: 's1',
		agent: 'claude',
		totalCost: 1,
		metadata: { lastActivity: '2026-01-05T10:00:00Z' },
		modelBreakdowns: [
			{ modelName: 'b', cost: 1 },
			{ modelName: 'a', cost: 2 },
		],
	},
	{ period: 's2', agent: 'codex', totalCost: 2, metadata: { lastActivity: '2026-01-10T23:30:00Z' } },
	{ period: 's3', agent: 'claude', totalCost: 3, metadata: { lastActivity: '2026-01-01T00:00:00Z' } },
	{ period: 's4', agent: 'codex', totalCost: 4 },
	{ period: 's5', agent: 'codex', totalCost: 5, metadata: { lastActivity: '2026-01-11T00:00:00Z' } },
];

function windowOf(range: UsageState['range']) {
	const window = windowFor(DAILY, range);
	assert.ok(window !== null);
	return window;
}

void test('range windows are calendar days ending on the newest day in the data', () => {
	const week = windowOf('7');
	assert.equal(week.start, '2026-01-04');
	assert.equal(week.end, '2026-01-10');
	assert.equal(week.days.length, 7);
	assert.equal(week.days[0], '2026-01-04');
	assert.equal(week.days[6], '2026-01-10');

	const month = windowOf('30');
	assert.equal(month.start, '2025-12-12');
	assert.equal(month.end, '2026-01-10');
	assert.equal(month.days.length, 30);

	const quarter = windowOf('90');
	assert.equal(quarter.start, '2025-10-13');
	assert.equal(quarter.days.length, 90);

	const all = windowOf('all');
	assert.equal(all.start, '2026-01-01');
	assert.equal(all.end, '2026-01-10');
	assert.equal(all.days.length, 10);
});

void test('window bounds ignore days that are not ISO dates', () => {
	assert.equal(windowFor([{ period: 'not-a-day' }], '7'), null);
	assert.equal(windowFor([], 'all'), null);
});

void test('zero-fills days with no Usage and anchors them inside the window', () => {
	const window = windowOf('30');
	const series = dailySeries(rowsInWindow(DAILY, window), window, 'all');
	assert.equal(series.length, 30);
	assert.deepEqual(series[0], { day: '2025-12-12', cost: 0 });
	assert.deepEqual(series.at(-1), { day: '2026-01-10', cost: 5 });
	assert.deepEqual(
		series.filter((point) => point.cost !== 0),
		[
			{ day: '2026-01-01', cost: 10 },
			{ day: '2026-01-03', cost: 20 },
			{ day: '2026-01-10', cost: 5 },
		],
	);

	const claude = dailySeries(rowsInWindow(DAILY, window), window, 'claude');
	assert.deepEqual(claude.filter((point) => point.cost !== 0), [
		{ day: '2026-01-01', cost: 6 },
		{ day: '2026-01-03', cost: 15 },
	]);
});

void test('ranks Agent totals by Cost with Tokens as the tie-breaker', () => {
	const totals = agentTotals(DAILY);
	assert.deepEqual(
		totals.map((entry) => [entry.agent, entry.cost, entry.tokens]),
		[
			['claude', 21, 210],
			['codex', 9, 90],
			['gemini', 5, 50],
		],
	);
	assert.equal(totals[0]?.share, 1);
	assert.equal(totals[1]?.share, 9 / 21);
	assert.equal(totals[2]?.share, 5 / 21);
	assert.equal(
		totals.some((entry) => entry.agent === 'idle'),
		false,
	);

	const tied = agentTotals([
		{
			period: '2026-01-01',
			agents: [
				{ agent: 'a', totalCost: 1, totalTokens: 5 },
				{ agent: 'b', totalCost: 1, totalTokens: 9 },
			],
		},
	]);
	assert.deepEqual(
		tied.map((entry) => entry.agent),
		['b', 'a'],
	);
});

void test('sums the selected Agent and pairs it with all-Agents context', () => {
	const view = deriveUsage({ daily: DAILY, session: SESSIONS }, {
		range: '30',
		agent: 'claude',
		view: 'daily',
	});
	assert.ok(view !== null);
	assert.equal(view.hasUsage, true);
	assert.equal(view.kpis.cost, 21);
	assert.equal(view.kpis.tokens, 210);
	assert.equal(view.kpis.sessions, 2);
	assert.equal(view.kpis.allCost, 35);
	assert.equal(view.kpis.allTokens, 350);
	assert.equal(view.kpis.allSessions, 3);
	assert.equal(view.kpis.days, 3);
	assert.equal(view.kpis.calendarDays, 30);
	assert.equal(view.kpis.averageCost, 7);
	assert.ok(Math.abs(view.kpis.allAverageCost - 35 / 3) < 1e-9);

	const all = deriveUsage({ daily: DAILY, session: SESSIONS }, DEFAULT_STATE);
	assert.ok(all !== null);
	assert.equal(all.kpis.cost, 35);
	assert.equal(all.kpis.allCost, 35);
	assert.equal(all.kpis.sessions, 3);
	assert.equal(all.kpis.allSessions, 3);
	assert.equal(all.kpis.days, 3);
});

void test('counts sessions inside the window and unknown last activity only for all', () => {
	const window = windowOf('7');
	const all = sessionsInWindow(SESSIONS, window, '7');
	assert.deepEqual(
		all.map((session) => session.period),
		['s1', 's2'],
	);
	assert.deepEqual(
		sessionsInWindow(SESSIONS, window, '7', 'claude').map((session) => session.period),
		['s1'],
	);

	const allTime = sessionsInWindow(SESSIONS, windowOf('all'), 'all');
	assert.deepEqual(
		allTime.map((session) => session.period),
		['s1', 's2', 's3', 's4'],
	);
});

void test('keeps an Agent with no Usage in the window selected with zeroed KPIs', () => {
	const view = deriveUsage({ daily: DAILY, session: SESSIONS }, {
		range: '7',
		agent: 'gemini',
		view: 'daily',
	});
	assert.ok(view !== null);
	assert.equal(view.hasUsage, false);
	assert.equal(view.kpis.cost, 0);
	assert.equal(view.kpis.tokens, 0);
	assert.equal(view.kpis.sessions, 0);
	assert.equal(view.kpis.allCost, 5);
	assert.equal(view.kpis.allSessions, 2);

	const inWindow = deriveUsage({ daily: DAILY, session: SESSIONS }, {
		range: '30',
		agent: 'gemini',
		view: 'daily',
	});
	assert.ok(inWindow !== null);
	assert.equal(inWindow.hasUsage, true);
});

void test('builds zero-filled chart series with a dual-series maximum', () => {
	const week = windowOf('7');
	const all = chartSeries(rowsInWindow(DAILY, week), week, 'all');
	assert.equal(all.primary.length, 7);
	assert.equal(all.compare, null);
	assert.deepEqual(all.primary.at(-1), { day: '2026-01-10', cost: 5 });
	assert.equal(all.max, 5);

	const claude = chartSeries(rowsInWindow(DAILY, week), week, 'claude');
	assert.ok(claude.compare !== null);
	assert.deepEqual(claude.primary.at(-1), { day: '2026-01-10', cost: 0 });
	assert.deepEqual(claude.compare.at(-1), { day: '2026-01-10', cost: 5 });
	assert.equal(claude.max, 5);

	const agentOnly = chartSeries(
		[{ period: '2026-01-10', agents: [{ agent: 'claude', totalCost: 9, totalTokens: 90 }] }],
		week,
		'claude',
	);
	assert.equal(agentOnly.max, 9);
	assert.equal(agentOnly.compare?.at(-1)?.cost, 0);
});

void test('aggregates Models for the current selection and propagates unpriced', () => {
	const models: DailyRow[] = [
		{
			period: '2026-01-01',
			agents: [
				{
					agent: 'claude',
					modelBreakdowns: [
						{
							modelName: 'opus',
							cost: 3,
							inputTokens: 10,
							outputTokens: 5,
							estimatedPricing: true,
						},
						{
							modelName: 'sonnet',
							cost: 1,
							inputTokens: 100,
							outputTokens: 50,
							cacheReadTokens: 25,
						},
					],
				},
			],
		},
		{
			period: '2026-01-02',
			agents: [
				{
					agent: 'claude',
					modelBreakdowns: [
						{ modelName: 'opus', cost: 2, inputTokens: 1, outputTokens: 1 },
						{ modelName: 'unpriced', inputTokens: 7, missingPricing: true },
					],
				},
			],
		},
		{
			period: '2026-01-03',
			agents: [
				{
					agent: 'claude',
					modelBreakdowns: [{ modelName: 'unpriced', inputTokens: 1 }],
				},
			],
		},
	];
	assert.deepEqual(
		modelTotals(models, 'claude').map((model) => [
			model.modelName,
			model.cost,
			model.tokens,
			model.missingPricing,
			model.estimatedPricing,
		]),
		[
			['opus', 5, 17, false, true],
			['sonnet', 1, 175, false, false],
			['unpriced', 0, 8, true, false],
		],
	);
	assert.deepEqual(modelTotals(models, 'gemini'), []);
});

const WEEKLY: DailyRow[] = [
	{
		period: '2025-12-29',
		totalCost: 20,
		totalTokens: 200,
		modelBreakdowns: [
			{ modelName: 'sonnet', cost: 12, inputTokens: 10, outputTokens: 5, cacheReadTokens: 3 },
			{ modelName: 'opus', cost: 8, inputTokens: 4 },
		],
		agents: [
			{
				agent: 'claude',
				totalCost: 15,
				totalTokens: 150,
				modelBreakdowns: [
					{ modelName: 'claude-opus', cost: 10, inputTokens: 6, outputTokens: 2 },
					{ modelName: 'claude-sonnet', cost: 5, inputTokens: 3 },
				],
			},
			{
				agent: 'codex',
				totalCost: 5,
				totalTokens: 50,
				modelBreakdowns: [{ modelName: 'gpt', cost: 5, inputTokens: 1 }],
			},
		],
	},
	{
		period: '2026-01-05',
		totalCost: 7,
		totalTokens: 70,
		modelBreakdowns: [{ modelName: 'gpt', cost: 7, inputTokens: 2 }],
		agents: [
			{
				agent: 'codex',
				totalCost: 7,
				totalTokens: 70,
				modelBreakdowns: [{ modelName: 'gpt', cost: 7, inputTokens: 2 }],
			},
		],
	},
	{
		period: '2026-01-12',
		totalCost: 99,
		totalTokens: 990,
		modelBreakdowns: [{ modelName: 'x', cost: 99 }],
		agents: [{ agent: 'claude', totalCost: 99, totalTokens: 990 }],
	},
	{
		period: '2025-12-22',
		totalCost: 1,
		totalTokens: 10,
		modelBreakdowns: [{ modelName: 'old', cost: 1 }],
		agents: [{ agent: 'claude', totalCost: 1, totalTokens: 10 }],
	},
];

const MONTHLY: DailyRow[] = [
	{
		period: '2025-12',
		totalCost: 30,
		totalTokens: 300,
		agents: [{ agent: 'claude', totalCost: 30, totalTokens: 300 }],
	},
	{
		period: '2026-01',
		totalCost: 40,
		totalTokens: 400,
		agents: [
			{ agent: 'claude', totalCost: 25, totalTokens: 250 },
			{ agent: 'codex', totalCost: 15, totalTokens: 150 },
		],
	},
	{
		period: '2026-02',
		totalCost: 50,
		totalTokens: 500,
		agents: [{ agent: 'claude', totalCost: 50, totalTokens: 500 }],
	},
];

void test('builds daily table rows from Usage days only, ascending', () => {
	const month = windowOf('30');
	const all = periodRows({ daily: DAILY, weekly: [], monthly: [] }, 'daily', month, 'all');
	assert.deepEqual(
		all.map((row) => [row.key, row.cost, row.tokens, row.agentCount, row.topModel]),
		[
			['2026-01-01', 10, 100, 2, null],
			['2026-01-03', 20, 200, 2, null],
			['2026-01-10', 5, 50, 1, null],
		],
	);

	const claude = periodRows({ daily: DAILY, weekly: [], monthly: [] }, 'daily', month, 'claude');
	assert.deepEqual(
		claude.map((row) => [row.key, row.cost, row.tokens]),
		[
			['2026-01-01', 6, 60],
			['2026-01-03', 15, 150],
		],
	);
	assert.deepEqual(
		periodRows({ daily: DAILY, weekly: [], monthly: [] }, 'daily', windowOf('7'), 'gemini'),
		[],
	);
});

void test('includes Weekly and Monthly buckets only where they overlap the window', () => {
	const week = windowOf('7');
	const weekly = periodRows(
		{ daily: DAILY, weekly: WEEKLY, monthly: MONTHLY },
		'weekly',
		week,
		'all',
	);
	assert.deepEqual(
		weekly.map((row) => [row.key, row.cost, row.tokens, row.agentCount, row.topModel]),
		[
			['2025-12-29', 20, 200, 2, 'sonnet'],
			['2026-01-05', 7, 70, 1, 'gpt'],
		],
	);

	const edgeWeekly: DailyRow[] = [
		{ period: '2025-12-29', totalCost: 1 },
		{ period: '2025-12-28', totalCost: 1 },
		{ period: '2026-01-10', totalCost: 1 },
		{ period: '2026-01-11', totalCost: 1 },
	];
	assert.deepEqual(
		periodRows(
			{ daily: [], weekly: edgeWeekly, monthly: [] },
			'weekly',
			week,
			'all',
		).map((row) => row.key),
		['2025-12-29', '2026-01-10'],
	);

	assert.deepEqual(
		periodRows(
			{ daily: DAILY, weekly: WEEKLY, monthly: MONTHLY },
			'monthly',
			week,
			'all',
		).map((row) => row.key),
		['2026-01'],
	);
	assert.deepEqual(
		periodRows(
			{ daily: DAILY, weekly: WEEKLY, monthly: MONTHLY },
			'monthly',
			windowOf('30'),
			'all',
		).map((row) => row.key),
		['2025-12', '2026-01'],
	);
	assert.deepEqual(
		periodRows(
			{ daily: DAILY, weekly: WEEKLY, monthly: MONTHLY },
			'monthly',
			windowOf('all'),
			'all',
		).map((row) => row.key),
		['2026-01'],
	);
});

void test('extracts one Agent per table row and orders its breakdown by Cost', () => {
	const claude = periodRows(
		{ daily: DAILY, weekly: WEEKLY, monthly: MONTHLY },
		'weekly',
		windowOf('7'),
		'claude',
	);
	assert.deepEqual(
		claude.map((row) => [row.key, row.cost, row.tokens, row.topModel]),
		[['2025-12-29', 15, 150, 'claude-opus']],
	);
	assert.deepEqual(
		claude[0]?.models.map((model) => model.modelName),
		['claude-opus', 'claude-sonnet'],
	);
	assert.deepEqual(claude[0]?.models[0], {
		modelName: 'claude-opus',
		cost: 10,
		tokens: 8,
		inputTokens: 6,
		outputTokens: 2,
		cacheCreationTokens: 0,
		cacheReadTokens: 0,
		missingPricing: false,
		estimatedPricing: false,
	});
});

void test('lists Sessions by last activity, filtered by window and Agent', () => {
	const month = sessionRows(SESSIONS, windowOf('30'), '30', 'all');
	assert.equal(month.total, 3);
	assert.deepEqual(
		month.rows.map((row) => row.id),
		['s2', 's1', 's3'],
	);

	const claude = sessionRows(SESSIONS, windowOf('30'), '30', 'claude');
	assert.equal(claude.total, 2);
	assert.deepEqual(
		claude.rows.map((row) => row.id),
		['s1', 's3'],
	);
	assert.deepEqual(
		claude.rows.find((row) => row.id === 's1')?.models.map((model) => model.modelName),
		['a', 'b'],
	);

	const allTime = sessionRows(SESSIONS, windowOf('all'), 'all', 'all');
	assert.deepEqual(
		allTime.rows.map((row) => row.id),
		['s2', 's1', 's3', 's4'],
	);
	assert.equal(allTime.rows.at(-1)?.day, '');

	const upperBound = SESSIONS[4];
	assert.ok(upperBound !== undefined);
	assert.equal(sessionRows([upperBound], windowOf('7'), '7', 'all').total, 0);
});

void test('caps Sessions at 50 and reports the filtered total', () => {
	const many: SessionRow[] = Array.from({ length: 55 }, (_, index) => ({
		period: `session-${String(index).padStart(3, '0')}`,
		agent: 'claude',
		totalCost: index,
		metadata: {
			lastActivity: new Date(Date.UTC(2026, 0, 5, 1, 0, 55 - index)).toISOString(),
		},
	}));
	const list = sessionRows(many, windowOf('30'), '30', 'all');
	assert.equal(list.total, 55);
	assert.equal(list.rows.length, 50);
	assert.equal(list.rows[0]?.id, 'session-000');
	assert.equal(list.rows[49]?.id, 'session-049');

	const small = sessionRows(SESSIONS.slice(0, 2), windowOf('30'), '30', 'all');
	assert.equal(small.total, 2);
	assert.equal(small.rows.length, 2);
});

void test('shortens long Session ids from both ends', () => {
	assert.equal(shortSessionId('short-id'), 'short-id');
	assert.equal(shortSessionId('1234567890abcdefXYZ'), '12345678…fXYZ');
	assert.equal(
		sessionRows(
			[
				{
					period: '1234567890abcdefXYZ',
					agent: 'claude',
					metadata: { lastActivity: '2026-01-05T10:00:00Z' },
				},
			],
			windowOf('30'),
			'30',
			'all',
		).rows[0]?.shortId,
		'12345678…fXYZ',
	);
});

void test('round-trips range, agent, and view through the URL', () => {
	assert.deepEqual(parseState('?range=7&agent=claude&view=weekly'), {
		range: '7',
		agent: 'claude',
		view: 'weekly',
	});
	assert.deepEqual(parseState('?range=999&agent=%20&view=nope'), DEFAULT_STATE);
	assert.deepEqual(parseState(''), DEFAULT_STATE);
	assert.deepEqual(parseState('?range=999&agent=claude'), {
		...DEFAULT_STATE,
		agent: 'claude',
	});

	assert.equal(stateToQuery(DEFAULT_STATE), '');
	assert.equal(
		stateToQuery({ range: '90', agent: 'codex', view: 'sessions' }),
		'?range=90&agent=codex&view=sessions',
	);
	const state: UsageState = { range: 'all', agent: 'pi', view: 'monthly' };
	assert.deepEqual(parseState(stateToQuery(state)), state);
});
