import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '../src/extension/ui/store.ts';

test('화면 상태 저장소: 바뀔 때만 알리고, 일부만 바꾸고, 구독을 풀 수 있다(F-56)', () => {
  const store = createStore({ open: false, count: 0 });
  const seen: number[] = [];
  const stop = store.subscribe((value) => seen.push(value.count));
  store.update({ count: 1 });
  store.update({ count: 1 });
  assert.deepEqual(seen, [1], '같은 값이면 알리지 않는다');
  store.set((prev) => ({ ...prev, count: prev.count + 1 }));
  assert.deepEqual(store.get(), { open: false, count: 2 });
  const before = store.get();
  store.set(before);
  assert.deepEqual(seen, [1, 2], '같은 객체면 알리지 않는다');
  stop();
  store.update({ open: true });
  assert.deepEqual(seen, [1, 2], '구독을 풀면 더 부르지 않는다');
  assert.equal(store.get().open, true);
});
