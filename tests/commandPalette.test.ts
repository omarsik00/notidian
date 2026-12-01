import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCommands, paletteEntries } from '../src/graph/commandPalette.ts';

const commands = [
  { id: 'hierarchy', label: '하위 페이지 선 끄기', group: '레이어' },
  { id: 'export-png', label: '그래프 그림(PNG) 저장', group: '그 밖', keywords: '내보내기 이미지' },
  { id: 'view-list', label: '목록 보기', group: '보기' },
  { id: 'filters', label: '필터 모두 끄기', group: '필터' },
];

test('명령 찾기: 빈 검색어는 모든 명령을 순서대로', () => {
  assert.deepEqual(matchCommands(commands, '  ').map((c) => c.id), ['hierarchy', 'export-png', 'view-list', 'filters']);
});

test('명령 찾기: 낱말마다 이름이나 찾을 말에 들어 있어야 하고, 이름이 그 말로 시작하면 먼저', () => {
  assert.deepEqual(matchCommands(commands, '끄기').map((c) => c.id), ['hierarchy', 'filters']);
  assert.deepEqual(matchCommands(commands, '필터 끄').map((c) => c.id), ['filters']);
  assert.deepEqual(matchCommands(commands, '내보내기').map((c) => c.id), ['export-png']);
  assert.deepEqual(matchCommands(commands, '목록').map((c) => c.id), ['view-list']);
  assert.deepEqual(matchCommands(commands, 'png').map((c) => c.id), ['export-png']);
  assert.deepEqual(matchCommands(commands, '없는 말'), []);
});

test('명령 찾기: 개수 제한', () => {
  assert.equal(matchCommands(commands, '', 2).length, 2);
});

test('명령 창 항목: 검색어가 없으면 명령만, 있으면 페이지 먼저 그다음 명령', () => {
  const pages = [
    { id: 'p1', title: '목록 정리 메모' },
    { id: 'p2', title: '로드맵' },
  ];
  assert.deepEqual(
    paletteEntries(pages, commands, '').map((entry) => entry.kind),
    ['command', 'command', 'command', 'command'],
  );
  const found = paletteEntries(pages, commands, '목록');
  assert.deepEqual(
    found.map((entry) => (entry.kind === 'page' ? `page:${entry.page.id}` : `command:${entry.command.id}`)),
    ['page:p1', 'command:view-list'],
  );
  assert.equal(paletteEntries(pages, commands, '로드', { pageLimit: 0 }).length, 0);
});
