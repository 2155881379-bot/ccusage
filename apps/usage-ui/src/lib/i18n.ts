import type { ViewKey } from './derive.ts';

export type Locale = 'en' | 'zh';

export const LOCALES: readonly (readonly [Locale, string])[] = [
	['en', 'EN'],
	['zh', '中文'],
];

export const LOCALE_STORAGE_KEY = 'ccusage-usage-ui-locale';

const BROWSER_LOCALES: Record<Locale, string> = { en: 'en-US', zh: 'zh-CN' };

export function browserLocale(locale: Locale): string {
	return BROWSER_LOCALES[locale];
}

export function readLocale(saved: string | null, browser: string): Locale {
	if (saved === 'en' || saved === 'zh') return saved;
	return browser.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export type Dict = {
	language: string;
	appName: string;
	appSubtitle: string;
	range: string;
	agents: string;
	allAgents: string;
	tableView: string;
	kpiSection: string;
	tabs: Record<ViewKey, string>;
	refresh: string;
	refreshing: string;
	rangeAll: string;
	rangeDays(days: number): string;
	days(days: number): string;
	daysWithUsage(days: number): string;
	acrossDays(days: number): string;
	rows(rows: number): string;
	agentsCount(count: number): string;
	sessionsCount(count: number): string;
	showingOf(shown: number, total: number): string;
	percentOfAll(percent: number, cost: string): string;
	ofTotal(total: string): string;
	allAgentsAverage(cost: string): string;
	tokensSuffix: string;
	errorTitle: string;
	commandPrefix: string;
	ccusageHint: string;
	retry: string;
	loading: string;
	noDailyRows: string;
	kpiNoDaily: string;
	emptyWindow: string;
	noUsageNotice(agent: string, range: string): string;
	showAllAgents: string;
	costPerDay: string;
	noUsageInWindow: string;
	chartNoData: string;
	costByAgent: string;
	noAgents: string;
	topModels: string;
	unpriced: string;
	estimatedTitle: string;
	estBadge: string;
	noModels: string;
	sessions: string;
	noSessions: string;
	detailTitle(view: string): string;
	noRows: string;
	modelBreakdown: string;
	noModelRow: string;
	noModelSession: string;
	sessionDetail: string;
	sessionIdLabel: string;
	modelsByCost: string;
	closeSession: string;
	inclCache: string;
	withActivity: string;
	colPeriod: string;
	colAgent: string;
	colCost: string;
	colTokens: string;
	colSession: string;
	colLastActivity: string;
	colModel: string;
	colTopModel: string;
	colInput: string;
	colOutput: string;
	colCacheRead: string;
	kpiCost: string;
	kpiTokens: string;
	kpiSessions: string;
	kpiAvgDay: string;
	chartAria(label: string, start: string, end: string, compare: string | null): string;
	turnsTab: string;
	overviewTab: string;
	turnsTitle: string;
	turnsLoading: string;
	turnsEmpty: string;
	turnsUnattributed: string;
	turnsSourceMagpie: string;
	turnsSourceTranscript: string;
	turnsUnavailableNote: string;
	turnsNoMagpieNote: string;
	turnsNoRequests: string;
	colRequests: string;
	colTime: string;
	colThinking: string;
	colProvider: string;
	colLatency: string;
	colTtft: string;
	colStatus: string;
	badgeAutoCall: string;
	requestCount(count: number): string;
};

const en: Dict = {
	language: 'Language',
	appName: 'Usage',
	appSubtitle: 'Local usage from the ccusage CLI',
	range: 'Range',
	agents: 'Agents',
	allAgents: 'All agents',
	tableView: 'Table view',
	kpiSection: 'Usage totals',
	tabs: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', sessions: 'Sessions' },
	refresh: 'Refresh',
	refreshing: 'Refreshing…',
	rangeAll: 'All time',
	rangeDays: (days) => `Last ${days}d`,
	days: (days) => `${days} ${days === 1 ? 'day' : 'days'}`,
	daysWithUsage: (days) => `${days} ${days === 1 ? 'day' : 'days'} with usage`,
	acrossDays: (days) => `across ${days} ${days === 1 ? 'day' : 'days'}`,
	rows: (rows) => `${rows} ${rows === 1 ? 'row' : 'rows'}`,
	agentsCount: (count) => `${count} ${count === 1 ? 'agent' : 'agents'}`,
	sessionsCount: (count) => `${count} ${count === 1 ? 'session' : 'sessions'}`,
	showingOf: (shown, total) => `showing ${shown} of ${total}`,
	percentOfAll: (percent, cost) => `${percent}% of ${cost}`,
	ofTotal: (total) => `of ${total}`,
	allAgentsAverage: (cost) => `all agents ${cost}`,
	tokensSuffix: 'tokens',
	errorTitle: 'Could not read usage',
	commandPrefix: 'Command: ',
	ccusageHint: 'Set CCUSAGE_BIN to point at a ccusage binary, then retry.',
	retry: 'Retry',
	loading: 'Reading usage from ccusage…',
	noDailyRows: 'The ccusage CLI returned no daily usage rows.',
	kpiNoDaily: 'no daily usage',
	emptyWindow: 'No usage in this window. Refresh to read the CLI again.',
	noUsageNotice: (agent, range) =>
		`${agent} has no recorded usage in ${range}. Choose another range or go back to all agents.`,
	showAllAgents: 'Show all agents',
	costPerDay: 'Cost per day',
	noUsageInWindow: 'No usage in this window.',
	chartNoData: 'No data in this window.',
	costByAgent: 'Cost by agent',
	noAgents: 'No agents in this window.',
	topModels: 'Top models',
	unpriced: 'unpriced',
	estimatedTitle: 'estimated pricing',
	estBadge: 'est.',
	noModels: 'No model data for this selection.',
	sessions: 'Sessions',
	noSessions: 'No sessions in this range.',
	detailTitle: (view) => `${view} detail`,
	noRows: 'No rows in this range.',
	modelBreakdown: 'Model breakdown',
	noModelRow: 'No model data for this row.',
	noModelSession: 'No model data for this session.',
	sessionDetail: 'Session detail',
	sessionIdLabel: 'Session id',
	modelsByCost: 'Models by cost',
	closeSession: 'Close session detail',
	inclCache: 'incl. cache',
	withActivity: 'with activity',
	colPeriod: 'Date',
	colAgent: 'Agent',
	colCost: 'Cost',
	colTokens: 'Tokens',
	colSession: 'Session',
	colLastActivity: 'Last activity',
	colModel: 'Model',
	colTopModel: 'Top model',
	colInput: 'Input',
	colOutput: 'Output',
	colCacheRead: 'Cache read',
	turnsTab: 'Turns',
	overviewTab: 'Overview',
	turnsTitle: 'Turns',
	turnsLoading: 'Loading turns…',
	turnsEmpty: 'No turns recorded for this session.',
	turnsUnattributed: 'Unattributed calls (before the first saved prompt)',
	turnsSourceMagpie: 'Cost from magpie actual routing',
	turnsSourceTranscript: 'No magpie data — transcript stats',
	turnsUnavailableNote: 'Could not reach magpie — transcript stats',
	turnsNoMagpieNote: 'No magpie data for this session — transcript stats',
	turnsNoRequests: 'No magpie calls recorded in this turn.',
	colRequests: 'Calls',
	colTime: 'Time',
	colThinking: 'Thinking',
	colProvider: 'Provider',
	colLatency: 'Latency',
	colTtft: 'TTFT',
	colStatus: 'Status',
	badgeAutoCall: 'auto',
	requestCount: (count) => `${count} ${count === 1 ? 'call' : 'calls'}`,
	kpiCost: 'Cost',
	kpiTokens: 'Tokens',
	kpiSessions: 'Sessions',
	kpiAvgDay: 'Avg / day',
	chartAria: (label, start, end, compare) =>
		`Daily cost for ${label} from ${start} to ${end}${compare === null ? '' : `, compared with ${compare}`}`,
};

const zh: Dict = {
	language: '语言',
	appName: '用量',
	appSubtitle: '来自 ccusage CLI 的本地用量',
	range: '范围',
	agents: '代理',
	allAgents: '全部代理',
	tableView: '表格视图',
	kpiSection: '用量合计',
	tabs: { daily: '每日', weekly: '每周', monthly: '每月', sessions: '会话' },
	refresh: '刷新',
	refreshing: '刷新中…',
	rangeAll: '全部时间',
	rangeDays: (days) => `近 ${days} 天`,
	days: (days) => `${days} 天`,
	daysWithUsage: (days) => `${days} 天有用量`,
	acrossDays: (days) => `按 ${days} 天平均`,
	rows: (rows) => `${rows} 行`,
	agentsCount: (count) => `${count} 个代理`,
	sessionsCount: (count) => `${count} 个会话`,
	showingOf: (shown, total) => `显示 ${shown} / ${total}`,
	percentOfAll: (percent, cost) => `占 ${cost} 的 ${percent}%`,
	ofTotal: (total) => `共 ${total}`,
	allAgentsAverage: (cost) => `全部代理 ${cost}`,
	tokensSuffix: 'Token',
	errorTitle: '无法读取用量',
	commandPrefix: '命令：',
	ccusageHint: '请将 CCUSAGE_BIN 指向 ccusage 可执行文件，然后重试。',
	retry: '重试',
	loading: '正在从 ccusage 读取用量…',
	noDailyRows: 'ccusage CLI 没有返回每日用量数据。',
	kpiNoDaily: '暂无每日用量',
	emptyWindow: '此窗口内没有用量，请刷新以重新读取 CLI。',
	noUsageNotice: (agent, range) => `${agent}在${range}内没有记录用量。请选择其他范围，或返回全部代理。`,
	showAllAgents: '显示全部代理',
	costPerDay: '每日费用',
	noUsageInWindow: '此窗口内没有用量。',
	chartNoData: '此窗口内没有数据。',
	costByAgent: '各代理费用',
	noAgents: '此窗口内没有代理。',
	topModels: '用量最高的模型',
	unpriced: '未定价',
	estimatedTitle: '估算价格',
	estBadge: '估价',
	noModels: '当前选择没有模型数据。',
	sessions: '会话',
	noSessions: '此范围内没有会话。',
	detailTitle: (view) => `${view}明细`,
	noRows: '此范围内没有行。',
	modelBreakdown: '模型明细',
	noModelRow: '该行没有模型数据。',
	noModelSession: '该会话没有模型数据。',
	sessionDetail: '会话明细',
	sessionIdLabel: '会话 ID',
	modelsByCost: '按费用排列的模型',
	closeSession: '关闭会话明细',
	inclCache: '含缓存',
	withActivity: '有活动',
	colPeriod: '日期',
	colAgent: '代理',
	colCost: '费用',
	colTokens: 'Tokens',
	colSession: '会话',
	colLastActivity: '最近活动',
	colModel: '模型',
	colTopModel: '主要模型',
	colInput: '输入',
	colOutput: '输出',
	colCacheRead: '缓存读取',
	turnsTab: '轮次',
	overviewTab: '概览',
	turnsTitle: '轮次',
	turnsLoading: '正在加载轮次…',
	turnsEmpty: '该会话没有记录轮次。',
	turnsUnattributed: '未归属调用（首条保存的对话之前）',
	turnsSourceMagpie: '费用来自 magpie 实际路由',
	turnsSourceTranscript: '无 magpie 数据——transcript 统计',
	turnsUnavailableNote: '无法连接 magpie——显示 transcript 统计',
	turnsNoMagpieNote: '该会话无 magpie 数据——显示 transcript 统计',
	turnsNoRequests: '该轮次没有记录 magpie 调用。',
	colRequests: '调用',
	colTime: '时间',
	colThinking: '思维',
	colProvider: '提供商',
	colLatency: '耗时',
	colTtft: '首字延迟',
	colStatus: '状态',
	badgeAutoCall: '自动',
	requestCount: (count) => `${count} 次调用`,
	kpiCost: '费用',
	kpiTokens: 'Tokens',
	kpiSessions: '会话',
	kpiAvgDay: '日均',
	chartAria: (label, start, end, compare) =>
		`${label} 的每日费用，从 ${start} 到 ${end}${compare === null ? '' : `，与 ${compare} 对比`}`,
};

export function getDict(locale: Locale): Dict {
	return locale === 'zh' ? zh : en;
}
