import type { LinkKind, MergedLink, RawLink } from './types.ts';

/** 근거를 모으기 전의 옛 연결은 종류를 몰라 링크로 본다(F-40) */
export const kindsOf = (link: RawLink): readonly LinkKind[] => link.evidence?.kinds ?? ['link'];

/** 자기 자신을 가리키는 연결은 버리고, 같은 쌍은 선 하나로 합친다. A→B와 B→A가 둘 다 있으면 양쪽 화살표. 종류는 두 방향 것을 모두 모으고, 양쪽이면 방향별 종류도 남긴다. */
export function mergeLinks(rawLinks: readonly RawLink[]): MergedLink[] {
  const byPair = new Map<string, { link: MergedLink; forward: LinkKind[]; back: LinkKind[] }>();
  for (const link of rawLinks) {
    const { from, to } = link;
    if (from === to) continue;
    const key = from < to ? `${from}|${to}` : `${to}|${from}`;
    let found = byPair.get(key);
    if (!found) {
      found = { link: { source: from, target: to, bidirectional: false, kinds: [] }, forward: [], back: [] };
      byPair.set(key, found);
    } else if (found.link.source === to) found.link.bidirectional = true;
    const way = found.link.source === from ? found.forward : found.back;
    for (const kind of kindsOf(link)) {
      if (!found.link.kinds.includes(kind)) found.link.kinds.push(kind);
      if (!way.includes(kind)) way.push(kind);
    }
  }
  return [...byPair.values()].map(({ link, forward, back }) => (link.bidirectional ? { ...link, directions: { forward, back } } : link));
}
