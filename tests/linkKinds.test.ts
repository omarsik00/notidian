import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterLinkKinds } from '../src/graph/filter.ts';
import { linkStyleOf } from '../src/graph/linkStyle.ts';
import { mergeLinks } from '../src/graph/mergeLinks.ts';
import { withSyncedLinks } from '../src/graph/syncedLinks.ts';
import type { PageRecord, RawLink } from '../src/graph/types.ts';
import { visibleGraph } from '../src/graph/visibleGraph.ts';
import { SHOW_ALL } from '../src/graph/filter.ts';

const page = (id: string, extra: Partial<PageRecord> = {}): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });

test('선 종류: 같은 쌍의 종류를 두 방향 모두 모으고, 근거 없는 옛 연결은 링크로 본다(F-40)', () => {
  const merged = mergeLinks([
    { from: 'a', to: 'b', evidence: { kinds: ['mention'] } },
    { from: 'b', to: 'a', evidence: { kinds: ['relation', 'mention'] } },
    { from: 'a', to: 'c' },
  ]);
  assert.deepEqual(merged, [
    { source: 'a', target: 'b', bidirectional: true, kinds: ['mention', 'relation'], directions: { forward: ['mention'], back: ['relation', 'mention'] } },
    { source: 'a', target: 'c', bidirectional: false, kinds: ['link'] },
  ]);
});

test('선 모양: relation > 동기화 > @언급 > 링크·페이지로 연결 순으로 하나를 고른다(F-41)', () => {
  assert.equal(linkStyleOf(['mention', 'relation', 'link']), 'relation');
  assert.equal(linkStyleOf(['link', 'synced', 'mention']), 'synced');
  assert.equal(linkStyleOf(['linkToPage', 'mention']), 'mention');
  assert.equal(linkStyleOf(['linkToPage', 'link']), 'plain');
  assert.equal(linkStyleOf([]), 'plain');
});

test('선 종류 거르기: 숨긴 종류를 빼고, 남은 종류가 없는 연결은 지운다(F-44)', () => {
  const links: RawLink[] = [
    { from: 'a', to: 'b', evidence: { kinds: ['mention', 'relation'], property: '과제' } },
    { from: 'a', to: 'c', evidence: { kinds: ['mention'] } },
    { from: 'a', to: 'd' },
  ];
  assert.equal(filterLinkKinds(links, new Set()), links, '숨긴 종류가 없으면 그대로');
  assert.deepEqual(filterLinkKinds(links, new Set(['mention'])), [
    { from: 'a', to: 'b', evidence: { kinds: ['relation'], property: '과제' } },
    { from: 'a', to: 'd' },
  ]);
  assert.deepEqual(filterLinkKinds(links, new Set(['link'])).map((link) => link.to), ['b', 'c'], '근거 없는 옛 연결은 링크로 숨긴다');
});

test('선 종류 거르기: 남은 종류로 설명할 수 없는 근거(문장·속성 이름)는 뺀다(F-44)', () => {
  const both: RawLink = { from: 'a', to: 'b', evidence: { kinds: ['mention', 'relation'], property: '회의', before: '이번 ', match: 'B', after: ' 결정' } };
  assert.deepEqual(filterLinkKinds([both], new Set(['mention'])), [{ from: 'a', to: 'b', evidence: { kinds: ['relation'], property: '회의' } }], '@언급을 끄면 문장을 빼고 속성 이름은 남긴다');
  const synced: RawLink = { from: 'a', to: 'b', evidence: { kinds: ['mention', 'synced'], property: '메모', match: 'B', quoteProperty: '메모' } };
  assert.deepEqual(filterLinkKinds([synced], new Set(['mention'])), [{ from: 'a', to: 'b', evidence: { kinds: ['synced'] } }], '동기화만 남으면 문장·속성 이름 모두 뺀다');
});

test('선 종류 거르기: 화면 그래프의 연결 수·선이 함께 바뀐다(F-44)', () => {
  const pages = [page('a'), page('b'), page('c')];
  const links: RawLink[] = [
    { from: 'a', to: 'b', evidence: { kinds: ['mention'] } },
    { from: 'a', to: 'c', evidence: { kinds: ['relation'] } },
  ];
  const options = { hierarchy: false, hidden: SHOW_ALL, hideIsolated: false, keep: [] };
  const all = visibleGraph(pages, links, options);
  assert.equal(all.graph.nodes.find((n) => n.id === 'a')?.degree, 2);
  const noMention = visibleGraph(pages, links, { ...options, hiddenLinks: new Set(['mention'] as const) });
  assert.deepEqual(noMention.graph.links.map((l) => [l.target, l.kinds]), [['c', ['relation']]]);
  assert.equal(noMention.graph.nodes.find((n) => n.id === 'a')?.degree, 1);
});

test('동기화 블록: 사본이 있는 페이지 → 원본이 있는 페이지, 이미 있는 연결에는 종류만 더한다(F-43)', () => {
  const pages = [
    page('orig', { synced: { originals: ['blk1', 'blk2'], refs: [] } }),
    page('copy', { synced: { originals: [], refs: ['blk1'] } }),
    page('both', { synced: { originals: [], refs: ['blk2'] } }),
    page('self', { synced: { originals: ['blk3'], refs: ['blk3'] } }),
    page('lost', { synced: { originals: [], refs: ['nowhere'] } }),
    page('gone', { status: 'unreadable', synced: { originals: ['blk4'], refs: [] } }),
    page('toGone', { synced: { originals: [], refs: ['blk4'] } }),
  ];
  const links: RawLink[] = [{ from: 'both', to: 'orig', evidence: { kinds: ['mention'], match: '원본' } }];
  const result = withSyncedLinks(pages, links);
  assert.deepEqual(result, [
    { from: 'both', to: 'orig', evidence: { kinds: ['mention', 'synced'], match: '원본' } },
    { from: 'copy', to: 'orig', evidence: { kinds: ['synced'] } },
  ], '원본이 같은 페이지·찾을 수 없음·읽을 수 없는 페이지면 연결하지 않는다');
  assert.deepEqual(links, [{ from: 'both', to: 'orig', evidence: { kinds: ['mention'], match: '원본' } }], '받은 연결은 바꾸지 않는다');
  assert.equal(withSyncedLinks([page('a')], links), links, '동기화 블록이 없으면 그대로');
});

test('동기화 블록: 근거를 모으기 전 연결에는 종류를 지어내지 않는다(F-43)', () => {
  const pages = [page('orig', { synced: { originals: ['b'], refs: [] } }), page('copy', { synced: { originals: [], refs: ['b'] } })];
  const old: RawLink[] = [{ from: 'copy', to: 'orig' }];
  assert.deepEqual(withSyncedLinks(pages, old), [{ from: 'copy', to: 'orig' }]);
});

test('화면 그래프: 선 종류 거르기를 반영한 연결을 함께 돌려준다(근거·경로 방향용, F-44)', () => {
  const pages = [page('a'), page('b')];
  const links: RawLink[] = [
    { from: 'a', to: 'b', evidence: { kinds: ['mention'] } },
    { from: 'b', to: 'a', evidence: { kinds: ['relation'] } },
  ];
  const result = visibleGraph(pages, links, { hierarchy: false, hidden: SHOW_ALL, hideIsolated: false, keep: [], hiddenLinks: new Set(['mention'] as const) });
  assert.deepEqual(result.links, [{ from: 'b', to: 'a', evidence: { kinds: ['relation'] } }]);
});
