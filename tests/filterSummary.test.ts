import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeFilters, kindCounts, NO_FILTERS } from '../src/graph/filterSummary.ts';
import type { PageRecord } from '../src/graph/types.ts';

const page = (id: string, extra: Partial<PageRecord> = {}): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });

test('점 종류 개수: 페이지·DB 항목·읽을 수 없음. 페이지가 아닌 대상(DB 등)은 세지 않는다(F-58)', () => {
  const pages = [page('a'), page('b'), page('c', { kind: 'dbItem' }), page('d', { status: 'unreadable', unreadableReason: 'forbidden' }), page('e', { kind: 'dbItem', status: 'unreadable' }), page('f', { status: 'unreadable', unreadableReason: 'not-a-page' })];
  assert.deepEqual(kindCounts(pages), { page: 2, dbItem: 1, unreadable: 2 });
});

test('켜진 필터: 숨기는 것만 센다(레이어·색은 더하는 것이라 빼고), 이름은 지도에 보이는 말로(F-58·G7)', () => {
  assert.deepEqual(activeFilters(NO_FILTERS), []);
  assert.deepEqual(
    activeFilters({ hiddenKinds: ['page', 'unreadable'], hiddenLinks: 2, isolated: true, periodDays: 7, local: true }),
    ['페이지 숨김', '읽을 수 없는 페이지 숨김', '선 2종류 숨김', '연결 없는 페이지 숨김', '최근 7일', '주변만'],
  );
  assert.deepEqual(activeFilters({ ...NO_FILTERS, periodDays: 365 }), ['최근 1년']);
  assert.deepEqual(activeFilters({ ...NO_FILTERS, hiddenKinds: ['dbItem'] }), ['DB 항목 숨김']);
});
