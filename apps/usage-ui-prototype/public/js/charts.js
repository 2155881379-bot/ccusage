import { esc, fmtDay, money, moneyShort } from './format.js';

export function areaChart(points, { height = 220, color = '#c2410c', compare = null } = {}) {
	if (!points.length) return '<p class="empty">No data in this range.</p>';
	const width = 900;
	const pad = { top: 16, right: 16, bottom: 28, left: 58 };
	const innerW = width - pad.left - pad.right;
	const innerH = height - pad.top - pad.bottom;
	const allValues = compare
		? [...points.map((point) => point.value), ...compare]
		: points.map((point) => point.value);
	const max = Math.max(...allValues, 0.01);
	const x = (index) =>
		pad.left + (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
	const y = (value) => pad.top + innerH - (value / max) * innerH;
	const lineFor = (values) =>
		values
			.map(
				(value, index) =>
					`${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`,
			)
			.join(' ');
	const line = lineFor(points.map((point) => point.value));
	const base = pad.top + innerH;
	const area = `${line} L${x(points.length - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`;
	const compareLine = compare ? lineFor(compare) : '';
	const compareArea = compare
		? `${compareLine} L${x(points.length - 1).toFixed(1)},${base} L${x(0).toFixed(1)},${base} Z`
		: '';
	const grid = [0, 0.5, 1]
		.map((ratio) => {
			const gy = pad.top + innerH * (1 - ratio);
			return `<line x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}" stroke="#e2dbcd" stroke-dasharray="3 4"/><text x="${pad.left - 8}" y="${gy + 4}" class="axis" text-anchor="end">${moneyShort(max * ratio)}</text>`;
		})
		.join('');
	const indexes = [
		...new Set([
			0,
			Math.floor((points.length - 1) / 3),
			Math.floor(((points.length - 1) * 2) / 3),
			points.length - 1,
		]),
	];
	const xLabels = indexes
		.map(
			(index) =>
				`<text x="${x(index)}" y="${height - 8}" class="axis" text-anchor="middle">${esc(fmtDay(points[index].label))}</text>`,
		)
		.join('');
	const dots = points
		.map(
			(point, index) =>
				`<circle cx="${x(index)}" cy="${y(point.value)}" r="2.5" class="dot-point"><title>${esc(fmtDay(point.label))} · ${esc(money(point.value))}${compare ? ` · all agents ${esc(money(compare[index] ?? 0))}` : ''}</title></circle>`,
		)
		.join('');
	return `<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="Cost over time">
		${grid}
		${compare ? `<path d="${compareArea}" fill="#6f675c" opacity="0.07"/><path d="${compareLine}" fill="none" stroke="#8a8175" stroke-width="1.6" stroke-dasharray="4 4"/>` : ''}
		<path d="${area}" fill="${color}" opacity="0.12"/>
		<path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>
		${dots}${xLabels}
	</svg>`;
}

export function hBarsHTML(items, { max } = {}) {
	if (!items.length) return '<p class="empty">No data.</p>';
	const top = max ?? Math.max(...items.map((item) => item.value), 0.01);
	return items
		.map(
			(item) => `<div class="hbar">
				<div class="hbar-label"><span class="dot" style="background:${item.color}"></span>${esc(item.label)}</div>
				<div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(1, (item.value / top) * 100)}%;background:${item.color}"></div></div>
				<div class="hbar-value">${esc(money(item.value))}</div>
			</div>`,
		)
		.join('');
}

export function heatmap(days, { selected = null } = {}) {
	if (!days.length) return '<p class="empty">No data in this window.</p>';
	const values = new Map(days.map((day) => [day.period, day.value]));
	const first = new Date(`${days[0].period}T00:00:00`);
	const last = new Date(`${days.at(-1).period}T00:00:00`);
	const start = new Date(first);
	start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
	const end = new Date(last);
	end.setDate(end.getDate() + (6 - ((end.getDay() + 6) % 7)));
	const weeks = Math.round((end - start) / 86_400_000 / 7) + 1;
	const cell = 15;
	const gap = 4;
	const left = 28;
	const top = 22;
	const width = left + weeks * (cell + gap);
	const height = top + 7 * (cell + gap);
	const max = Math.max(...days.map((day) => day.value), 0.01);
	const firstKey = days[0].period;
	const lastKey = days.at(-1).period;

	let cells = '';
	for (let week = 0; week < weeks; week++) {
		for (let weekday = 0; weekday < 7; weekday++) {
			const date = new Date(start);
			date.setDate(start.getDate() + week * 7 + weekday);
			const key = toKey(date);
			const inRange = key >= firstKey && key <= lastKey;
			const value = values.get(key) ?? 0;
			const ratio = Math.min(1, value / max);
			const fill = !inRange
				? 'transparent'
				: value <= 0
					? 'var(--heat-0)'
					: `rgba(194, 65, 12, ${(0.12 + 0.88 * ratio).toFixed(3)})`;
			const isSelected = selected === key;
			cells += `<rect x="${left + week * (cell + gap)}" y="${top + weekday * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${fill}" ${inRange ? `data-day="${key}"` : ''} class="heat-cell${isSelected ? ' is-selected' : ''}"><title>${key} · ${esc(money(value))}</title></rect>`;
		}
	}

	const weekdayLabels = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']
		.map((label, index) =>
			label
				? `<text x="0" y="${top + index * (cell + gap) + cell - 3}" class="heat-label">${label}</text>`
				: '',
		)
		.join('');

	let monthLabels = '';
	let lastMonth = '';
	for (let week = 0; week < weeks; week++) {
		const date = new Date(start);
		date.setDate(start.getDate() + week * 7);
		const month = date.toLocaleDateString('en-US', { month: 'short' });
		if (month !== lastMonth) {
			monthLabels += `<text x="${left + week * (cell + gap)}" y="14" class="heat-label">${month}</text>`;
			lastMonth = month;
		}
	}

	return `<svg viewBox="0 0 ${width} ${height}" class="heatmap-svg" role="img" aria-label="Daily cost heatmap">
		${weekdayLabels}${monthLabels}${cells}
	</svg>`;
}

function toKey(date) {
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${date.getFullYear()}-${month}-${day}`;
}
