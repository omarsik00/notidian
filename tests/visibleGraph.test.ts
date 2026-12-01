import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHOW_ALL } from '../src/graph/filter.ts';
import type { PageRecord } from '../src/graph/types.ts';
import { visibleGraph } from '../src/graph/visibleGraph.ts';

const page = (id: string, extra: Partial<PageRecord> = {}): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });
const pages = [page('a'), page('b', { kind: 'dbItem', databaseId: 'db' }), page('lonely'), page('kept'), page('child', { parentPageId: 'a' })];
const links = [{ from: 'a', to: 'b' }];

test('화면 그래프: 범례·하위 페이지 선·외톨이 숨기기를 반영하고, 언급 정리 대상은 범례만 반영한다', () => {
  const all = visibleGraph(pages, links, { hierarchy: false, hidden: SHOW_ALL, hideIsolated: false, keep: [] });
  assert.equal(all.graph.nodes.length, 5);
  assert.equal(all.graph.links.length, 1);
  const withHierarchy = visibleGraph(pages, links, { hierarchy: true, hidden: SHOW_ALL, hideIsolated: false, keep: [] });
  assert.deepEqual(withHierarchy.graph.links.filter((l) => l.hierarchy).map((l) => [l.source, l.target]), [['a', 'child']], '하위 페이지 선을 켜면 상위→하위 선이 더해진다');
  assert.equal(all.rows[0]?.id, 'a', '목록은 연결 많은 순');
  const noDb = visibleGraph(pages, links, { hierarchy: true, hidden: { ...SHOW_ALL, dbItem: true }, hideIsolated: true, keep: ['kept'] });
  assert.deepEqual(noDb.graph.nodes.map((n) => n.id).sort(), ['kept'], 'DB 항목을 숨기면 a도 외톨이가 되고, 남길 페이지만 남는다');
  assert.deepEqual([...noDb.kindVisible].sort(), ['a', 'child', 'kept', 'lonely'], '언급 정리 대상은 외톨이 숨기기를 반영하지 않는다');
});

test('기간 필터: 그 기간 안에 고친 페이지만, 날짜 없는(읽을 수 없는) 점은 빼고, 지금·고른 페이지는 남긴다. 연결 수는 다시 센다(C2)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.parse('2026-12-01T00:00:00Z');
  const ago = (days: number): string => new Date(now - days * DAY).toISOString();
  const dated = [
    page('fresh', { lastEdited: ago(2) }),
    page('month', { lastEdited: ago(20) }),
    page('old', { lastEdited: ago(400) }),
    page('current', { lastEdited: ago(400) }),
    page('locked', { status: 'unreadable' }),
  ];
  const datedLinks = [{ from: 'fresh', to: 'old' }, { from: 'fresh', to: 'month' }, { from: 'month', to: 'locked' }];
  const base = { hierarchy: false, hidden: SHOW_ALL, hideIsolated: false, keep: ['current', null], now };
  const ids = (days?: number): string[] => visibleGraph(dated, datedLinks, { ...base, editedDays: days }).graph.nodes.map((n) => n.id).sort();
  assert.deepEqual(ids(), ['current', 'fresh', 'locked', 'month', 'old'], '기본은 전체');
  assert.deepEqual(ids(7), ['current', 'fresh']);
  assert.deepEqual(ids(30), ['current', 'fresh', 'month']);
  const month = visibleGraph(dated, datedLinks, { ...base, editedDays: 30 });
  assert.equal(month.graph.nodes.find((n) => n.id === 'fresh')?.degree, 1, '빠진 old와의 연결은 세지 않는다');
  assert.deepEqual([...month.kindVisible].sort(), ['current', 'fresh', 'month', 'old'], '언급 정리 대상은 기간 필터를 반영하지 않는다');
  assert.deepEqual(visibleGraph(dated, datedLinks, { ...base, editedDays: 7, hideIsolated: true }).graph.nodes.map((n) => n.id).sort(), ['current'], '기간으로 이웃이 빠지면 외톨이 숨기기에도 걸린다(남길 페이지는 남음)');
});
