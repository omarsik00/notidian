// 키보드로 그래프 다니기(B2): 방향키로 옮겨 갈 이웃 점과 처음 시작할 점을 고른다(화면 좌표: 오른쪽 x+, 아래 y+)

export type Direction = 'up' | 'down' | 'left' | 'right';
interface Point {
  x: number;
  y: number;
}

const UNIT: Record<Direction, Point> = { right: { x: 1, y: 0 }, left: { x: -1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };
// 방향으로 칠 범위: 정면에서 좌우 70° 안(거의 옆에 있는 점은 그 방향으로 보지 않는다)
const MAX_COS = Math.cos((70 * Math.PI) / 180);
// 각도가 거리보다 중요하다: 1라디안(약 57°) 비스듬한 것은 거리가 약 2.7배인 것과 같게 본다
const ANGLE_WEIGHT = 1;

/**
 * `from`에서 `direction` 쪽(정면에서 좌우 70° 안)에 있는 후보 중 가장 알맞은 것의 ID. 없으면 null.
 * 점수 = 각도 + log(거리): 정면에 가까울수록, 가까울수록 먼저다
 */
export function pickInDirection(from: Point, candidates: readonly (Point & { id: string })[], direction: Direction): string | null {
  const unit = UNIT[direction];
  let best: string | null = null;
  let bestScore = Infinity;
  for (const candidate of candidates) {
    const dx = candidate.x - from.x;
    const dy = candidate.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) continue;
    const cos = (dx * unit.x + dy * unit.y) / distance;
    if (cos < MAX_COS) continue;
    const score = Math.acos(Math.min(1, cos)) * ANGLE_WEIGHT + Math.log(distance);
    if (score < bestScore) {
      bestScore = score;
      best = candidate.id;
    }
  }
  return best;
}

/** 방향키를 처음 눌렀을 때 시작할 점: `preferred`(고른 점, 지금 페이지 순) 중 그래프에 있는 첫 점, 없으면 연결이 가장 많은 점 */
export function startNode(nodes: readonly { id: string; degree: number }[], preferred: readonly (string | null)[]): string | null {
  const ids = new Set(nodes.map((node) => node.id));
  for (const id of preferred) if (id !== null && ids.has(id)) return id;
  let hub: { id: string; degree: number } | null = null;
  for (const node of nodes) if (hub === null || node.degree > hub.degree) hub = node;
  return hub?.id ?? null;
}
