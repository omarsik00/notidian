import { searchTitles } from './searchTitles.ts';

/** ⌘K 명령 창(F-62)의 명령. 실행은 화면 쪽(commands.ts)이 붙인다 */
export interface PaletteCommand {
  id: string;
  label: string;
  /** 목록에서 묶어 보여 줄 이름(필터·레이어·보기 등) */
  group: string;
  /** 이름에는 없지만 찾을 때 걸릴 말(예: 내보내기) */
  keywords?: string;
}

export type PaletteEntry<P, C> = { kind: 'page'; page: P } | { kind: 'command'; command: C };

const normalize = (text: string): string => text.normalize('NFC').toLowerCase();

/**
 * 명령 찾기: 검색어를 빈칸으로 나눈 낱말이 모두 이름이나 찾을 말에 들어 있는 명령.
 * 이름이 검색어로 시작하는 명령을 먼저, 나머지는 원래 순서. 빈 검색어면 모든 명령
 */
export function matchCommands<C extends PaletteCommand>(commands: readonly C[], query: string, limit = Infinity): C[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return commands.slice(0, limit);
  const whole = normalize(query.trim());
  const starts: C[] = [];
  const rest: C[] = [];
  for (const command of commands) {
    const label = normalize(command.label);
    const haystack = `${label} ${normalize(command.keywords ?? '')}`;
    if (!words.every((word) => haystack.includes(word))) continue;
    (label.startsWith(whole) ? starts : rest).push(command);
  }
  return [...starts, ...rest].slice(0, limit);
}

/** 명령 창에 보일 항목: 검색어가 없으면 명령만, 있으면 제목이 맞는 페이지 먼저 그다음 명령 */
export function paletteEntries<P extends { title: string }, C extends PaletteCommand>(
  pages: readonly P[],
  commands: readonly C[],
  query: string,
  { pageLimit = 6, commandLimit = 8 }: { pageLimit?: number; commandLimit?: number } = {},
): PaletteEntry<P, C>[] {
  if (query.trim() === '') return matchCommands(commands, '').map((command) => ({ kind: 'command', command }));
  return [
    ...(pageLimit > 0 ? searchTitles(pages, query, pageLimit) : []).map((page): PaletteEntry<P, C> => ({ kind: 'page', page })),
    ...matchCommands(commands, query, commandLimit).map((command): PaletteEntry<P, C> => ({ kind: 'command', command })),
  ];
}
