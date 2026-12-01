import type { LinkEvidence, LinkKind, RawLink } from './types.ts';

/**
 * relation 속성의 역할(하위 항목·종속성). Notion의 "하위 항목"과 "종속성"은 같은 DB를 가리키는 relation 속성 두 개로 만들어진다.
 * - parent: 이 항목의 상위 항목을 가리킨다(Parent item) → 선은 상위 → 하위로 뒤집는다
 * - child: 하위 항목을 가리킨다(Sub-item) → 그대로 상위 → 하위
 * - blockedBy: 이 항목을 막는 일을 가리킨다(Blocked by) → 선은 막는 일 → 막힌 일로 뒤집는다
 * - blocking: 이 항목이 막는 일을 가리킨다(Blocking) → 그대로
 * - none: 일반 relation(이름으로 짐작한 역할을 끈다)
 */
export type RelationRole = 'parent' | 'child' | 'blockedBy' | 'blocking' | 'none';
export const RELATION_ROLES: readonly RelationRole[] = ['none', 'parent', 'child', 'blockedBy', 'blocking'];
export const RELATION_ROLES_KEY = 'relationRoles';

// Notion이 하위 항목·종속성을 켤 때 붙이는 이름(영어는 공식 도움말, 한국어는 확인하지 못해 흔히 보이는 이름을 넣었다). 대소문자·공백·붙임표는 무시한다
const GUESSES: readonly [RelationRole, readonly string[]][] = [
  ['parent', ['parentitem', 'parenttask', '상위항목', '상위작업']],
  ['child', ['subitem', 'subitems', 'subtask', 'subtasks', '하위항목', '하위작업']],
  ['blockedBy', ['blockedby', '차단됨', '차단된항목', '선행작업']],
  ['blocking', ['blocking', '차단중', '차단하는항목', '후행작업']],
];
const squash = (name: string): string => name.toLowerCase().replace(/[\s\-_]/g, '');

/** 속성 이름으로 역할을 짐작한다. 모르면 'none' */
export function guessRole(property: string): RelationRole {
  const key = squash(property);
  return GUESSES.find(([, names]) => names.includes(key))?.[0] ?? 'none';
}

/** 저장된 역할 바꾸기 값(속성 이름 → 역할)을 검사해 읽는다. 모르는 값은 버린다 */
export function parseRoleOverrides(raw: unknown): Record<string, RelationRole> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, RelationRole] => RELATION_ROLES.includes(entry[1] as RelationRole)));
}

/** 바꾼 값이 있으면 그것, 없으면 이름으로 짐작한 역할 */
export const roleOf = (property: string, overrides: Readonly<Record<string, RelationRole>>): RelationRole => overrides[property] ?? guessRole(property);

export interface RelationProperty {
  property: string;
  /** 이 속성으로 이어진 연결 수(한 방향 기준) */
  links: number;
  role: RelationRole;
  /** 사용자가 바꾼 역할인지(아니면 이름으로 짐작) */
  overridden: boolean;
}

/** 저장된 연결에 나온 relation 속성(역할이 있는 것 먼저, 다음은 연결 많은 순, 같으면 가나다순). 필터 패널 "고급"의 역할 고르기 목록 */
export function relationProperties(links: readonly RawLink[], overrides: Readonly<Record<string, RelationRole>>): RelationProperty[] {
  const counts = new Map<string, number>();
  for (const link of links) {
    const property = relationPropertyOf(link.evidence);
    if (property !== undefined) counts.set(property, (counts.get(property) ?? 0) + 1);
  }
  return [...counts]
    .map(([property, count]) => ({ property, links: count, role: roleOf(property, overrides), overridden: property in overrides }))
    .sort((a, b) => Number(b.role !== 'none') - Number(a.role !== 'none') || b.links - a.links || a.property.localeCompare(b.property, 'ko'));
}

/**
 * 근거에서 relation 속성 이름을 꺼낸다. 근거의 속성 이름은 연결마다 처음 나온 하나뿐이라, 문장이 나온 속성(글 속성 속 @언급)과 같으면
 * relation이 아니라 그 글 속성의 이름이다(relation 속성에는 문장이 없다). 그때는 어느 relation 속성인지 몰라 역할을 정하지 않는다
 */
export function relationPropertyOf(evidence: LinkEvidence | undefined): string | undefined {
  if (!evidence?.kinds.includes('relation') || evidence.property === undefined || evidence.property === evidence.quoteProperty) return undefined;
  return evidence.property;
}

const KIND_OF: Record<Exclude<RelationRole, 'none'>, LinkKind> = { parent: 'subItem', child: 'subItem', blockedBy: 'dependency', blocking: 'dependency' };
const REVERSED: ReadonlySet<RelationRole> = new Set(['parent', 'blockedBy']);

interface Piece {
  link: RawLink;
  /** 역할로 바꾼 연결이면 뒤집었는지 */
  reversed?: boolean;
}

// 같은 방향(from → to) 조각을 연결 하나로 합친다: 종류는 모두, 문장 근거는 있는 쪽 것, 속성 이름은 역할로 바꾼 연결의 것
// (양쪽 속성에서 온 하위 항목·종속성은 선이 나가는 쪽 페이지의 속성 Sub-item·Blocking을 쓴다. 보낸 연결에 "하위 항목" 속성이 보이게)
function mergeInto(target: Piece, piece: Piece): void {
  const a = target.link.evidence ?? { kinds: ['link'] };
  const b = piece.link.evidence ?? { kinds: ['link'] };
  const merged: LinkEvidence = { ...a, kinds: [...a.kinds, ...b.kinds.filter((kind) => !a.kinds.includes(kind))] };
  if (merged.match === undefined && b.match !== undefined) {
    for (const field of ['before', 'match', 'after', 'quoteProperty'] as const) if (b[field] !== undefined) merged[field] = b[field];
  }
  const takeProperty = piece.reversed !== undefined && (target.reversed === undefined || (target.reversed && !piece.reversed));
  if (takeProperty) {
    if (b.property !== undefined) merged.property = b.property;
    target.reversed = piece.reversed;
  } else if (merged.property === undefined && b.property !== undefined) merged.property = b.property;
  target.link = { ...target.link, evidence: merged };
}

/**
 * 역할이 정해진 relation 속성의 연결을 하위 항목·종속성 연결로 바꾼다(그래프를 만들기 전, 선 종류 거르기보다 먼저).
 * 선 방향은 상위 → 하위, 막는 일 → 막힌 일로 맞춘다. 같은 연결의 다른 종류(@언급 등)는 원래 방향에 남고,
 * 그 결과 같은 방향 연결이 둘 이상 생기면 하나로 합친다(근거·경로가 연결 하나를 보므로).
 * 근거의 속성 이름은 연결마다 처음 나온 하나뿐이라, 한 페이지가 같은 대상을 두 relation 속성으로 가리키면 처음 것만 본다
 */
export function applyRelationRoles(links: readonly RawLink[], overrides: Readonly<Record<string, RelationRole>>): readonly RawLink[] {
  const roles = new Map<string, RelationRole>();
  const roleFor = (property: string): RelationRole => {
    let role = roles.get(property);
    if (role === undefined) roles.set(property, (role = roleOf(property, overrides)));
    return role;
  };
  const pieces: Piece[] = [];
  for (const link of links) {
    const { evidence } = link;
    const property = relationPropertyOf(evidence);
    const role = property === undefined ? 'none' : roleFor(property);
    if (!evidence || property === undefined || role === 'none') {
      pieces.push({ link });
      continue;
    }
    const reversed = REVERSED.has(role);
    pieces.push({ link: { from: reversed ? link.to : link.from, to: reversed ? link.from : link.to, evidence: { kinds: [KIND_OF[role]], property } }, reversed });
    const rest = evidence.kinds.filter((item) => item !== 'relation');
    if (rest.length === 0) continue;
    // 남은 종류(@언급 등)는 문장 근거를 그대로 갖고 원래 방향에 남는다. 속성 이름은 relation 것이라 문장이 나온 속성만 남긴다
    const left: LinkEvidence = { ...evidence, kinds: rest };
    if (evidence.quoteProperty !== undefined) left.property = evidence.quoteProperty;
    else delete left.property;
    pieces.push({ link: { ...link, evidence: left } });
  }
  const byWay = new Map<string, Piece>();
  for (const piece of pieces) {
    const key = `${piece.link.from}\u0000${piece.link.to}`;
    const found = byWay.get(key);
    if (found) mergeInto(found, piece);
    else byWay.set(key, { ...piece });
  }
  return [...byWay.values()].map((piece) => piece.link);
}
