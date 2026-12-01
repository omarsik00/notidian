import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SAVED_VIEWS, parseSavedViews, removeView, upsertView } from '../src/graph/savedViews.ts';
import type { SavedView } from '../src/graph/savedViews.ts';

const view = (name: string, extra: Partial<SavedView> = {}): SavedView => ({ name, controls: { hierarchy: true, 'edited-days': '30' }, groups: [], ...extra });

test('저장한 보기 읽기: 모양이 맞는 것만, 이름은 다듬고 같은 이름은 처음 것만(C3)', () => {
  assert.deepEqual(parseSavedViews(undefined), []);
  assert.deepEqual(parseSavedViews('x'), []);
  const parsed = parseSavedViews([
    view('  회의만  '),
    { name: '', controls: {}, groups: [] },
    { name: '깨진 값', controls: { hierarchy: 3 }, groups: [] },
    { name: '중심', controls: { local: true }, groups: [], center: 'p1' },
    view('회의만'),
    null,
  ]);
  assert.deepEqual(parsed.map((v) => v.name), ['회의만', '깨진 값', '중심']);
  assert.deepEqual(parsed[1]?.controls, {}, '스위치 값이 참·거짓·글자가 아니면 그 칸만 버린다');
  assert.equal(parsed[2]?.center, 'p1');
});

test('저장한 보기 고치기: 같은 이름은 덮어쓰고 자리 유지, 새 이름은 끝에, 최대 개수, 지우기(C3)', () => {
  const list = [view('a'), view('b')];
  const replaced = upsertView(list, view('a', { controls: { local: true } }));
  assert.deepEqual(replaced.views.map((v) => v.name), ['a', 'b']);
  assert.equal(replaced.replaced, true);
  assert.deepEqual(replaced.views[0]?.controls, { local: true });
  const added = upsertView(list, view(' c '));
  assert.deepEqual(added.views.map((v) => v.name), ['a', 'b', 'c']);
  assert.equal(added.replaced, false);
  const full = Array.from({ length: MAX_SAVED_VIEWS }, (_, i) => view(`v${i}`));
  assert.equal(upsertView(full, view('more')).views.length, MAX_SAVED_VIEWS, '가득 차면 더 넣지 않는다');
  assert.equal(upsertView(full, view('more')).full, true);
  assert.deepEqual(removeView(list, 'a').map((v) => v.name), ['b']);
});
