import { byId } from '../dom.ts';

/**
 * 선택 서랍(F-60): 점을 고르면 열리는 오른쪽 서랍(좁으면 아래 시트).
 * - ✕나 서랍 안의 Esc로 닫으면 선택을 풀고, 서랍을 열기 전에 초점이 있던 곳(검색창·그래프 등)으로 초점을 돌려준다.
 *   그곳이 사라졌거나 안 보이면 그래프, 그것도 안 보이면(목록 보기) 검색창으로 돌려준다.
 * - 다른 까닭(다시 그리며 고른 페이지가 빠짐 등)으로 서랍이 닫혀 서랍 안의 초점을 잃어도 같은 순서로 돌려준다.
 * - 서랍이 닫히면 돌아갈 자리를 잊는다(다음에 방향키로 열었을 때 옛 자리로 가지 않게).
 */
export function setupSelectionDrawer(close: () => void): { enter(): void } {
  const drawer = byId('selection');
  let opener: HTMLElement | null = null;
  // 마지막으로 초점이 들어간 곳이 서랍 안인지. 숨겨진 요소의 초점은 다른 곳의 focusin 없이 body로 떨어진다
  let focusInside = false;

  const shown = (element: HTMLElement | null): element is HTMLElement => element !== null && element.isConnected && element.getClientRects().length > 0;
  const returnFocus = (): void => [opener, byId('graph'), byId('search')].find(shown)?.focus();

  function dismiss(): void {
    close();
    returnFocus();
  }

  byId('sel-clear').addEventListener('click', dismiss);
  drawer.addEventListener('keydown', (event) => {
    // 한글을 조합하는 중의 Esc는 조합만 취소한다
    if (event.key !== 'Escape' || event.isComposing) return;
    // 가운데 창은 문서까지 올라온 Esc로 창 전체를 닫는다(main.ts). 서랍만 닫고 거기까지 가지 않게 한다
    event.stopPropagation();
    dismiss();
  });
  document.addEventListener('focusin', (event) => (focusInside = event.target instanceof Node && drawer.contains(event.target)));
  new MutationObserver(() => {
    if (!drawer.hidden) return;
    // 숨긴 직후에는 초점이 아직 서랍 안 요소에 남아 있다(브라우저가 다음 그리기 때 body로 옮긴다)
    const active = document.activeElement;
    if (focusInside && (active === null || active === document.body || drawer.contains(active))) returnFocus();
    opener = null;
    focusInside = false;
  }).observe(drawer, { attributes: true, attributeFilter: ['hidden'] });

  return {
    /**
     * 고른 뒤 서랍으로 초점을 옮긴다: "Notion에서 열기", 없으면(태그·DB 점) 목록의 첫 페이지, 그것도 없으면 ✕.
     * 서랍 안에서 다른 페이지를 고른 것이면 돌아갈 자리는 처음 그대로 둔다
     */
    enter(): void {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body && !drawer.contains(active)) opener = active;
      const open = byId('sel-open');
      (open.hidden ? (byId('sel-members').querySelector<HTMLElement>('button') ?? byId('sel-clear')) : open).focus();
    },
  };
}
