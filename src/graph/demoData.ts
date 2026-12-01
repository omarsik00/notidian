import type { DatabasePlace } from './databases.ts';
import type { LinkEvidence, PageRecord, PageTag, RawLink, StoredText } from './types.ts';

/**
 * 토큰 없이 둘러보는 예시 워크스페이스(P2-7). 실제 노션과 상관없는 가짜 데이터이고 저장하지 않는다.
 * 그래프의 기능이 다 드러나게 짰다: 허브(팀 위키), DB 세 개(할 일·회의·자료), 읽을 수 없는 페이지, 연결 없는 페이지, 하위 페이지.
 */
export interface DemoData {
  pages: PageRecord[];
  links: RawLink[];
  databaseNames: Record<string, string>;
  /** DB 점의 상위 페이지(F-53). 자료 DB는 워크스페이스 맨 위라 상위가 없다 */
  databaseParents: Record<string, DatabasePlace>;
  /** 연결 안 된 언급을 보여 주려는 가짜 본문 */
  texts: StoredText[];
}

const PAGES: [id: string, title: string, database?: string, parent?: string][] = [
  ['wiki', '팀 위키'],
  ['onboarding', '온보딩 가이드', undefined, 'wiki'],
  ['plan', '프로젝트 A 기획', undefined, 'wiki'],
  ['design', '디자인 시스템', undefined, 'wiki'],
  ['api', 'API 명세', undefined, 'plan'],
  ['release', '릴리스 노트', undefined, 'plan'],
  ['roadmap', '로드맵 2027'],
  ['retro', '주간 회고'],
  ['interview', '고객 인터뷰 정리'],
  ['market', '경쟁사 분석'],
  ['hiring', '채용 계획'],
  ['metrics', '지표 대시보드'],
  ['memo', '메모'],
  ['task-login', '로그인 화면 만들기', 'db-tasks'],
  ['task-search', '검색 개선', 'db-tasks'],
  ['task-bug', '버그: 그래프 깜빡임', 'db-tasks'],
  ['task-docs', '문서 정리', 'db-tasks'],
  ['meet-1', '11월 1주 회의', 'db-meetings'],
  ['meet-2', '11월 2주 회의', 'db-meetings'],
  ['meet-design', '디자인 리뷰', 'db-meetings'],
  ['ref-links', '참고 링크 모음', 'db-refs'],
  ['ref-papers', '읽을거리', 'db-refs'],
];

const LINKS: [from: string, to: string][] = [
  ['wiki', 'onboarding'], ['wiki', 'plan'], ['wiki', 'design'], ['wiki', 'roadmap'], ['wiki', 'hiring'],
  ['onboarding', 'design'], ['onboarding', 'api'], ['onboarding', 'wiki'],
  ['plan', 'api'], ['plan', 'roadmap'], ['plan', 'interview'], ['plan', 'market'], ['plan', 'task-login'], ['plan', 'task-search'],
  ['roadmap', 'metrics'], ['roadmap', 'release'], ['release', 'task-bug'], ['release', 'api'],
  ['retro', 'meet-1'], ['retro', 'meet-2'], ['retro', 'task-bug'], ['retro', 'metrics'],
  ['meet-1', 'plan'], ['meet-1', 'task-login'], ['meet-2', 'task-search'], ['meet-2', 'roadmap'],
  ['meet-design', 'design'], ['meet-design', 'task-login'], ['design', 'ref-links'],
  ['interview', 'market'], ['interview', 'ref-papers'], ['market', 'ref-links'], ['market', 'locked'],
  ['task-docs', 'onboarding'], ['task-docs', 'api'], ['metrics', 'hiring'], ['hiring', 'locked'],
  // DB 하위 항목·종속성(F-55): 같은 DB 안 relation 속성 두 개가 서로를 가리킨다
  ['task-login', 'task-bug'], ['task-bug', 'task-login'], ['task-search', 'task-docs'], ['task-docs', 'task-search'],
];

// "디자인 시스템"은 회고·회의에 글자로만 나오고(연결 안 된 언급), 디자인 리뷰는 이미 연결이 있어 빠진다. "메모"는 제목이 짧아 찾지 않는다
const TEXTS: [id: string, text: string][] = [
  ['retro', '이번 주에는 디자인 시스템의 버튼 색을 정리했다\n다음 주에도 디자인 시스템 문서를 이어서 본다'],
  ['meet-2', '참석: 기획·개발\n로그인 화면은 디자인 시스템 규칙을 따른다'],
  ['meet-design', '디자인 시스템 v2 검토'],
  ['hiring', '면접 과제는 API 명세를 읽고 질문을 만드는 것'],
  ['memo', '로드맵 2027을 다시 읽어 보기'],
];

// 연결 근거(F-28·F-29) 예시: 종류별로 하나씩 드러나게 한다. 없는 연결은 근거를 모으기 전 지도처럼 보인다
const EVIDENCE: Record<string, LinkEvidence> = {
  'plan>api': { kinds: ['mention'], before: '자세한 요청·응답은 ', match: 'API 명세', after: '를 따른다' },
  'meet-1>plan': { kinds: ['relation'], property: '관련 문서' },
  'wiki>onboarding': { kinds: ['linkToPage'] },
  'retro>meet-1': { kinds: ['mention', 'relation'], property: '회의', before: '이번 회고는 ', match: '11월 1주 회의', after: ' 결정을 돌아본다' },
  'roadmap>metrics': { kinds: ['link'], before: '성과는 ', match: '지표 대시보드', after: '에서 본다' },
  // 강조한 선의 모양(F-41)이 허브(팀 위키·기획)에서 고루 보이게 종류를 섞는다
  'wiki>plan': { kinds: ['mention'], before: '이번 분기 핵심은 ', match: '프로젝트 A 기획', after: '이다' },
  'wiki>hiring': { kinds: ['mention'], before: '', match: '채용 계획', after: '은 매달 갱신' },
  'wiki>design': { kinds: ['link'], before: '화면 규칙은 ', match: '디자인 시스템', after: ' 참고' },
  'plan>task-login': { kinds: ['relation'], property: '할 일' },
  'plan>task-search': { kinds: ['relation'], property: '할 일' },
  'meet-2>task-search': { kinds: ['relation'], property: '안건' },
  // 하위 항목(한국어 이름)·종속성(영어 이름): 이름으로 역할을 짐작해 하위 항목 선·종속성 선이 된다(F-55)
  'task-login>task-bug': { kinds: ['relation'], property: '하위 항목' },
  'task-bug>task-login': { kinds: ['relation'], property: '상위 항목' },
  'task-search>task-docs': { kinds: ['relation'], property: 'Blocking' },
  'task-docs>task-search': { kinds: ['relation'], property: 'Blocked by' },
};

// 이모지 아이콘(F-45) 예시: 아이콘이 없는 페이지도 섞는다
const ICONS: Record<string, string> = { wiki: '📚', onboarding: '👋', plan: '🗺️', design: '🎨', api: '🔌', roadmap: '🛣️', retro: '🔁', hiring: '🧑‍💼', 'task-bug': '🐛' };
// 최근 7일 수정 표시(F-46) 예시: 열 때마다 이틀 전에 고친 것으로 둔다
const RECENT = new Set(['plan', 'retro', 'task-bug', 'meet-2']);
const OLD_EDIT = '2026-11-13T00:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;

// 동기화 블록(F-43) 예시: 온보딩 가이드의 "팀 규칙" 블록을 채용 계획이 사본으로 쓴다
const SYNCED: Record<string, PageRecord['synced']> = {
  onboarding: { originals: ['demo-block-rules'], refs: [] },
  hiring: { originals: [], refs: ['demo-block-rules'] },
};

// 태그별 색 예시: Notion 선택지 색(문서는 기본색이라 칠하지 않는다)
const TAG_COLORS: Record<string, PageTag['color']> = { 디자인: 'purple', 프론트: 'blue', 백엔드: 'orange', 기획: 'pink', 문서: 'default' };

// 태그(F-47~F-51) 예시: 다중 선택 "태그"는 DB를 넘어 같은 값이 묶이고(디자인), 선택 "상태"는 기본으로 꺼져 있다
const TAGS: Record<string, PageTag[]> = Object.fromEntries(
  (
    [
      ['task-login', ['디자인', '프론트'], '진행 중'],
      ['task-search', ['백엔드'], '진행 중'],
      ['task-bug', ['프론트'], '완료'],
      ['task-docs', ['문서'], '완료'],
      ['meet-design', ['디자인'], undefined],
      ['meet-1', ['기획'], undefined],
      ['meet-2', ['기획', '백엔드'], undefined],
      ['ref-links', ['디자인', '문서'], undefined],
      ['ref-papers', ['문서'], undefined],
    ] as [string, string[], string | undefined][]
  ).map(([id, tags, state]) => [
    id,
    [
      ...tags.map((value): PageTag => ({ property: '태그', type: 'multi_select', value, color: TAG_COLORS[value] ?? 'default' })),
      ...(state ? [{ property: '상태', type: 'select', value: state, color: state === '완료' ? 'green' : 'yellow' } satisfies PageTag] : []),
    ],
  ]),
);

export function demoData(): DemoData {
  const page = ([id, title, database, parent]: (typeof PAGES)[number]): PageRecord => ({
    id: `demo-${id}`,
    title,
    ...(ICONS[id] ? { icon: ICONS[id] } : {}),
    kind: database ? 'dbItem' : 'page',
    url: '',
    lastEdited: RECENT.has(id) ? new Date(Date.now() - 2 * DAY_MS).toISOString() : OLD_EDIT,
    status: 'ok',
    failCount: 0,
    ...(database ? { databaseId: database } : {}),
    ...(parent ? { parentPageId: `demo-${parent}` } : {}),
    ...(SYNCED[id] ? { synced: SYNCED[id] } : {}),
    ...(TAGS[id] ? { tags: TAGS[id] } : {}),
  });
  const locked: PageRecord = { id: 'demo-locked', title: '', kind: 'page', url: '', lastEdited: '', status: 'unreadable', unreadableReason: 'forbidden', failCount: 0 };
  return {
    pages: [...PAGES.map(page), locked],
    links: LINKS.map(([from, to]) => {
      const evidence = EVIDENCE[`${from}>${to}`];
      return { from: `demo-${from}`, to: `demo-${to}`, ...(evidence ? { evidence } : {}) };
    }),
    databaseNames: { 'db-tasks': '할 일', 'db-meetings': '회의', 'db-refs': '자료' },
    databaseParents: { 'db-tasks': { parentPageId: 'demo-plan' }, 'db-meetings': { parentPageId: 'demo-wiki' }, 'db-refs': {} },
    texts: TEXTS.map(([id, text]) => ({ id: `demo-${id}`, text })),
  };
}
