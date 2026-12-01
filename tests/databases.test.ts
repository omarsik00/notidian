import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGraph } from '../src/graph/buildGraph.ts';
import { withDatabaseNodes } from '../src/graph/databases.ts';
import type { DatabasePlace } from '../src/graph/databases.ts';
import { localSubgraph, SHOW_ALL } from '../src/graph/filter.ts';
import { linksCsv } from '../src/graph/exportCsv.ts';
import { shortestPath } from '../src/graph/path.ts';
import { membersOf } from '../src/graph/tags.ts';
import type { PageRecord, RawLink } from '../src/graph/types.ts';
import { visibleGraph } from '../src/graph/visibleGraph.ts';
import { fetchDataSourceInfo } from '../src/notion/endpoints.ts';
import { FakeNotion } from './helpers/fakeNotion.ts';

const page = (id: string, extra: Partial<PageRecord> = {}): PageRecord => ({ id, title: id, kind: 'page', url: '', lastEdited: '', status: 'ok', failCount: 0, ...extra });
const item = (id: string, databaseId: string, extra: Partial<PageRecord> = {}): PageRecord => page(id, { kind: 'dbItem', databaseId, ...extra });
const names = (id: string): string => ({ tasks: '할 일', meets: '회의' })[id] ?? '이름 없는 DB';

test('DB 정보 읽기: 이름·상위 페이지·주소를 한 요청으로, 상위가 페이지가 아니면 상위 없음(F-53·NF-20)', async () => {
  const fake = new FakeNotion();
  fake.dataSources.set('ds1', '할 일');
  fake.dataSourceParents.set('ds1', { type: 'page_id', page_id: '11111111-1111-1111-1111-111111111111' });
  fake.dataSources.set('ds2', '회의');
  fake.dataSourceParents.set('ds2', { type: 'workspace', workspace: true });
  assert.deepEqual(await fetchDataSourceInfo(fake.request, 'ds1'), {
    title: '할 일',
    parentPageId: '11111111-1111-1111-1111-111111111111',
    url: 'https://app.notion.com/p/ds1',
  });
  assert.deepEqual(await fetchDataSourceInfo(fake.request, 'ds2'), { title: '회의', url: 'https://app.notion.com/p/ds2' });
  assert.equal(await fetchDataSourceInfo(fake.request, 'missing'), undefined, '읽을 수 없으면 없음');
  assert.deepEqual(fake.calls, ['GET /v1/data_sources/ds1', 'GET /v1/data_sources/ds2', 'GET /v1/data_sources/missing']);
  fake.inject('/v1/data_sources/ds1', { status: 502, body: { code: 'bad_gateway' } });
  await assert.rejects(fetchDataSourceInfo(fake.request, 'ds1'), /502/, '일시 오류는 오류로 올린다');
});

test('DB 점: 항목이 보이는 DB마다 점 하나와 소속 선, 이름·DB 색 번호, 연결 수는 그대로(F-52)', () => {
  const pages = [item('a', 'tasks'), item('b', 'tasks'), item('c', 'meets'), item('gone', 'meets', { status: 'unreadable' }), page('p')];
  const base = buildGraph(pages, [{ from: 'a', to: 'p' }], { hierarchy: false });
  const graph = withDatabaseNodes(base, new Map(pages.map((p) => [p.id, p])), { nameOf: names, places: {}, hierarchy: false });
  const dbs = graph.nodes.filter((node) => node.kind === 'database');
  assert.deepEqual(dbs.map((node) => [node.id, node.title, node.members, node.degree, node.group]), [
    ['db:tasks', '할 일', 2, 0, 'tasks'],
    ['db:meets', '회의', 1, 0, 'meets'],
  ]);
  assert.deepEqual(membersOf(graph, 'db:tasks').map((node) => node.id), ['a', 'b']);
  assert.ok(graph.links.filter((link) => link.source.startsWith('db:')).every((link) => link.member && !link.hierarchy));
  assert.equal(graph.nodes.find((node) => node.id === 'a')?.degree, 1);
  assert.equal(shortestPath(graph, { from: 'a', to: 'b' }), null, 'DB를 거쳐 가는 길은 없다');
  assert.equal(withDatabaseNodes(buildGraph([page('p')], [], { hierarchy: false }), new Map(), { nameOf: names, places: {}, hierarchy: false }).nodes.length, 1, 'DB 항목이 없으면 그대로');
});

test('DB 상위 페이지 선: 하위 페이지 선을 켰고 상위 페이지가 그래프에 있을 때만(F-53)', () => {
  const pages = [page('home'), item('a', 'tasks'), item('c', 'meets')];
  const places: Record<string, DatabasePlace> = { tasks: { parentPageId: 'home' }, meets: { parentPageId: 'elsewhere' } };
  const lookup = new Map(pages.map((p) => [p.id, p]));
  const parents = (hierarchy: boolean): string[][] =>
    withDatabaseNodes(buildGraph(pages, [], { hierarchy }), lookup, { nameOf: names, places, hierarchy })
      .links.filter((link) => link.hierarchy)
      .map((link) => [link.source, link.target]);
  assert.deepEqual(parents(true), [['home', 'db:tasks']]);
  assert.deepEqual(parents(false), []);
});

test('화면 그래프: DB 점은 스위치로 켜고, 목록 줄에 넣지 않으며 범례로 DB 항목을 숨기면 함께 숨는다(F-52)', () => {
  const pages = [item('a', 'tasks'), page('p')];
  const links: RawLink[] = [{ from: 'a', to: 'p' }];
  const options = { hierarchy: false, hidden: SHOW_ALL, hideIsolated: false, keep: [] };
  const databases = { show: true, places: {}, nameOf: names };
  assert.equal(visibleGraph(pages, links, options).graph.nodes.some((node) => node.kind === 'database'), false, '기본은 꺼짐');
  const on = visibleGraph(pages, links, { ...options, databases });
  assert.deepEqual(on.groupRows.map((row) => [row.id, row.title]), [['db:tasks', '할 일']]);
  assert.deepEqual(on.rows.map((row) => row.id).sort(), ['a', 'p']);
  const hiddenItems = visibleGraph(pages, links, { ...options, hidden: { ...SHOW_ALL, dbItem: true }, databases });
  assert.equal(hiddenItems.graph.nodes.some((node) => node.kind === 'database'), false);
});

test('DB 점과 태그 점을 함께 켜면 태그는 페이지에만 달리고, 주변 보기는 DB를 거쳐 퍼지지 않는다(F-48·F-52)', () => {
  const pages = [item('a', 'tasks', { tags: [{ property: '태그', type: 'multi_select', value: 't' }] }), item('b', 'tasks'), page('p')];
  const links: RawLink[] = [{ from: 'a', to: 'p' }];
  const result = visibleGraph(pages, links, {
    hierarchy: false,
    hidden: SHOW_ALL,
    hideIsolated: false,
    keep: [],
    databases: { show: true, places: {}, nameOf: names },
    tags: { show: true, choice: {} },
  });
  assert.deepEqual(result.groupRows.map((row) => row.id).sort(), ['db:tasks', 'tag:t']);
  const ids = (center: string, depth: number): string[] => localSubgraph(result.graph, center, depth).nodes.map((node) => node.id).sort();
  assert.deepEqual(ids('p', 1), ['a', 'db:tasks', 'p', 'tag:t'], '남은 항목의 DB·태그 점은 함께, b는 DB를 거쳐 들어오지 않는다');
  assert.deepEqual(ids('db:tasks', 1), ['a', 'b', 'db:tasks', 'tag:t']);
});

test('CSV 연결 목록: DB 점·태그 점에 닿는 선은 넣지 않는다(F-52)', () => {
  const pages = [page('home'), item('a', 'tasks')];
  const graph = withDatabaseNodes(buildGraph(pages, [{ from: 'home', to: 'a' }], { hierarchy: true }), new Map(pages.map((p) => [p.id, p])), {
    nameOf: names,
    places: { tasks: { parentPageId: 'home' } },
    hierarchy: true,
  });
  const csv = linksCsv(graph);
  assert.equal(csv.includes('할 일'), false, csv);
  assert.ok(csv.includes('home,a,가리킴'));
});

test('DB 정보 저장: 처음 보는 DB와 상위 페이지를 모르는 DB만 묻고, 권한이 없으면 빈 값으로 두어 다시 묻지 않는다(NF-20)', async () => {
  const { learnDatabaseNames, UNNAMED_DATABASE } = await import('../src/extension/background/databaseNames.ts');
  const stored = new Map<string, unknown>();
  const storage = {
    get: async (keys: string[]) => Object.fromEntries(keys.flatMap((key) => (stored.has(key) ? [[key, stored.get(key)]] : []))),
    set: async (values: Record<string, unknown>) => void Object.entries(values).forEach(([key, value]) => stored.set(key, value)),
  };
  (globalThis as { chrome?: unknown }).chrome = { storage: { local: storage } };
  const fake = new FakeNotion();
  fake.dataSources.set('tasks', '할 일');
  fake.dataSourceParents.set('tasks', { type: 'page_id', page_id: '11111111-1111-1111-1111-111111111111' });
  fake.dataSources.set('meets', '회의(새 이름)');
  stored.set('databaseNames', { meets: '회의' });
  const pages = [item('a', 'tasks'), item('b', 'meets'), item('c', 'locked')];
  await learnDatabaseNames(fake.request, pages);
  assert.deepEqual(stored.get('databaseNames'), { meets: '회의(새 이름)', tasks: '할 일', locked: UNNAMED_DATABASE }, '이미 아는 DB가 앞(색 순서 유지)');
  assert.deepEqual(stored.get('databaseParents'), {
    tasks: { parentPageId: '11111111-1111-1111-1111-111111111111', url: 'https://app.notion.com/p/tasks' },
    meets: { url: 'https://app.notion.com/p/meets' },
    locked: {},
  });
  assert.equal(fake.calls.length, 3, '이름만 알던 DB도 한 번 다시 묻는다');
  await learnDatabaseNames(fake.request, pages);
  assert.equal(fake.calls.length, 3, '다 알면 다시 묻지 않는다');
  delete (globalThis as { chrome?: unknown }).chrome;
});

test('DB 정보 저장: 이름을 모르는 DB를 상위 페이지만 모르는 DB보다 먼저 묻는다(한 번에 20개, NF-20)', async () => {
  const { learnDatabaseNames } = await import('../src/extension/background/databaseNames.ts');
  const stored = new Map<string, unknown>();
  (globalThis as { chrome?: unknown }).chrome = {
    storage: {
      local: {
        get: async (keys: string[]) => Object.fromEntries(keys.flatMap((key) => (stored.has(key) ? [[key, stored.get(key)]] : []))),
        set: async (values: Record<string, unknown>) => void Object.entries(values).forEach(([key, value]) => stored.set(key, value)),
      },
    },
  };
  const fake = new FakeNotion();
  const old = Array.from({ length: 25 }, (_, index) => `old${index}`);
  for (const id of [...old, 'fresh']) fake.dataSources.set(id, id);
  stored.set('databaseNames', Object.fromEntries(old.map((id) => [id, id])));
  await learnDatabaseNames(fake.request, [...old.map((id) => item(`p-${id}`, id)), item('p-fresh', 'fresh')]);
  assert.equal(fake.calls[0], 'GET /v1/data_sources/fresh', '새 DB가 먼저');
  assert.equal(fake.calls.length, 20);
  delete (globalThis as { chrome?: unknown }).chrome;
});
