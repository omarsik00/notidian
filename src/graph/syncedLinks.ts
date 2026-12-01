import type { PageRecord, RawLink } from './types.ts';

/**
 * 동기화 블록 연결(F-43)을 더한다: 사본 블록이 있는 페이지 → 원본 블록이 있는 페이지.
 * 원본이 같은 페이지 안이거나, 원본 페이지를 못 찾았거나 읽을 수 없으면 연결하지 않는다.
 * 같은 쌍의 연결이 이미 있으면 새 선을 만들지 않고 그 근거에 종류만 더한다(받은 배열·근거는 바꾸지 않는다).
 * shortcut: 원본 블록이 검색에 안 나온 페이지에 있으면 연결도, 그 페이지 보충도 하지 않는다(블록의 부모를 물으면 요청이 는다). 빠진다는 의견이 나오면 색인에서 블록 부모를 묻는다
 */
export function withSyncedLinks(pages: readonly PageRecord[], links: readonly RawLink[]): readonly RawLink[] {
  const ownerOf = new Map<string, string>();
  for (const page of pages) {
    if (page.status === 'unreadable') continue;
    for (const block of page.synced?.originals ?? []) ownerOf.set(block, page.id);
  }
  const pairs = new Set<string>();
  for (const page of pages) {
    for (const ref of page.synced?.refs ?? []) {
      const owner = ownerOf.get(ref);
      if (owner !== undefined && owner !== page.id) pairs.add(`${page.id}\u0000${owner}`);
    }
  }
  if (pairs.size === 0) return links;
  const result = links.map((link) => {
    const key = `${link.from}\u0000${link.to}`;
    if (!pairs.has(key)) return link;
    pairs.delete(key);
    // 근거를 모으기 전 연결은 종류를 몰라 그대로 둔다(링크라고 지어내지 않는다). 다음 다시 만들기에서 근거가 생긴다
    if (link.evidence === undefined) return link;
    return { ...link, evidence: { ...link.evidence, kinds: [...link.evidence.kinds, 'synced' as const] } };
  });
  for (const key of pairs) {
    const [from = '', to = ''] = key.split('\u0000');
    result.push({ from, to, evidence: { kinds: ['synced'] } });
  }
  return result;
}
