import type { LinkKind } from './types.ts';

/** 선의 모양(F-41·F-55): 종속성은 가운데 화살촉, 하위 항목은 긴 점선, relation은 이중선, 동기화 블록은 동그란 점선, @언급은 @ 글자 줄, 나머지는 실선 */
export type LinkStyle = 'dependency' | 'subItem' | 'relation' | 'synced' | 'mention' | 'plain';

const PRIORITY: readonly Exclude<LinkStyle, 'plain'>[] = ['dependency', 'subItem', 'relation', 'synced', 'mention'];

/** 한 쌍이 여러 종류로 이어졌으면 우선순위가 높은 하나의 모양으로 그린다(종류는 말풍선·패널에서 모두 보여 준다) */
export function linkStyleOf(kinds: readonly LinkKind[]): LinkStyle {
  return PRIORITY.find((style) => kinds.includes(style)) ?? 'plain';
}
