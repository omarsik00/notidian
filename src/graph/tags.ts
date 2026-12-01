import type { GraphData, GraphLink, GraphNode, NotionColor, PageRecord, PageTag } from './types.ts';

/** 속성(`tagChoiceKey`) → 태그로 볼지. 없는 속성은 기본 규칙(다중 선택은 켜짐, 선택은 꺼짐, F-49) */
export type TagChoice = Readonly<Record<string, boolean>>;

/** 고르는 열쇠는 속성 이름과 종류. 같은 이름이 DB마다 다른 종류(다중 선택·선택)여도 칸과 판정이 어긋나지 않게 따로 고른다 */
export const tagChoiceKey = (tag: Pick<PageTag, 'property' | 'type'>): string => `${tag.type}:${tag.property}`;

/** 저장소 열쇠: 태그 점 보기, 속성별 켜고 끄기. 속성 이름이 들어 있어 저장된 데이터 지우기로 함께 지운다 */
export const TAG_NODES_KEY = 'showTagNodes';
export const TAG_PROPS_KEY = 'tagProperties';

/** 태그 점 ID 앞머리. 페이지 ID(UUID)와 겹치지 않는다 */
export const TAG_PREFIX = 'tag:';

// 선택 속성은 "상태·우선순위"처럼 몇 값에 페이지가 몰려 큰 덩어리가 생기기 쉬워서 기본은 끈다
export const tagOn = (tag: Pick<PageTag, 'property' | 'type'>, choice: TagChoice): boolean => choice[tagChoiceKey(tag)] ?? tag.type === 'multi_select';

// 같은 이름은 DB·속성이 달라도 하나다(대소문자·앞뒤 공백 무시, 옵시디언 방식)
export const foldTag = (value: string): string => value.normalize('NFC').trim().toLowerCase();

/** 이 페이지가 단(켠 속성의) 태그: 합치는 열쇠 → 처음 본 철자와 그 값이 들어 있던 속성 이름들 */
function tagsOfPage(page: PageRecord, choice: TagChoice): Map<string, { value: string; properties: string[] }> {
  const found = new Map<string, { value: string; properties: string[] }>();
  if (page.status === 'unreadable') return found;
  for (const tag of page.tags ?? []) {
    const key = foldTag(tag.value);
    if (key === '' || !tagOn(tag, choice)) continue;
    const entry = found.get(key) ?? { value: tag.value.trim(), properties: [] };
    if (!entry.properties.includes(tag.property)) entry.properties.push(tag.property);
    found.set(key, entry);
  }
  return found;
}

/** 페이지가 이 태그(철자 무관)를 달았는지. 색 그룹 조건(F-51)이 태그 점과 같은 규칙을 쓰게 한다 */
export function hasTag(page: PageRecord, value: string, choice: TagChoice): boolean {
  return tagsOfPage(page, choice).has(foldTag(value));
}

/**
 * 그래프에 있는 읽을 수 있는 페이지의 태그를 점으로 더하고, 태그 → 페이지 소속 선으로 잇는다(F-48).
 * 소속 선은 연결이 아니라 페이지의 연결 수는 그대로다. 태그 점의 크기는 달린 페이지 수(`members`)로 정한다.
 */
export function withTagNodes(graph: GraphData, pages: ReadonlyMap<string, PageRecord>, choice: TagChoice): GraphData {
  const tags = new Map<string, GraphNode>();
  const propertiesOf = new Map<string, Set<string>>();
  const links: GraphLink[] = [];
  for (const node of graph.nodes) {
    const page = pages.get(node.id);
    if (!page || node.unreadable) continue;
    for (const [key, { value, properties }] of tagsOfPage(page, choice)) {
      const id = `${TAG_PREFIX}${key}`;
      const tag = tags.get(id) ?? { id, title: `#${value}`, kind: 'tag' as const, unreadable: false, degree: 0, members: 0 };
      tag.members = (tag.members ?? 0) + 1;
      tags.set(id, tag);
      const names = propertiesOf.get(id) ?? new Set<string>();
      for (const name of properties) names.add(name);
      propertiesOf.set(id, names);
      links.push({ source: id, target: node.id, bidirectional: false, kinds: [], hierarchy: false, member: true });
    }
  }
  if (tags.size === 0) return graph;
  // 태그로 쓰는 속성이 둘 이상이면 값만으로는 어느 속성인지 모르므로 이름표에 속성 이름을 붙인다("#1 · 우선순위")
  const allProperties = new Set([...propertiesOf.values()].flatMap((names) => [...names]));
  if (allProperties.size > 1) for (const [id, tag] of tags) tag.title = `${tag.title} · ${[...(propertiesOf.get(id) ?? [])].join(', ')}`;
  return { nodes: [...graph.nodes, ...tags.values()], links: [...graph.links, ...links] };
}

/** 이 태그 점(`tag:<값>`)의 값이 들어 있는 속성 이름들(켠 속성, 처음 본 순서). 선택 패널에 늘 적는다 */
export function tagPropertiesOf(pages: Iterable<PageRecord>, id: string, choice: TagChoice): string[] {
  const key = id.slice(TAG_PREFIX.length);
  const names = new Set<string>();
  for (const page of pages) for (const name of tagsOfPage(page, choice).get(key)?.properties ?? []) names.add(name);
  return [...names];
}

/** 태그 점에 달린 페이지(제목 순). 정보 패널의 "이 태그를 단 페이지" 목록(F-50) */
export function membersOf(graph: GraphData, id: string): GraphNode[] {
  const ids = new Set(graph.links.flatMap((link) => (link.member && link.source === id ? [link.target] : [])));
  return graph.nodes.filter((node) => ids.has(node.id)).sort((a, b) => a.title.localeCompare(b.title, 'ko'));
}

/** 색인에서 찾은 다중 선택·선택 속성과 그 속성을 가진 페이지 수(많은 순). "태그로 쓸 속성" 목록(F-49) */
export function foundTagProperties(pages: readonly PageRecord[]): { property: string; type: PageTag['type']; pages: number }[] {
  const found = new Map<string, { property: string; type: PageTag['type']; pages: Set<string> }>();
  for (const page of pages) {
    for (const tag of page.tags ?? []) {
      const key = tagChoiceKey(tag);
      const entry = found.get(key) ?? { property: tag.property, type: tag.type, pages: new Set() };
      entry.pages.add(page.id);
      found.set(key, entry);
    }
  }
  return [...found.values()]
    .map(({ property, type, pages: ids }) => ({ property, type, pages: ids.size }))
    .sort((a, b) => b.pages - a.pages || a.property.localeCompare(b.property, 'ko'));
}

/** 색 그룹에서 고를 태그 값(켠 속성, 처음 본 철자, 가나다순) */
export function tagValues(pages: readonly PageRecord[], choice: TagChoice): string[] {
  const values = new Map<string, string>();
  for (const page of pages) for (const [key, { value }] of tagsOfPage(page, choice)) if (!values.has(key)) values.set(key, value);
  return [...values.values()].sort((a, b) => a.localeCompare(b, 'ko'));
}

export interface TagColors {
  /** 칠할 점(페이지·태그 점) ID → Notion 색 이름 */
  colors: Map<string, NotionColor>;
  /** 범례: 이름·색이 같은 태그마다 그 색으로 칠한 페이지 수(많은 순) */
  legend: { value: string; color: NotionColor; pages: number }[];
  /** 켠 태그가 있는데 색 정보를 하나도 받지 않은 페이지 수 */
  missing: number;
}

/**
 * 태그별 색: 보이는 읽을 수 있는 페이지마다 켠 속성의 첫 태그(페이지에 나온 차례)를 골라 그 Notion 색으로 칠한다.
 * 고른 태그가 기본색(default)이면 칠하지 않는다. `skip`(색 그룹이 칠한 페이지)은 칠하지도 세지도 않는다.
 * 범례는 이름과 색이 함께 같은 것끼리 센다(DB마다 같은 이름에 다른 색을 고를 수 있다).
 * 태그 점(`tag:<값>`)은 그 태그를 단 보이는 페이지에서 가장 많이 쓴 색이다(같으면 먼저 본 색).
 * `missing`은 켠 태그가 있는데 색 정보가 하나도 없는 페이지 수다(색을 저장하기 전에 만든 지도라 "다시 만들기"가 필요하다)
 */
export function tagColorsOf(pages: Iterable<PageRecord>, shown: ReadonlySet<string>, choice: TagChoice, skip: ReadonlySet<string> = new Set()): TagColors {
  const colors = new Map<string, NotionColor>();
  const legend = new Map<string, { value: string; color: NotionColor; pages: number }>();
  const nodeVotes = new Map<string, Map<NotionColor, number>>();
  let missing = 0;
  for (const page of pages) {
    if (!shown.has(page.id) || page.status === 'unreadable') continue;
    const chosen = (page.tags ?? []).filter((tag) => foldTag(tag.value) !== '' && tagOn(tag, choice));
    // 색 그룹이 칠한 페이지는 색 정보가 없어도, 태그 점 색을 정할 때도 세지 않는다(그려진 색과 맞게)
    if (chosen.length === 0 || skip.has(page.id)) continue;
    if (chosen.every((tag) => !('color' in tag))) missing += 1;
    // 같은 값이 두 속성에 있어도 한 페이지는 태그 점 색에 한 번만 센다
    const voted = new Set<string>();
    for (const tag of chosen) {
      const tagId = `${TAG_PREFIX}${foldTag(tag.value)}`;
      if (!tag.color || tag.color === 'default' || !shown.has(tagId) || voted.has(tagId)) continue;
      voted.add(tagId);
      const votes = nodeVotes.get(tagId) ?? new Map<NotionColor, number>();
      votes.set(tag.color, (votes.get(tag.color) ?? 0) + 1);
      nodeVotes.set(tagId, votes);
    }
    const first = chosen[0];
    if (!first?.color || first.color === 'default') continue;
    colors.set(page.id, first.color);
    const key = `${foldTag(first.value)}\u0000${first.color}`;
    const entry = legend.get(key) ?? { value: first.value.trim(), color: first.color, pages: 0 };
    entry.pages += 1;
    legend.set(key, entry);
  }
  for (const [tagId, votes] of nodeVotes) {
    let best: [NotionColor, number] | undefined;
    for (const vote of votes) if (best === undefined || vote[1] > best[1]) best = vote;
    if (best && !skip.has(tagId)) colors.set(tagId, best[0]);
  }
  return { colors, legend: [...legend.values()].sort((a, b) => b.pages - a.pages || a.value.localeCompare(b.value, 'ko')), missing };
}
