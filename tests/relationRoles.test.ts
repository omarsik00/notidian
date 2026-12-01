import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkStyleOf } from '../src/graph/linkStyle.ts';
import { applyRelationRoles, guessRole, parseRoleOverrides, relationProperties } from '../src/graph/relationRoles.ts';
import type { RawLink } from '../src/graph/types.ts';
import { visibleGraph } from '../src/graph/visibleGraph.ts';
import type { PageRecord } from '../src/graph/types.ts';

const rel = (from: string, to: string, property: string): RawLink => ({ from, to, evidence: { kinds: ['relation'], property } });

test('relation 역할 짐작: Notion 하위 항목·종속성 이름(대소문자·공백·붙임표 무시), 모르면 일반(F-55)', () => {
  assert.equal(guessRole('Parent item'), 'parent');
  assert.equal(guessRole('Sub-item'), 'child');
  assert.equal(guessRole('sub item'), 'child');
  assert.equal(guessRole('상위 항목'), 'parent');
  assert.equal(guessRole('하위 항목'), 'child');
  assert.equal(guessRole('Blocked by'), 'blockedBy');
  assert.equal(guessRole('Blocking'), 'blocking');
  assert.equal(guessRole('관련 문서'), 'none');
  assert.equal(guessRole('Parent item 2'), 'none', '이름이 정확히 같을 때만(속성을 복사해 이름이 바뀌면 직접 고른다)');
});

test('relation 역할 적용: 상위 → 하위, 막는 일 → 막히는 일로 방향을 맞추고 종류를 바꾼다(F-55)', () => {
  const links = [rel('child', 'parent', 'Parent item'), rel('parent', 'child', 'Sub-item'), rel('b', 'a', 'Blocked by'), rel('a', 'b', 'Blocking'), rel('x', 'y', '관련')];
  const out = applyRelationRoles(links, {});
  assert.deepEqual(
    out.map((link) => [link.from, link.to, link.evidence?.kinds.join()]),
    [
      ['parent', 'child', 'subItem'],
      ['a', 'b', 'dependency'],
      ['x', 'y', 'relation'],
    ],
    '양쪽 속성으로 생긴 같은 방향 연결은 하나로',
  );
  assert.deepEqual(out.map((link) => link.evidence?.property), ['Sub-item', 'Blocking', '관련'], '근거 속성은 선이 나가는 쪽 페이지의 속성(Sub-item·Blocking)');
  assert.equal(applyRelationRoles([rel('child', 'parent', 'Parent item')], {})[0]?.evidence?.property, 'Parent item', '한쪽만 있으면 그 속성');
});

test('relation 역할 적용: 사용자가 바꾼 역할이 짐작보다 먼저고, none이면 일반 relation(F-55)', () => {
  const links = [rel('a', 'b', '선행'), rel('c', 'd', 'Sub-item')];
  const out = applyRelationRoles(links, { 선행: 'blocking', 'Sub-item': 'none' });
  assert.deepEqual(out.map((link) => link.evidence?.kinds.join()), ['dependency', 'relation']);
});

test('relation 역할 적용: 같은 연결의 다른 종류(@언급)는 원래 방향에 문장 근거와 함께 남는다(F-55)', () => {
  const mixed: RawLink = { from: 'child', to: 'parent', evidence: { kinds: ['mention', 'relation'], property: 'Parent item', before: '앞 ', match: '상위', after: ' 뒤' } };
  const out = applyRelationRoles([mixed], {});
  assert.deepEqual(out[0], { from: 'parent', to: 'child', evidence: { kinds: ['subItem'], property: 'Parent item' } });
  assert.deepEqual(out[1], { from: 'child', to: 'parent', evidence: { kinds: ['mention'], before: '앞 ', match: '상위', after: ' 뒤' } });
});

test('relation 속성 목록: 역할 있는 것 먼저·연결 많은 순, 역할과 바꿨는지(F-55). 저장값 검사', () => {
  const links = [rel('a', 'b', 'Sub-item'), rel('c', 'd', 'Sub-item'), rel('e', 'f', '관련'), { from: 'g', to: 'h', evidence: { kinds: ['mention' as const], property: '메모' } }, { from: 'i', to: 'j' }];
  assert.deepEqual(
    relationProperties([...links, rel('k', 'l', '안건'), rel('m', 'n', '안건'), rel('o', 'p', '안건')], {}).map((item) => item.property),
    ['Sub-item', '안건', '관련'],
    '역할이 있는 속성이 연결 수가 적어도 먼저',
  );
  assert.deepEqual(relationProperties(links, { 관련: 'blocking' }), [
    { property: 'Sub-item', links: 2, role: 'child', overridden: false },
    { property: '관련', links: 1, role: 'blocking', overridden: true },
  ]);
  assert.deepEqual(parseRoleOverrides({ a: 'parent', b: 'nope', c: 3 }), { a: 'parent' });
  assert.deepEqual(parseRoleOverrides([1]), {});
  assert.deepEqual(parseRoleOverrides(null), {});
});

test('선 모양: 종속성 > 하위 항목 > relation(F-55)', () => {
  assert.equal(linkStyleOf(['relation', 'dependency']), 'dependency');
  assert.equal(linkStyleOf(['mention', 'subItem']), 'subItem');
});

test('그래프: 하위 항목 선은 한 방향(상위 → 하위)으로 합치고, 종류를 끄면 그 선만 빠진다(F-55)', () => {
  const page = (id: string): PageRecord => ({ id, title: id, kind: 'dbItem', url: '', lastEdited: '2026-12-01T00:00:00.000Z', status: 'ok', failCount: 0 });
  const pages = ['p', 'c', 'a', 'b'].map(page);
  const links = [rel('p', 'c', 'Sub-item'), rel('c', 'p', 'Parent item'), rel('b', 'a', 'Blocked by'), rel('a', 'b', 'Blocking')];
  const base = { hierarchy: false, hidden: { page: false, dbItem: false, unreadable: false }, hideIsolated: false, keep: [] };
  const all = visibleGraph(pages, links, base).graph.links;
  assert.deepEqual(
    all.map((link) => [link.source, link.target, link.bidirectional, link.kinds.join()]),
    [
      ['p', 'c', false, 'subItem'],
      ['a', 'b', false, 'dependency'],
    ],
  );
  const noSub = visibleGraph(pages, links, { ...base, hiddenLinks: new Set(['subItem'] as const) }).graph.links;
  assert.deepEqual(noSub.map((link) => link.kinds.join()), ['dependency']);
  const plain = visibleGraph(pages, links, { ...base, relationRoles: { 'Sub-item': 'none', 'Parent item': 'none' } }).graph.links;
  assert.equal(plain[0]?.bidirectional, true, '역할을 끄면 예전처럼 양쪽 relation');
});

test('relation 역할 적용: 같은 방향 조각은 하나로 합친다. 종류는 모두, 문장은 @언급 것, 속성은 역할 것(F-55, 코드 검토)', () => {
  const mixed: RawLink = { from: 'p', to: 'c', evidence: { kinds: ['mention', 'relation'], property: 'Sub-item', before: '앞 ', match: '하위', after: ' 뒤' } };
  assert.deepEqual(applyRelationRoles([mixed], {}), [{ from: 'p', to: 'c', evidence: { kinds: ['subItem', 'mention'], property: 'Sub-item', before: '앞 ', match: '하위', after: ' 뒤' } }]);
  // 뒤집힌 종속성이 반대쪽에서 온 @언급과 같은 방향이 되면 합친다
  const out = applyRelationRoles([rel('b', 'a', 'Blocked by'), { from: 'a', to: 'b', evidence: { kinds: ['mention'], match: 'B' } }], {});
  assert.deepEqual(out, [{ from: 'a', to: 'b', evidence: { kinds: ['dependency', 'mention'], property: 'Blocked by', match: 'B' } }]);
});

test('relation 속성 이름: 문장이 나온 글 속성과 같으면 relation 속성이 아니다(F-55, 코드 검토)', () => {
  const fromText: RawLink = { from: 'a', to: 'b', evidence: { kinds: ['mention', 'relation'], property: '메모', quoteProperty: '메모', match: 'B' } };
  assert.deepEqual(relationProperties([fromText], {}), []);
  assert.deepEqual(applyRelationRoles([fromText], { 메모: 'child' }), [fromText], '어느 relation 속성인지 몰라 바꾸지 않는다');
});

test('종속성 화살촉 방향: 같은 쌍의 @언급 방향이 아니라 종속성의 방향을 본다(F-55, 코드 검토)', async () => {
  const { mergeLinks } = await import('../src/graph/mergeLinks.ts');
  const merged = mergeLinks(applyRelationRoles([rel('a', 'b', 'Blocked by'), { from: 'a', to: 'b', evidence: { kinds: ['mention'] } }], {}));
  assert.equal(merged.length, 1);
  const link = merged[0];
  assert.ok(link);
  // b가 a를 막는다: 선이 a → b로 먼저 만들어졌으면 종속성은 거꾸로(back)
  const forward = link.directions?.forward ?? link.kinds;
  const back = link.directions?.back ?? [];
  assert.equal(link.source === 'b' ? forward.includes('dependency') : back.includes('dependency'), true);
  assert.equal(link.source === 'b' ? back.includes('dependency') : forward.includes('dependency'), false, '반대 방향은 @언급뿐이라 서로 막는 것이 아니다');
});
