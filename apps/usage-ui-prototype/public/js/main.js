import { fetchUsage } from './api.js';
import { renderSwitcher } from './switcher.js';
import * as commandCenter from './variants/a-command-center.js';
import * as workbench from './variants/b-workbench.js';
import * as calendar from './variants/c-calendar.js';
import * as synthesis from './variants/d-synthesis.js';

const VARIANTS = [
	['A', 'Command Center', commandCenter],
	['B', 'Workbench', workbench],
	['C', 'Calendar', calendar],
	['D', 'Combined', synthesis],
];

const app = document.getElementById('app');
let data = null;

function currentKey() {
	const key = (new URLSearchParams(location.search).get('variant') ?? 'D').toUpperCase();
	return VARIANTS.some(([variantKey]) => variantKey === key) ? key : 'D';
}

async function refresh() {
	app.innerHTML = '<div class="loading">Refreshing usage data…</div>';
	try {
		data = await fetchUsage(true);
		paint();
	} catch (error) {
		app.innerHTML = `<div class="error"><h2>Could not refresh</h2><pre>${escape(error.message)}</pre></div>`;
	}
}

function paint() {
	const key = currentKey();
	const [, , variant] = VARIANTS.find(([variantKey]) => variantKey === key);
	app.innerHTML = '';
	const host = document.createElement('div');
	host.className = `variant variant-${key.toLowerCase()}`;
	app.appendChild(host);
	variant.render(host, { data, refresh });
	renderSwitcher(
		key,
		VARIANTS.map(([variantKey, name]) => [variantKey, name]),
		(next) => {
			const url = new URL(location.href);
			url.searchParams.set('variant', next);
			history.replaceState(null, '', url);
			paint();
		},
	);
}

async function boot() {
	app.innerHTML = '<div class="loading">Loading usage data from the local ccusage CLI…</div>';
	try {
		data = await fetchUsage(false);
		paint();
	} catch (error) {
		app.innerHTML = `<div class="error"><h2>Could not load usage data</h2><pre>${escape(error.message)}</pre><p>Run this prototype with <code>just ui-prototype</code>, or set <code>CCUSAGE_BIN</code> to a built ccusage binary.</p></div>`;
	}
}

function escape(text) {
	return String(text)
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;');
}

boot();
