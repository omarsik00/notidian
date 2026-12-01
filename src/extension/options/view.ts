import type { PageRecord, UnreadableReason } from '../../graph/types.ts';

const REASON_TEXT: Record<UnreadableReason, string> = {
  forbidden: '권한이 없어요(연결에 추가되지 않은 페이지)',
  'not-found': '삭제됐거나 접근할 수 없어요',
  'not-a-page': '페이지가 아니에요',
  error: '여러 번 시도했지만 읽지 못했어요',
};

const MAX_LISTED = 50;

/** 그래프에서 읽을 수 없는 페이지를 골랐을 때 패널에 보일 이유와 할 일(A4, 2026-12-01) */
export function unreadableHelp(reason: UnreadableReason | undefined): string {
  if (reason === 'forbidden') {
    return '권한이 없어 읽지 못한 페이지예요(통합에 공유되지 않음). 내부 통합 토큰을 쓰신다면 Notion에서 이 페이지(또는 상위 페이지)의 ··· 메뉴 → 연결에서 만들어 둔 통합을 추가한 뒤 "다시 만들기"를 눌러 주세요.';
  }
  if (reason === 'not-a-page') return 'Notion 페이지가 아니에요(데이터베이스 등). 그래프에서는 페이지만 읽어요.';
  if (reason === undefined) return '아직 읽지 않았거나, 통합이 볼 수 없는 곳에 있는 페이지예요. 지도를 만드는 중이면 끝날 때까지 기다리고, 끝났는데도 이렇다면 Notion에서 이 페이지의 ··· 메뉴 → 연결에서 통합을 추가한 뒤 "다시 만들기"를 눌러 주세요.';
  if (reason === 'not-found') return '지워졌거나 통합이 더는 접근할 수 없는 페이지예요. "Notion에서 열기"로 남아 있는지 확인해 보세요.';
  return '여러 번 시도했지만 읽지 못한 페이지예요. 잠시 뒤 "다시 만들기"를 눌러 주세요.';
}

export interface UnreadableItem {
  id: string;
  title: string;
  reason: string;
}

/** 읽지 못한 페이지의 개수와 목록(S1-5). 데이터베이스 같은 페이지가 아닌 대상은 개수만 알린다. */
export function unreadableSummary(pages: readonly PageRecord[]): { lead: string; total: number; items: UnreadableItem[] } {
  const unreadable = pages.filter((page) => page.status === 'unreadable' && page.unreadableReason !== 'not-a-page');
  const notPages = pages.filter((page) => page.unreadableReason === 'not-a-page').length;
  const lead = unreadable.length === 0 ? '읽지 못한 페이지가 없어요.' : `읽지 못한 페이지가 ${unreadable.length}개 있어요.`;
  const tail = notPages > 0 ? ` 페이지가 아닌 대상(데이터베이스 등) ${notPages}개는 그래프에서 빠져요.` : '';
  return {
    lead: `${lead}${tail}`,
    total: unreadable.length,
    items: unreadable.slice(0, MAX_LISTED).map((page) => ({ id: page.id, title: page.title || page.id.slice(-8), reason: REASON_TEXT[page.unreadableReason ?? 'error'] })),
  };
}
