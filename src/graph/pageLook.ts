// 점·목록에 페이지를 어떻게 보여 줄지(F-45·F-46). 그리기와 목록이 같은 규칙을 쓴다

/** 최근 수정 표시 기준 날수 */
export const RECENT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 이모지 아이콘이 있으면 제목 앞에 붙인다 */
export function displayTitle(page: { title: string; icon?: string }): string {
  return page.icon ? `${page.icon} ${page.title}` : page.title;
}

/** 수정 시각이 `now`에서 7일 안인지. 수정 시각을 모르거나 읽을 수 없으면 아니다 */
export function isRecent(lastEdited: string | undefined, now: number): boolean {
  const edited = lastEdited ? Date.parse(lastEdited) : Number.NaN;
  return Number.isFinite(edited) && now - edited <= RECENT_DAYS * DAY_MS;
}
