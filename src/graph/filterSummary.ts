import type { KindFilter } from './filter.ts';
import type { PageRecord } from './types.ts';

export type NodeKind = keyof KindFilter;

/** 위 칩 줄의 점 종류 개수(F-58). 숨겨도 개수는 그대로 보이게 저장된 페이지로 센다. 페이지가 아닌 대상(DB 등)은 그래프에 없어서 뺀다 */
export function kindCounts(pages: readonly PageRecord[]): Record<NodeKind, number> {
  const counts: Record<NodeKind, number> = { page: 0, dbItem: 0, unreadable: 0 };
  for (const page of pages) {
    if (page.unreadableReason === 'not-a-page') continue;
    if (page.status === 'unreadable') counts.unreadable += 1;
    else if (page.kind === 'dbItem') counts.dbItem += 1;
    else counts.page += 1;
  }
  return counts;
}

/** 지금 무언가를 숨기는 보기 설정. 레이어(하위 페이지 선·DB 점·태그 점)와 색은 더하는 것이라 필터가 아니다 */
export interface FilterState {
  hiddenKinds: readonly NodeKind[];
  /** 숨긴 선 종류 수 */
  hiddenLinks: number;
  isolated: boolean;
  periodDays: number | undefined;
  local: boolean;
}

export const NO_FILTERS: FilterState = { hiddenKinds: [], hiddenLinks: 0, isolated: false, periodDays: undefined, local: false };

const KIND_TEXT: Record<NodeKind, string> = { page: '페이지 숨김', dbItem: 'DB 항목 숨김', unreadable: '읽을 수 없는 페이지 숨김' };
const PERIOD_TEXT: Record<number, string> = { 365: '최근 1년' };

/** 켜진 필터 이름들(G7 "필터 n ✕"의 n과 필터 패널 머리 요약). 순서는 패널 구역 순서 */
export function activeFilters(state: FilterState): string[] {
  return [
    ...state.hiddenKinds.map((kind) => KIND_TEXT[kind]),
    ...(state.hiddenLinks > 0 ? [`선 ${state.hiddenLinks}종류 숨김`] : []),
    ...(state.isolated ? ['연결 없는 페이지 숨김'] : []),
    ...(state.periodDays !== undefined ? [PERIOD_TEXT[state.periodDays] ?? `최근 ${state.periodDays}일`] : []),
    ...(state.local ? ['주변만'] : []),
  ];
}
