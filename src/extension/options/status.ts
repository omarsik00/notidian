import type { ProgressPhase } from '../background/types.ts';

export type Tone = 'ok' | 'busy' | 'warn' | 'error';

/** 설정 화면 맨 위 상태 판(S1)의 색 신호와 제목. 색은 점에만 쓰고 늘 제목 글자와 함께 보인다 */
export function statusOf(hasToken: boolean, phase: ProgressPhase): { tone: Tone; title: string } {
  if (!hasToken) return { tone: 'warn', title: '토큰이 필요해요' };
  switch (phase) {
    case 'idle':
      return { tone: 'warn', title: '연결 지도를 만들 차례예요' };
    case 'running':
      return { tone: 'busy', title: '연결 지도를 만드는 중이에요' };
    case 'paused':
      return { tone: 'warn', title: '멈췄어요' };
    case 'error':
      return { tone: 'error', title: '문제가 생겼어요' };
    case 'done':
      return { tone: 'ok', title: '준비됐어요' };
  }
}

const PERIOD_TEXT: Record<number, string> = { 30: '30분마다', 60: '1시간마다', 1440: '하루 한 번' };

/** 상태 판에 보일 자동 갱신 주기 */
export function autoRefreshText(minutes: number): string {
  return minutes === 0 ? '자동 갱신 꺼짐' : `${PERIOD_TEXT[minutes] ?? `${minutes}분마다`} 자동 갱신`;
}
