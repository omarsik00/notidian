import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGraph } from '../src/graph/buildGraph.ts';
import { displayTitle, isRecent, RECENT_DAYS } from '../src/graph/pageLook.ts';
import { buildRows } from '../src/graph/rows.ts';
import type { PageRecord } from '../src/graph/types.ts';
import { summarizePage } from '../src/notion/pageMapping.ts';

const page = (id: string, extra: Partial<PageRecord> = {}): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });
const DAY = 24 * 60 * 60 * 1000;

test('아이콘: 이모지 아이콘만 저장하고, 사진·업로드·사용자 지정 아이콘은 쓰지 않는다(F-45)', () => {
  const base = { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', parent: { type: 'workspace', workspace: true }, properties: {} };
  assert.equal(summarizePage({ ...base, icon: { type: 'emoji', emoji: '📋' } })?.icon, '📋');
  assert.equal(summarizePage({ ...base, icon: { type: 'external', external: { url: 'https://example.com/a.png' } } })?.icon, undefined);
  assert.equal(summarizePage({ ...base, icon: { type: 'file', file: { url: 'https://s3/x.png' } } })?.icon, undefined);
  assert.equal(summarizePage({ ...base, icon: { type: 'custom_emoji', custom_emoji: { id: 'x', name: 'n', url: 'https://x' } } })?.icon, undefined);
  assert.equal(summarizePage({ ...base, icon: null })?.icon, undefined);
});

test('아이콘: 이름표·목록 제목 앞에 붙는다(F-45)', () => {
  assert.equal(displayTitle({ title: '회의 메모', icon: '📋' }), '📋 회의 메모');
  assert.equal(displayTitle({ title: '회의 메모' }), '회의 메모');
  const graph = buildGraph([page('a', { title: '회의 메모', icon: '📋', lastEdited: '2026-11-30T00:00:00.000Z' }), page('b')], [{ from: 'a', to: 'b' }], { hierarchy: false });
  const a = graph.nodes.find((node) => node.id === 'a');
  assert.equal(a?.icon, '📋');
  assert.equal(a?.lastEdited, '2026-11-30T00:00:00.000Z');
  assert.equal(buildRows(graph).find((row) => row.id === 'a')?.icon, '📋');
});

test('최근 수정: 7일 안이면 표시, 수정 시각을 모르면 표시 없음(F-46)', () => {
  const now = Date.parse('2026-12-01T12:00:00.000Z');
  assert.equal(RECENT_DAYS, 7);
  assert.equal(isRecent('2026-12-01T11:00:00.000Z', now), true);
  assert.equal(isRecent(new Date(now - 7 * DAY + 60_000).toISOString(), now), true);
  assert.equal(isRecent(new Date(now - 7 * DAY - 60_000).toISOString(), now), false);
  assert.equal(isRecent('', now), false);
  assert.equal(isRecent(undefined, now), false);
  assert.equal(isRecent('잘못된 값', now), false);
});
