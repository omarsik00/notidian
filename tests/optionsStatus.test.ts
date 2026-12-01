import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoRefreshText, statusOf } from '../src/extension/options/status.ts';
import { unreadableSummary } from '../src/extension/options/view.ts';
import type { PageRecord } from '../src/graph/types.ts';

test('설정 상태 판: 토큰·진행 단계로 색 신호와 제목을 정한다(F-57 S1)', () => {
  assert.deepEqual(statusOf(false, 'idle'), { tone: 'warn', title: '토큰이 필요해요' });
  assert.deepEqual(statusOf(false, 'done'), { tone: 'warn', title: '토큰이 필요해요' }, '지도가 있어도 토큰이 없으면 다시 만들 수 없다');
  assert.deepEqual(statusOf(true, 'idle'), { tone: 'warn', title: '연결 지도를 만들 차례예요' });
  assert.deepEqual(statusOf(true, 'running'), { tone: 'busy', title: '연결 지도를 만드는 중이에요' });
  assert.deepEqual(statusOf(true, 'paused'), { tone: 'warn', title: '멈췄어요' });
  assert.deepEqual(statusOf(true, 'error'), { tone: 'error', title: '문제가 생겼어요' });
  assert.deepEqual(statusOf(true, 'done'), { tone: 'ok', title: '준비됐어요' });
});

test('자동 갱신 주기 글자(F-57)', () => {
  assert.equal(autoRefreshText(0), '자동 갱신 꺼짐');
  assert.equal(autoRefreshText(30), '30분마다 자동 갱신');
  assert.equal(autoRefreshText(60), '1시간마다 자동 갱신');
  assert.equal(autoRefreshText(1440), '하루 한 번 자동 갱신');
});

test('읽지 못한 페이지 요약: 페이지가 아닌 대상은 개수만, 목록은 50개까지(S1-5)', () => {
  const page = (id: string, extra: Partial<PageRecord>): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });
  assert.deepEqual(unreadableSummary([page('a', {})]), { lead: '읽지 못한 페이지가 없어요.', total: 0, items: [] });
  const many = Array.from({ length: 52 }, (_, i) => page(`p${i}`, { status: 'unreadable', unreadableReason: 'forbidden' }));
  const out = unreadableSummary([...many, page('db', { status: 'unreadable', unreadableReason: 'not-a-page' }), page('x', { status: 'unreadable', title: '' })]);
  assert.equal(out.lead, '읽지 못한 페이지가 53개 있어요. 페이지가 아닌 대상(데이터베이스 등) 1개는 그래프에서 빠져요.');
  assert.equal(out.items.length, 50);
  assert.equal(out.total, 53, '목차 배지는 잘린 목록이 아니라 전체 개수(코드 검토)');
  assert.deepEqual(out.items[0], { id: 'p0', title: 'p0', reason: '권한이 없어요(연결에 추가되지 않은 페이지)' });
});
