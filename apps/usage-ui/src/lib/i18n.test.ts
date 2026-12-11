import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserLocale, getDict, readLocale, type Dict } from './i18n.ts';

function shape(dict: Dict): string[] {
	return Object.keys(dict).sort();
}

void test('the zh dictionary mirrors every en entry', () => {
	assert.deepEqual(shape(getDict('zh')), shape(getDict('en')));
});

void test('falls back to English unless the browser prefers Chinese', () => {
	assert.equal(readLocale(null, 'en-US'), 'en');
	assert.equal(readLocale(null, 'zh-CN'), 'zh');
	assert.equal(readLocale(null, 'ZH-tw'), 'zh');
	assert.equal(readLocale(null, 'fr-FR'), 'en');
	assert.equal(readLocale('zh', 'en-US'), 'zh');
	assert.equal(readLocale('bogus', 'zh-CN'), 'zh');
	assert.equal(readLocale('bogus', 'en-US'), 'en');
});

void test('translates shared phrases and interpolation', () => {
	const zh = getDict('zh');
	assert.equal(zh.refresh, '刷新');
	assert.equal(zh.tabs.daily, '每日');
	assert.equal(zh.tabs.sessions, '会话');
	assert.equal(zh.rangeDays(30), '近 30 天');
	assert.equal(zh.showingOf(50, 108), '显示 50 / 108');
	assert.equal(zh.agentsCount(1), '1 个代理');

	const en = getDict('en');
	assert.equal(en.rangeDays(7), 'Last 7d');
	assert.equal(en.showingOf(50, 108), 'showing 50 of 108');
	assert.equal(en.chartAria('All agents', 'Jan 1', 'Jan 10', null), 'Daily cost for All agents from Jan 1 to Jan 10');
	assert.equal(en.chartAria('Claude Code', 'Jan 1', 'Jan 10', 'All agents'), 'Daily cost for Claude Code from Jan 1 to Jan 10, compared with All agents');
});

void test('maps each locale to a BCP-47 tag for date formatting', () => {
	assert.equal(browserLocale('en'), 'en-US');
	assert.equal(browserLocale('zh'), 'zh-CN');
});
