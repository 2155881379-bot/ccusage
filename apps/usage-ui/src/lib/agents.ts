const LABELS: Record<string, string> = {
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

const COLORS: Record<string, string> = {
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

export function agentLabel(id: string): string {
	if (id === '') return '—';
	return LABELS[id] ?? id.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function agentColor(id: string): string {
	const known = COLORS[id];
	if (known !== undefined) return known;
	let hash = 0;
	for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
	return `hsl(${hash % 360} 55% 42%)`;
}
