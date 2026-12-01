import assert from 'node:assert/strict';
import { test } from 'node:test';
import { centerShift, fitTransform, pointInsets, toolbarSpot, usableInsets, NO_INSETS } from '../src/extension/graph-view/fitMath.ts';

const base = { box: { x: [-100, 100] as [number, number], y: [-50, 50] as [number, number] }, margin: 0, width: 1000, height: 800, padding: 0, maxZoom: 10 };

test('전체 맞춤: 가리는 것이 없으면 점 범위 가운데를 화면 가운데에(F-58)', () => {
  assert.deepEqual(fitTransform({ ...base, insets: NO_INSETS }), { x: 0, y: 0, zoom: 5 });
});

test('전체 맞춤: 위 칩 줄·아래 독이 가리는 만큼 남은 칸에 맞추고 가운데를 옮긴다(F-58)', () => {
  const out = fitTransform({ ...base, insets: { top: 100, right: 0, bottom: 60, left: 200 } });
  // 남은 칸 800×640 → 배율은 min(800/200, 640/100) = 4
  assert.equal(out.zoom, 4);
  // 남은 칸 가운데는 화면 가운데보다 오른쪽 100px·아래 20px → 그래프 좌표는 왼쪽·위로 25·5
  assert.deepEqual([out.x, out.y], [-25, -5]);
});

test('전체 맞춤: 남는 칸이 절반보다 작으면 가장자리를 무시한다(좁은 옆 패널)', () => {
  assert.deepEqual(fitTransform({ ...base, insets: { top: 0, right: 0, bottom: 0, left: 600 } }), { x: 0, y: 0, zoom: 5 });
});

test('고른 점으로 옮기기: 오른쪽 서랍(380px)이 가리면 점을 남은 칸 가운데로(배율 2면 그래프 좌표 95만큼)(F-60)', () => {
  assert.deepEqual(centerShift({ top: 0, right: 380, bottom: 0, left: 0 }, 2), { x: -95, y: 0 });
  assert.deepEqual(centerShift({ top: 100, right: 0, bottom: 500, left: 0 }, 1), { x: 0, y: -200 });
});

test('점 옆 도구줄 자리: 점 아래 가운데, 가장자리에서는 안쪽으로 밀고, 아래가 모자라면 위로', () => {
  const base = { radius: 10, size: { width: 120, height: 30 }, area: { width: 800, height: 600 }, insets: { top: 80, right: 0, bottom: 60, left: 200 }, gap: 6 };
  assert.deepEqual(toolbarSpot({ ...base, point: { x: 500, y: 300 } }), { x: 440, y: 316 });
  // 왼쪽 패널 가장자리 가까이: 패널 안쪽 4px로 민다
  assert.deepEqual(toolbarSpot({ ...base, point: { x: 230, y: 300 } }), { x: 204, y: 316 });
  // 아래 독 가까이: 점 위로
  assert.deepEqual(toolbarSpot({ ...base, point: { x: 500, y: 520 } }), { x: 440, y: 474 });
});

test('점 옆 도구줄 자리: 점이 가려진 곳이나 화면 밖이면, 또는 칸이 도구줄보다 좁으면 숨김(null)', () => {
  const base = { radius: 10, size: { width: 120, height: 30 }, area: { width: 800, height: 600 }, insets: { top: 80, right: 0, bottom: 60, left: 200 }, gap: 6 };
  assert.equal(toolbarSpot({ ...base, point: { x: 100, y: 300 } }), null);
  assert.equal(toolbarSpot({ ...base, point: { x: 500, y: 50 } }), null);
  assert.equal(toolbarSpot({ ...base, point: { x: 900, y: 300 } }), null);
  assert.equal(toolbarSpot({ ...base, area: { width: 300, height: 600 }, point: { x: 250, y: 300 } }), null);
});

test('점 옆 도구줄 자리: 위아래 어디에도 들어가지 않으면 점을 덮지 않고 숨김(null)', () => {
  // 위 칩 줄 바로 아래의 점, 아래에는 시트가 올라와 남은 높이가 짧다
  const tight = { radius: 10, size: { width: 120, height: 30 }, area: { width: 800, height: 400 }, insets: { top: 80, right: 0, bottom: 260, left: 0 }, gap: 6 };
  assert.equal(toolbarSpot({ ...tight, point: { x: 400, y: 100 } }), null);
});

test('가리는 가장자리(전체 맞춤): 남는 칸이 가로·세로 절반 이상이면 그대로, 아니면 없는 것으로', () => {
  const insets = { top: 80, right: 0, bottom: 60, left: 200 };
  assert.deepEqual(usableInsets(insets, 1000, 800), insets);
  // 650px 창에 필터 패널(260)과 서랍(388)이 함께 열리면 남는 폭이 거의 없다
  assert.deepEqual(usableInsets({ top: 80, right: 388, bottom: 60, left: 260 }, 650, 800), NO_INSETS);
});

test('가리는 가장자리(점 하나로 옮기기): 가로·세로 따로, 남는 칸이 80px 이상이면 그대로 둔다', () => {
  // 400×900 옆 패널: 위 칩 두 줄(84) + 아래 시트(510)가 덮어도 남는 306px 칸 가운데로 옮긴다(절반 규칙이면 시트 밑으로 간다)
  const sheet = { top: 84, right: 0, bottom: 510, left: 0 };
  assert.deepEqual(pointInsets(sheet, 400, 900), sheet);
  assert.deepEqual(usableInsets(sheet, 400, 900), NO_INSETS);
  // 가로가 모자라면 가로만 버린다
  assert.deepEqual(pointInsets({ top: 80, right: 388, bottom: 60, left: 260 }, 650, 800), { top: 80, right: 0, bottom: 60, left: 0 });
  // 세로가 모자라면 세로만 버린다
  assert.deepEqual(pointInsets({ top: 100, right: 380, bottom: 150, left: 0 }, 1000, 300), { top: 0, right: 380, bottom: 0, left: 0 });
});
