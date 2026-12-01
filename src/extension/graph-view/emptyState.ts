import { byId } from '../dom.ts';

const EMPTY_TEXT = '아직 그릴 연결이 없어요. 설정에서 토큰을 넣고 "연결 지도 만들기"를 눌러 주세요.';
const KINDS_TEXT = '모든 종류를 숨겼어요. 위의 점 종류 버튼을 눌러 다시 보이게 하세요.';
const PERIOD_TEXT = '이 기간에 고친 페이지가 없어요. 위의 "전체 보기"를 눌러 주세요.';
const BOTH_TEXT = '점 종류와 기간으로 모두 걸러졌어요. 점 종류 버튼을 다시 누르거나 위의 "전체 보기"를 눌러 주세요.';
const OPTIONS_TEXT = '보기 옵션으로 모든 페이지가 걸러졌어요. "보기" 메뉴의 "연결 없는 페이지 숨기기"나 선 종류를 확인해 주세요.';

interface EmptyState {
  /** 그린 점 수와 저장된 페이지 수 */
  drawn: number;
  pages: number;
  /** 범례로 숨긴 점 종류가 있는지, 기간 필터(C2)가 켜졌는지 */
  kindsHidden: boolean;
  periodOn: boolean;
  demo: boolean;
}

/** 그릴 점이 없을 때의 안내. 페이지는 있는데 거르기(점 종류·기간·외톨이 숨기기·선 종류)로 모두 빠졌으면 무엇을 되돌리면 되는지 알려 주고 설정·예시 버튼은 감춘다 */
export function renderEmptyState({ drawn, pages, kindsHidden, periodOn, demo }: EmptyState): void {
  // 페이지가 있는데 그릴 점이 없으면 무엇이든 거르기로 모두 빠진 것이다(외톨이도 점으로는 그린다)
  const filteredOut = drawn === 0 && pages > 0;
  byId('empty').hidden = drawn > 0;
  const reason = kindsHidden && periodOn ? BOTH_TEXT : kindsHidden ? KINDS_TEXT : periodOn ? PERIOD_TEXT : OPTIONS_TEXT;
  byId('empty-text').textContent = filteredOut ? reason : EMPTY_TEXT;
  byId('empty-settings').hidden = filteredOut;
  byId('empty-demo').hidden = filteredOut || demo;
}
