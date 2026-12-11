const LABELS = {
	amp: 'Amp',
	antigravity: 'Antigravity',
	claude: 'Claude Code',
	cline: 'Cline',
	codebuff: 'Codebuff',
	codex: 'Codex',
	copilot: 'GitHub Copilot CLI',
	droid: 'Droid',
	dsh: 'DeepSeek Harness',
	gemini: 'Gemini CLI',
	goose: 'Goose',
	grok: 'Grok Build CLI',
	hermes: 'Hermes Agent',
	kilo: 'Kilo',
	kimi: 'Kimi',
	openclaw: 'OpenClaw',
	opencode: 'OpenCode',
	pi: 'pi-agent',
	qwen: 'Qwen',
	zcode: 'ZCode',
};

const COLORS = {
	amp: '#be123c',
	antigravity: '#0f766e',
	claude: '#c2410c',
	cline: '#7c3aed',
	codebuff: '#0369a1',
	codex: '#2f7d5a',
	copilot: '#4b5563',
	droid: '#a16207',
	dsh: '#2563eb',
	gemini: '#9333ea',
	goose: '#b45309',
	grok: '#334155',
	hermes: '#15803d',
	kilo: '#c026d3',
	kimi: '#0891b2',
	openclaw: '#dc2626',
	opencode: '#6d28d9',
	pi: '#db2777',
	qwen: '#ea580c',
	zcode: '#0d9488',
};

export function agentLabel(id) {
	if (!id) return '—';
	return LABELS[id] ?? String(id).replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function agentColor(id) {
	if (COLORS[id]) return COLORS[id];
	let hash = 0;
	for (const character of String(id)) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
	return `hsl(${hash % 360} 55% 42%)`;
}

export function money(value) {
	if (value == null || Number.isNaN(Number(value))) return '—';
	const number = Number(value);
	const digits = Math.abs(number) >= 100 ? 0 : 2;
	return `$${number.toLocaleString('en-US', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	})}`;
}

export function moneyShort(value) {
	const number = Number(value) || 0;
	const absolute = Math.abs(number);
	if (absolute >= 1000) return `$${(number / 1000).toFixed(absolute >= 10_000 ? 0 : 1)}k`;
	if (absolute >= 100) return `$${number.toFixed(0)}`;
	return `$${number.toFixed(2)}`;
}

export function tokens(value) {
	const number = Number(value) || 0;
	const absolute = Math.abs(number);
	if (absolute >= 1e9) return `${(number / 1e9).toFixed(2)}B`;
	if (absolute >= 1e6) return `${(number / 1e6).toFixed(1)}M`;
	if (absolute >= 1e3) return `${(number / 1e3).toFixed(1)}k`;
	return String(Math.round(number));
}

export function fmtDay(key) {
	if (!key) return '—';
	const text = String(key);
	const iso =
		text.length === 7 ? `${text}-01T00:00:00` : text.length === 10 ? `${text}T00:00:00` : text;
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return text;
	return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function dayKey(value) {
	if (!value) return '';
	const text = String(value);
	return text.length >= 10 ? text.slice(0, 10) : text;
}

export function shortId(id) {
	const text = String(id ?? '');
	return text.length > 16 ? `${text.slice(0, 8)}…${text.slice(-4)}` : text;
}

export function esc(value) {
	return String(value ?? '')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}
