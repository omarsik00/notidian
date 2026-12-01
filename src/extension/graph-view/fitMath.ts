/** 지도 위에 떠 있는 조작(위 칩 줄·아래 독·왼쪽 필터 패널)이 가리는 가장자리 폭(px) */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

interface FitInput {
  /** 그래프 좌표의 점 범위와 점 반지름 여유 */
  box: { x: [number, number]; y: [number, number] };
  margin: number;
  /** 캔버스 크기(px) */
  width: number;
  height: number;
  insets: Insets;
  padding: number;
  maxZoom: number;
}

/**
 * 전체 맞춤(F-58): 가려지는 가장자리를 뺀 칸 안에 모든 점이 들어오는 배율과 화면 가운데에 둘 그래프 좌표.
 * 가려진 뒤 남는 칸이 너무 작으면(좁은 옆 패널에서 패널을 펼친 때 등) 가장자리를 무시하고 캔버스 전체에 맞춘다
 */
export function fitTransform({ box, margin, width, height, insets, padding, maxZoom }: FitInput): { x: number; y: number; zoom: number } {
  const edge = usableInsets(insets, width, height);
  const graphWidth = box.x[1] - box.x[0] + 2 * margin;
  const graphHeight = box.y[1] - box.y[0] + 2 * margin;
  const zoom = Math.min(maxZoom, (width - edge.left - edge.right - 2 * padding) / graphWidth, (height - edge.top - edge.bottom - 2 * padding) / graphHeight);
  const shift = centerShift(edge, zoom);
  return { x: (box.x[0] + box.x[1]) / 2 - shift.x, y: (box.y[0] + box.y[1]) / 2 - shift.y, zoom };
}

/** 가려진 뒤 남는 칸이 가로·세로 모두 캔버스의 절반 이상일 때만 그 가장자리를 쓴다. 아니면 가리는 것이 없는 것으로 본다 */
export function usableInsets(insets: Insets, width: number, height: number): Insets {
  const usable = width - insets.left - insets.right >= width / 2 && height - insets.top - insets.bottom >= height / 2;
  return usable ? insets : NO_INSETS;
}

// 점 하나는 작은 칸에도 들어가므로, 이만큼 남으면 가린 가장자리를 피해 옮긴다
const POINT_ROOM = 80;

/** 점 하나로 옮길 때(F-60) 피할 가장자리: 가로·세로 따로 보고, 남는 칸이 너무 좁은 방향만 없는 것으로 본다(좁은 창의 아래 시트 등) */
export function pointInsets(insets: Insets, width: number, height: number): Insets {
  const across = width - insets.left - insets.right >= POINT_ROOM;
  const down = height - insets.top - insets.bottom >= POINT_ROOM;
  return { top: down ? insets.top : 0, right: across ? insets.right : 0, bottom: down ? insets.bottom : 0, left: across ? insets.left : 0 };
}

/** 남는 칸의 가운데가 화면 가운데에서 벗어난 만큼(그래프 좌표). 화면 가운데에 둘 좌표에서 이만큼 빼면 그 점이 남는 칸 가운데에 온다 */
export function centerShift(insets: Insets, zoom: number): { x: number; y: number } {
  return { x: (insets.left - insets.right) / 2 / zoom, y: (insets.top - insets.bottom) / 2 / zoom };
}

const EDGE = 4;

/**
 * 점 옆 도구줄(F-61) 자리(그래프 칸 기준 왼쪽 위). 점 아래 가운데에 두고, 가장자리에서는 가리는 것(insets) 안쪽으로 민다.
 * 아래가 모자라면 점 위로 올린다. 점이 가려진 곳·화면 밖에 있거나, 남은 칸이 도구줄보다 좁거나, 위아래 어디에도 점을 덮지 않고 들어가지 않으면 null(숨김)
 */
export function toolbarSpot({ point, radius, size, area, insets, gap }: {
  point: { x: number; y: number };
  radius: number;
  size: { width: number; height: number };
  area: { width: number; height: number };
  insets: Insets;
  gap: number;
}): { x: number; y: number } | null {
  const [left, right, top, bottom] = [insets.left, area.width - insets.right, insets.top, area.height - insets.bottom];
  if (point.x < left || point.x > right || point.y < top || point.y > bottom) return null;
  if (right - left < size.width + EDGE * 2) return null;
  const x = Math.min(Math.max(point.x - size.width / 2, left + EDGE), right - size.width - EDGE);
  const below = point.y + radius + gap;
  if (below + size.height <= bottom - EDGE) return { x, y: below };
  const above = point.y - radius - gap - size.height;
  return above >= top + EDGE ? { x, y: above } : null;
}
