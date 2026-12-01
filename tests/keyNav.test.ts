import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickInDirection, startNode } from '../src/graph/direction.ts';

// 화면 좌표: 오른쪽이 x+, 아래가 y+ (force-graph 캔버스와 같다)
const from = { x: 0, y: 0 };
const around = [
  { id: 'right', x: 10, y: 1 },
  { id: 'up', x: 1, y: -10 },
  { id: 'left', x: -10, y: 0 },
  { id: 'downRightFar', x: 30, y: 40 },
];

test('방향키 이동: 그 방향에 가장 가까운 이웃, 비스듬하면 각도가 작은 쪽, 없으면 null(B2)', () => {
  assert.equal(pickInDirection(from, around, 'right'), 'right');
  assert.equal(pickInDirection(from, around, 'up'), 'up');
  assert.equal(pickInDirection(from, around, 'left'), 'left');
  assert.equal(pickInDirection(from, around, 'down'), 'downRightFar', '정면에서 70° 안이면 비스듬해도 고르고, 거의 옆(84°)인 점은 아래로 치지 않는다');
  assert.equal(pickInDirection(from, [{ id: 'left', x: -10, y: 0 }], 'right'), null, '반대쪽뿐이면 없음');
  assert.equal(pickInDirection(from, [{ id: 'side', x: 0, y: 10 }], 'right'), null, '옆(90°)은 그 방향이 아니다');
  assert.equal(pickInDirection(from, [{ id: 'same', x: 0, y: 0 }], 'right'), null, '같은 자리는 방향이 없다');
});

test('방향키 이동: 각도가 비슷하면 가까운 이웃이 먼저(B2)', () => {
  const near = { id: 'near', x: 10, y: 2 };
  const far = { id: 'far', x: 100, y: 0 };
  assert.equal(pickInDirection(from, [far, near], 'right'), 'near');
  // 정면이지만 아주 먼 점보다, 조금 비스듬하고 가까운 점
  assert.equal(pickInDirection(from, [{ id: 'straightFar', x: 400, y: 0 }, { id: 'slightNear', x: 20, y: 6 }], 'right'), 'slightNear');
});

test('방향키 시작점: 고른 점 → 지금 페이지 → 연결이 가장 많은 점, 그래프에 없으면 건너뜀(B2)', () => {
  const nodes = [
    { id: 'a', degree: 1 },
    { id: 'hub', degree: 9 },
    { id: 'b', degree: 3 },
  ];
  assert.equal(startNode(nodes, ['b', 'a']), 'b');
  assert.equal(startNode(nodes, [null, 'a']), 'a');
  assert.equal(startNode(nodes, ['gone', null]), 'hub');
  assert.equal(startNode([], [null]), null);
});
