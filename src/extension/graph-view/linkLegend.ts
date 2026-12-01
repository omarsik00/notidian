import type { LinkKind } from '../../graph/types.ts';
import { byId } from '../dom.ts';

const KINDS: readonly LinkKind[] = ['mention', 'link', 'linkToPage', 'relation', 'subItem', 'dependency', 'synced'];

/**
 * 필터 패널 "선" 구역의 선 종류 버튼(F-44)을 잇는다. 누르면 그 종류를 숨기거나 보이고 다시 그린다.
 * 점 종류 버튼처럼 선택은 기억하지 않는다. 돌려주는 함수는 지금 숨긴 종류다
 */
export function setupLinkLegend(rebuild: () => void): () => ReadonlySet<LinkKind> {
  let hidden: ReadonlySet<LinkKind> = new Set();
  for (const kind of KINDS) {
    const button = byId<HTMLButtonElement>(`link-${kind}`);
    button.addEventListener('click', () => {
      const next = new Set(hidden);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      hidden = next;
      // 눌린 상태를 먼저 고친다(다시 그리다 실패해도 버튼과 숨김 상태가 어긋나지 않게)
      button.setAttribute('aria-pressed', String(!next.has(kind)));
      rebuild();
    });
  }
  return () => hidden;
}
