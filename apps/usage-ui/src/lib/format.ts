import { browserLocale, type Locale } from './i18n.ts';

export function money(value: number | undefined): string {
	if (value === undefined || Number.isNaN(value)) return '—';
	const digits = Math.abs(value) >= 100 ? 0 : 2;
	return `$${value.toLocaleString('en-US', {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	})}`;
}

export function moneyShort(value: number): string {
	const absolute = Math.abs(value);
	if (absolute >= 1000) return `$${(value / 1000).toFixed(absolute >= 10_000 ? 0 : 1)}k`;
	if (absolute >= 100) return `$${value.toFixed(0)}`;
	return `$${value.toFixed(2)}`;
}

export function formatDay(period: string, locale: Locale = 'en'): string {
	if (period === '') return '—';
	const date = new Date(`${period}T00:00:00`);
	if (Number.isNaN(date.getTime())) return period;
	return date.toLocaleDateString(browserLocale(locale), { month: 'short', day: 'numeric' });
}

export function formatMonth(period: string, locale: Locale = 'en'): string {
	const date = new Date(`${period}-01T00:00:00`);
	if (Number.isNaN(date.getTime())) return period;
	return date.toLocaleDateString(browserLocale(locale), { month: 'short', year: 'numeric' });
}

export function percent(value: number, total: number): number {
	if (total <= 0) return 0;
	return Math.round((value / total) * 100);
}

export function tokens(value: number | undefined): string {
	const number = value ?? 0;
	const absolute = Math.abs(number);
	if (absolute >= 1e9) return `${(number / 1e9).toFixed(2)}B`;
	if (absolute >= 1e6) return `${(number / 1e6).toFixed(1)}M`;
	if (absolute >= 1e3) return `${(number / 1e3).toFixed(1)}k`;
	return String(Math.round(number));
}
