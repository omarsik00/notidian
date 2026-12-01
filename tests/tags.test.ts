import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGraph } from '../src/graph/buildGraph.ts';
import { assignGroups, groupLabel, parseGroups } from '../src/graph/colorGroups.ts';
import { localSubgraph, SHOW_ALL } from '../src/graph/filter.ts';
import { shortestPath } from '../src/graph/path.ts';
import { buildRows } from '../src/graph/rows.ts';
import { foundTagProperties, membersOf, tagColorsOf, tagOn, tagPropertiesOf, tagValues, withTagNodes } from '../src/graph/tags.ts';
import type { PageRecord, PageTag, RawLink } from '../src/graph/types.ts';
import { visibleGraph } from '../src/graph/visibleGraph.ts';
import { summarizePage } from '../src/notion/pageMapping.ts';

const page = (id: string, extra: Partial<PageRecord> = {}): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });
const multi = (value: string, property = '태그'): PageTag => ({ property, type: 'multi_select', value });
const pick = (value: string, property = '상태'): PageTag => ({ property, type: 'select', value });

test('태그 추출: 다중 선택·선택 값을 속성 이름과 함께 뽑고, 빈 값은 뺀다(F-47)', () => {
  const summary = summarizePage({
    id: '11111111-1111-1111-1111-111111111111',
    properties: {
      이름: { type: 'title', title: [{ plain_text: '회의' }] },
      태그: { type: 'multi_select', multi_select: [{ name: '디자인' }, { name: '백엔드' }, { name: '' }] },
      상태: { type: 'select', select: { name: '진행 중' } },
      우선순위: { type: 'select', select: null },
      메모: { type: 'rich_text', rich_text: [] },
    },
  });
  assert.deepEqual(summary?.tags, [multi('디자인'), multi('백엔드'), pick('진행 중')]);
  assert.deepEqual(summarizePage({ id: '11111111-1111-1111-1111-111111111111' })?.tags, []);
});

test('태그 속성 고르기: 다중 선택은 기본 켜짐, 선택은 기본 꺼짐, 고른 값이 먼저(F-49)', () => {
  assert.equal(tagOn(multi('a'), {}), true);
  assert.equal(tagOn(pick('a'), {}), false);
  assert.equal(tagOn(multi('a'), { 'multi_select:태그': false }), false);
  assert.equal(tagOn(pick('a'), { 'select:상태': true }), true);
  const pages = [page('a', { tags: [multi('x'), pick('y')] }), page('b', { tags: [multi('z')] }), page('c', { tags: [multi('x', '분류')] })];
  assert.deepEqual(foundTagProperties(pages), [
    { property: '태그', type: 'multi_select', pages: 2 },
    { property: '분류', type: 'multi_select', pages: 1 },
    { property: '상태', type: 'select', pages: 1 },
  ], '페이지 많은 순');
  // 같은 이름이 DB마다 다른 종류면 칸을 따로 두고, 각 칸이 그 종류의 판정과 같다
  const mixed = [page('a', { tags: [multi('x', '분류')] }), page('b', { tags: [pick('y', '분류')] })];
  assert.deepEqual(foundTagProperties(mixed).map((p) => `${p.property}/${p.type}`), ['분류/multi_select', '분류/select']);
  assert.equal(tagOn(pick('y', '분류'), { 'multi_select:분류': true }), false, '다중 선택 칸을 켜도 선택 칸은 따로');
});

test('태그 점: 켠 속성 값마다 점 하나, 대소문자·공백 무시로 합치고 처음 철자를 쓴다(F-48)', () => {
  const pages = [
    page('a', { tags: [multi('Design'), pick('완료')] }),
    page('b', { tags: [multi(' design '), multi('design', '분류')] }),
    page('c', { tags: [multi('백엔드')] }),
    page('gone', { status: 'unreadable', tags: [multi('Design')] }),
  ];
  const base = buildGraph(pages, [{ from: 'a', to: 'b' }], { hierarchy: false });
  const graph = withTagNodes(base, new Map(pages.map((p) => [p.id, p])), {});
  const tags = graph.nodes.filter((node) => node.kind === 'tag');
  assert.deepEqual(
    tags.map((node) => [node.id, node.title, node.members, node.degree]),
    [
      // 태그로 쓰는 속성이 둘(태그·분류)이라 이름표에 속성 이름이 붙는다
      ['tag:design', '#Design · 태그, 분류', 2, 0],
      ['tag:백엔드', '#백엔드 · 태그', 1, 0],
    ],
  );
  const members = graph.links.filter((link) => link.member);
  assert.deepEqual(members.map((link) => [link.source, link.target]), [['tag:design', 'a'], ['tag:design', 'b'], ['tag:백엔드', 'c']], '같은 페이지의 같은 값은 선 하나, 읽을 수 없는 페이지는 없음');
  assert.ok(members.every((link) => !link.bidirectional && link.kinds.length === 0 && !link.hierarchy));
  assert.equal(graph.nodes.find((node) => node.id === 'a')?.degree, 1, '페이지의 연결 수는 그대로');
  assert.deepEqual(membersOf(graph, 'tag:design').map((node) => node.id), ['a', 'b']);
  assert.equal(withTagNodes(base, new Map(), {}), base, '태그가 없으면 그대로');
});

test('소속 선은 연결이 아니다: 받은·보낸 연결, 경로에 넣지 않는다(F-48)', () => {
  const pages = [page('a', { tags: [multi('t')] }), page('b', { tags: [multi('t')] })];
  const graph = withTagNodes(buildGraph(pages, [], { hierarchy: false }), new Map(pages.map((p) => [p.id, p])), {});
  assert.ok(buildRows(graph).every((row) => row.received === 0 && row.sent === 0));
  assert.equal(shortestPath(graph, { from: 'a', to: 'b' }), null, '태그를 거쳐 가는 길은 없다');
});

test('주변만 보기: 태그를 거쳐 퍼지지 않고, 남은 페이지의 태그 점은 함께 보인다. 태그가 중심이면 그 페이지들(F-48)', () => {
  const pages = [page('a', { tags: [multi('t')] }), page('b'), page('c', { tags: [multi('t')] }), page('d', { tags: [multi('u')] })];
  const links: RawLink[] = [{ from: 'a', to: 'b' }, { from: 'c', to: 'd' }];
  const graph = withTagNodes(buildGraph(pages, links, { hierarchy: false }), new Map(pages.map((p) => [p.id, p])), {});
  const ids = (data: { nodes: { id: string }[] }): string[] => data.nodes.map((node) => node.id).sort();
  assert.deepEqual(ids(localSubgraph(graph, 'a', 1)), ['a', 'b', 'tag:t']);
  const around = localSubgraph(graph, 'a', 1);
  assert.deepEqual(around.links.filter((link) => link.member).map((link) => link.target), ['a'], '남지 않은 페이지로 가는 소속 선은 없다');
  assert.deepEqual(ids(localSubgraph(graph, 'tag:t', 1)), ['a', 'c', 'tag:t']);
  assert.deepEqual(ids(localSubgraph(graph, 'tag:t', 2)), ['a', 'b', 'c', 'd', 'tag:t', 'tag:u']);
});

test('화면 그래프: 스위치를 켜면 태그 점을 더하고, 목록 줄에는 넣지 않으며 외톨이 숨기기는 페이지 기준(F-48)', () => {
  const pages = [page('a', { tags: [multi('t')] }), page('b'), page('lonely', { tags: [multi('t'), multi('only')] })];
  const links: RawLink[] = [{ from: 'a', to: 'b' }];
  const options = { hierarchy: false, hidden: SHOW_ALL, hideIsolated: true, keep: [] };
  const off = visibleGraph(pages, links, options);
  assert.equal(off.graph.nodes.some((node) => node.kind === 'tag'), false, '기본은 꺼짐');
  const on = visibleGraph(pages, links, { ...options, tags: { show: true, choice: {} } });
  assert.deepEqual(on.graph.nodes.map((node) => node.id).sort(), ['a', 'b', 'tag:t'], '외톨이 페이지는 태그가 있어도 숨기고, 그 페이지만 단 태그도 없다');
  assert.deepEqual(on.rows.map((row) => row.id).sort(), ['a', 'b']);
  assert.deepEqual(on.groupRows.map((row) => [row.id, row.title]), [['tag:t', '#t']]);
  assert.deepEqual([...on.kindVisible].sort(), ['a', 'b', 'lonely']);
});

test('색 그룹 태그 조건: 켠 속성의 값을 대소문자 무시로 맞추고 이름은 #값(F-51)', () => {
  const pages = [page('a', { tags: [multi('Design')] }), page('b', { tags: [pick('design')] }), page('c')];
  const groups = [{ rule: { kind: 'tag' as const, value: 'design' }, color: 2 }];
  assert.deepEqual([...assignGroups(pages, groups)], [['a', 0]], '선택 속성은 기본 꺼짐이라 b는 아님');
  assert.deepEqual([...assignGroups(pages, groups, { 'select:상태': true })].map(([id]) => id), ['a', 'b']);
  assert.equal(groupLabel({ kind: 'tag', value: 'Design' }, { database: () => '', page: () => '' }), '#Design');
  assert.deepEqual(parseGroups([{ rule: { kind: 'tag', value: 'x' }, color: 0 }, { rule: { kind: 'title', value: 'y' }, color: 1 }]).map((group) => group.rule.kind), ['tag', 'title']);
  assert.deepEqual(tagValues([...pages, page('d', { tags: [multi('backend')] })], {}), ['backend', 'Design'], '고를 값은 켠 속성의 값(처음 철자, 정렬)');
});

test('태그 점 이름표: 태그로 쓰는 속성이 둘 이상이면 속성 이름을 붙이고, 하나면 값만. 패널에는 늘 속성 이름(F-48·F-50)', () => {
  const titles = (pages: PageRecord[], choice = {}): string[] =>
    withTagNodes(buildGraph(pages, [], { hierarchy: false }), new Map(pages.map((p) => [p.id, p])), choice)
      .nodes.filter((node) => node.kind === 'tag')
      .map((node) => node.title);
  const one = [page('a', { tags: [multi('1')] }), page('b', { tags: [multi('12')] })];
  assert.deepEqual(titles(one), ['#1', '#12'], '속성 하나: 값만');
  const two = [page('a', { tags: [multi('1', '우선순위')] }), page('b', { tags: [multi('디자인'), multi('1')] })];
  assert.deepEqual(titles(two), ['#1 · 우선순위, 태그', '#디자인 · 태그'], '같은 값이 두 속성에 있으면 둘 다');
  assert.deepEqual(titles([page('a', { tags: [multi('1'), pick('1')] })]), ['#1'], '꺼진 속성(선택)은 세지 않는다');
  assert.deepEqual(tagPropertiesOf(two, 'tag:1', {}), ['우선순위', '태그']);
  assert.deepEqual(tagPropertiesOf(one, 'tag:1', {}), ['태그']);
  assert.deepEqual(tagPropertiesOf(one, 'tag:없음', {}), []);
});

test('태그 색 추출: Notion 선택지 색을 함께 저장하고, 모르는 색 이름은 기본색으로 둔다(태그별 색)', () => {
  const summary = summarizePage({
    id: '11111111-1111-1111-1111-111111111111',
    properties: {
      태그: { type: 'multi_select', multi_select: [{ name: '디자인', color: 'blue' }, { name: '백엔드', color: 'rainbow' }] },
      상태: { type: 'select', select: { name: '진행 중', color: 'green' } },
    },
  });
  assert.deepEqual(summary?.tags, [{ ...multi('디자인'), color: 'blue' }, { ...multi('백엔드'), color: 'default' }, { ...pick('진행 중'), color: 'green' }], '모르는 색은 칠하지 않지만 받은 것으로 친다(다시 만들기 안내가 남지 않게)');
  const plain = summarizePage({ id: '11111111-1111-1111-1111-111111111111', properties: { 태그: { type: 'multi_select', multi_select: [{ name: '기타', color: 'default' }] } } });
  assert.deepEqual(plain?.tags, [{ ...multi('기타'), color: 'default' }], '기본색도 저장한다(색을 아직 안 받은 옛 태그와 구분)');
});

test('태그별 색: 켠 속성의 첫 태그 색으로 페이지와 태그 점을 칠하고, 색 정보가 없거나 기본색이면 칠하지 않는다. 범례는 많은 순(태그별 색)', () => {
  const pages = [
    page('a', { tags: [{ ...pick('진행 중'), color: 'green' }, { ...multi('디자인'), color: 'blue' }] }),
    page('b', { tags: [{ ...multi('디자인'), color: 'blue' }] }),
    page('c', { tags: [{ ...multi('기타'), color: 'default' }] }),
    page('d', { tags: [multi('옛 태그')] }),
    page('hidden', { tags: [{ ...multi('디자인'), color: 'blue' }] }),
    page('locked', { status: 'unreadable', tags: [{ ...multi('디자인'), color: 'red' }] }),
  ];
  const shown = new Set(['a', 'b', 'c', 'd', 'locked', 'tag:디자인']);
  const result = tagColorsOf(pages, shown, {});
  assert.deepEqual([...result.colors].sort(), [['a', 'blue'], ['b', 'blue'], ['tag:디자인', 'blue']], '선택 속성(상태)은 기본으로 꺼져 있어 a도 다중 선택의 첫 태그 색');
  assert.deepEqual(result.legend, [{ value: '디자인', color: 'blue', pages: 2 }]);
  assert.equal(result.missing, 1, '색 정보가 없는 태그를 단 페이지 수(다시 만들기 안내). 기본색 태그(c)는 세지 않는다');
  const withStatus = tagColorsOf(pages, shown, { 'select:상태': true });
  assert.equal(withStatus.colors.get('a'), 'green', '켠 속성 중 페이지에 처음 나온 태그');
});

test('태그별 색: 같은 이름이라도 색이 다르면 범례를 나누고, 태그 점은 가장 많이 쓴 색. 색 그룹이 칠한 페이지는 세지 않는다(태그별 색)', () => {
  const pages = [
    page('a', { tags: [{ ...multi('디자인'), color: 'blue' }] }),
    page('b', { tags: [{ ...multi('디자인'), color: 'red' }] }),
    page('c', { tags: [{ ...multi('디자인'), color: 'red' }] }),
    page('d', { tags: [{ ...multi('디자인'), color: 'red' }] }),
  ];
  const shown = new Set(['a', 'b', 'c', 'd', 'tag:디자인']);
  const result = tagColorsOf(pages, shown, {});
  assert.deepEqual(result.legend, [
    { value: '디자인', color: 'red', pages: 3 },
    { value: '디자인', color: 'blue', pages: 1 },
  ]);
  assert.equal(result.colors.get('tag:디자인'), 'red', '먼저 본 색(blue)이 아니라 가장 많은 색');
  const grouped = tagColorsOf(pages, shown, {}, new Set(['b', 'c']));
  assert.deepEqual(grouped.legend, [{ value: '디자인', color: 'blue', pages: 1 }, { value: '디자인', color: 'red', pages: 1 }].sort((x, y) => x.color.localeCompare(y.color)));
  assert.equal(grouped.colors.has('b'), false, '색 그룹이 칠한 페이지는 태그 색을 주지 않는다');
  const old = [page('x', { tags: [multi('옛 태그')] }), page('y', { tags: [multi('옛 태그')] })];
  assert.equal(tagColorsOf(old, new Set(['x', 'y']), {}, new Set(['x'])).missing, 1, '색 그룹이 칠한 페이지는 색 정보가 없어도 다시 만들기 안내에 세지 않는다');
});
