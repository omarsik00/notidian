import { createAnnouncer } from '../announce.ts';
import { IDLE_PROGRESS } from '../background/types.ts';
import type { Progress, ProgressPhase } from '../background/types.ts';
import { byId } from '../dom.ts';
import type { Message } from '../messages.ts';
import { describeProgress, keepTimeFresh } from '../progressText.ts';

const REINDEX_LABEL: Record<ProgressPhase, string> = {
  idle: '연결 지도 만들기',
  running: '만드는 중…',
  paused: '이어서 만들기',
  error: '이어서 만들기',
  done: '다시 만들기',
};

/** 그래프 위쪽 상태 줄: 연결 지도 진행 문구, "다시 만들기" 버튼, 화면 읽기 프로그램 알림. */
export function createStatusLine(): { setProgress(progress: Progress): void; setHasToken(present: boolean): void } {
  const button = byId<HTMLButtonElement>('reindex');
  const hint = byId('reindex-hint');
  const status = byId('status');
  const row = byId('status-row');
  const announce = createAnnouncer(byId('progress-live'));
  let progress: Progress = IDLE_PROGRESS;
  let hasToken = false;

  // 토큰이 없으면 눌러도 오류만 나므로 끄고 이유를 보여 준다
  function renderButton(): void {
    button.textContent = REINDEX_LABEL[progress.phase];
    button.disabled = progress.phase === 'running' || !hasToken;
    // 좁은 화면은 만드는 중에만 진행 글을, 그 밖에는 단추만 보인다(graph.css)
    row.dataset.phase = progress.phase;
    hint.hidden = hasToken;
  }

  button.addEventListener('click', () => {
    void chrome.runtime.sendMessage({ type: 'index', command: 'start' } satisfies Message);
  });
  // 좁은 화면에서는 줄임표로 잘리거나 단추만 보이므로 전체 문구를 상태 칸의 말풍선으로도 둔다
  const show = (text: string): void => {
    status.textContent = text;
    row.title = text;
  };
  keepTimeFresh(show, () => progress);

  return {
    setProgress(next) {
      progress = next;
      show(describeProgress(next));
      announce(next);
      renderButton();
    },
    setHasToken(present) {
      hasToken = present;
      renderButton();
    },
  };
}
