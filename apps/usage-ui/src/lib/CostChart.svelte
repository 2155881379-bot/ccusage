<script lang="ts">
	import type { DailyPoint } from './derive.ts';
	import { formatDay, money, moneyShort } from './format.ts';

	type Props = {
		primary: DailyPoint[];
		compare?: DailyPoint[] | null;
		color: string;
		label: string;
		compareLabel: string;
		height?: number;
	};

	let { primary, compare = null, color, label, compareLabel, height = 220 }: Props = $props();

	const WIDTH = 900;
	const PAD = { top: 16, right: 16, bottom: 28, left: 58 };
	const innerWidth = $derived(WIDTH - PAD.left - PAD.right);
	const innerHeight = $derived(height - PAD.top - PAD.bottom);
	const base = $derived(PAD.top + innerHeight);
	const max = $derived(
		Math.max(0.01, ...primary.map((point) => point.cost), ...(compare?.map((point) => point.cost) ?? [])),
	);
	const xAt = $derived((index: number) =>
		PAD.left +
		(primary.length === 1 ? innerWidth / 2 : (index / (primary.length - 1)) * innerWidth),
	);
	const yAt = $derived(
		(value: number) => PAD.top + innerHeight - (value / max) * innerHeight,
	);
	const line = $derived(pathFor(primary.map((point) => point.cost)));
	const area = $derived(
		`${line} L${xAt(primary.length - 1).toFixed(1)},${base.toFixed(1)} L${xAt(0).toFixed(1)},${base.toFixed(1)} Z`,
	);
	const compareLine = $derived(
		compare === null ? '' : pathFor(compare.map((point) => point.cost)),
	);
	const compareArea = $derived(
		compare === null
			? ''
			: `${compareLine} L${xAt(primary.length - 1).toFixed(1)},${base.toFixed(1)} L${xAt(0).toFixed(1)},${base.toFixed(1)} Z`,
	);
	const gridLines = $derived(
		[0, 0.5, 1].map((ratio) => ({
			y: PAD.top + innerHeight * (1 - ratio),
			label: moneyShort(max * ratio),
		})),
	);
	const tickIndexes = $derived(
		primary.length <= 1
			? [0]
			: [
					...new Set([
						0,
						Math.floor((primary.length - 1) / 3),
						Math.floor(((primary.length - 1) * 2) / 3),
						primary.length - 1,
					]),
				],
	);
	const ariaLabel = $derived(
		`Daily cost for ${label} from ${formatDay(primary[0]?.day ?? '')} to ${formatDay(primary.at(-1)?.day ?? '')}${compare === null ? '' : `, compared with ${compareLabel}`}`,
	);

	function pathFor(values: number[]): string {
		return values
			.map(
				(value, index) =>
					`${index === 0 ? 'M' : 'L'}${xAt(index).toFixed(1)},${yAt(value).toFixed(1)}`,
			)
			.join(' ');
	}

	function dayAt(index: number): string {
		return primary[index]?.day ?? '';
	}
</script>

{#if primary.length === 0}
	<p class="empty">No data in this window.</p>
{:else}
	<svg viewBox="0 0 {WIDTH} {height}" class="chart" role="img" aria-label={ariaLabel}>
		{#each gridLines as grid (grid.y)}
			<line
				x1={PAD.left}
				y1={grid.y}
				x2={WIDTH - PAD.right}
				y2={grid.y}
				stroke="#e2dbcd"
				stroke-dasharray="3 4"
			/>
			<text x={PAD.left - 8} y={grid.y + 4} class="axis" text-anchor="end">{grid.label}</text>
		{/each}

		{#if compare !== null}
			<path d={compareArea} fill="#6f675c" opacity="0.06" />
			<path
				d={compareLine}
				fill="none"
				stroke="#8a8175"
				stroke-width="1.6"
				stroke-dasharray="4 4"
			/>
		{/if}

		<path d={area} fill={color} opacity="0.12" />
		<path d={line} fill="none" stroke={color} stroke-width="2.2" stroke-linejoin="round" />

		{#each primary as point, index (point.day)}
			<circle cx={xAt(index)} cy={yAt(point.cost)} r="2.5" class="point">
				<title>
					{formatDay(point.day)} · {label}{' '}{money(point.cost)}{#if compare !== null}{' · '}{compareLabel}{' '}{money(compare[index]?.cost ?? 0)}{/if}
				</title>
			</circle>
		{/each}

		{#each tickIndexes as index (index)}
			<text x={xAt(index)} y={height - 8} class="axis" text-anchor="middle">
				{formatDay(dayAt(index))}
			</text>
		{/each}
	</svg>
{/if}

<style>
	.chart {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}

	.axis {
		fill: var(--muted);
		font-family: var(--mono);
		font-size: 10px;
	}

	.point {
		fill: var(--panel);
		stroke: var(--ink);
		stroke-width: 0.8;
	}

	.empty {
		color: var(--muted);
		font-style: italic;
	}
</style>
