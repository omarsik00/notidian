// 설정 화면·그래프 화면 기본 동작 점검(P0~P2-2에서 화면으로 확인한 것들)
import { NO_HSCROLL, PANEL, q, SEED_SAMPLE } from './fixtures.ts';
import { expect, sleep, waitFor } from './harness.ts';
import type { Browser, Check, Page } from './harness.ts';

const STEPS = q(`[...$('steps').children].map((li) => li.dataset.state).join(',')`);
const panelIs = (text: string | null): string => `${PANEL} === ${JSON.stringify(text)}`;
const panelStarts = (title: string): string => `String(${PANEL}).startsWith(${JSON.stringify(`${title} /`)})`;

/** 제목 검색에 입력하고 Enter로 첫 후보를 고른다. */
export async function pick(page: Page, text: string): Promise<void> {
  await page.run(`(() => { const s = document.getElementById('search'); s.value = ''; s.focus(); })()`);
  await page.type(text);
  await waitFor(page, `document.getElementById('search').getAttribute('aria-expanded') === 'true'`);
  await page.press('Enter');
}

export async function openGraph(browser: Browser, mode = 'full'): Promise<Page> {
  const page = await browser.open(browser.ext(`graph.html?mode=${mode}`));
  if (!(await waitFor(page, `!!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`))) throw new Error('그래프가 그려지지 않았어요');
  return page;
}

/** 첫 실행 준비 단계를 보고, 가짜 색인을 넣는다(이후 점검의 공통 데이터). */
export async function optionsAndSeed(browser: Browser, check: Check): Promise<void> {
  const page = await browser.open(browser.ext('options.html'));
  if (!(await waitFor(page, `document.getElementById('steps')?.children.length > 0`))) throw new Error('설정 화면이 뜨지 않았어요');
  // 점검 중에는 실제 Notion에 닿지 않아야 한다(가짜 토큰이 서비스 워커에서 나가도 주소를 찾지 못한다)
  const reached = await page.run(`fetch('https://api.notion.com/v1/users/me').then(() => 'reached', (error) => 'blocked: ' + error.message)`);
  check('안전: 점검 중 api.notion.com에 닿지 않음', String(reached).startsWith('blocked'), reached);
  await expect(check, page, '설정: 토큰 없으면 1단계가 지금 할 차례', `${STEPS} === 'active,todo,todo'`, STEPS);
  await expect(check, page, '설정: 토큰 없으면 시작 버튼 꺼짐', `document.getElementById('index-start').disabled`);
  await expect(check, page, '설정: 데이터·개인정보 안내가 있음', `document.getElementById('privacy-title')?.textContent === '데이터와 개인정보'`);
  await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await expect(check, page, '설정: 360px 가로 넘침 없음', NO_HSCROLL);
  await page.shot('options-360');
  await page.run(`document.getElementById('privacy-title').scrollIntoView()`);
  await page.shot('options-privacy-360');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.shot('options-first');
  // 저장된 페이지가 없는 첫 실행에도 그래프 화면이 빈 안내를 보여 준다
  const empty = await browser.open(browser.ext('graph.html?mode=full'));
  await expect(check, empty, '그래프: 처음(데이터 없음)에는 빈 안내와 설정 열기', `!document.getElementById('empty').hidden && !document.getElementById('empty-settings').hidden`);
  // 예시로 둘러보기(P2-7): 빈 화면의 버튼은 이 탭을 바꾸지 않고 예시 전용 탭을 연다(내 지도 탭이 예시로 남지 않게)
  await empty.run(`document.getElementById('empty-demo').click()`);
  await expect(check, empty, '예시: 버튼을 눌러도 이 탭은 그대로, 예시 탭을 따로 엶', `!location.search.includes('demo') && chrome.storage.session.get('demoTabId').then((s) => typeof s.demoTabId === 'number')`);
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await expect(check, demo, '예시: 띠가 보이고 그래프가 그려지며 내 지도 상태 줄은 숨김', `!document.getElementById('demo-banner').hidden && document.getElementById('status').hidden && document.getElementById('reindex').hidden && !!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`);
  await demo.run(`document.getElementById('view-list').click()`);
  await expect(check, demo, '예시: 목록에 예시 페이지 23개', `document.getElementById('list-body').rows.length === 23`, `document.getElementById('list-body').rows.length`);
  await demo.run(`document.querySelector('#list-body tr button').click()`);
  await expect(check, demo, '예시: Notion에서 열기는 안내만', `document.getElementById('notice').textContent.includes('예시 페이지라')`, `document.getElementById('notice').textContent`);
  await demo.shot('demo');
  await demo.run(`document.getElementById('demo-exit').click()`);
  await expect(check, demo, '예시: 돌아가면 띠가 사라지고 원래(빈) 화면', `document.getElementById('demo-banner').hidden && !document.getElementById('empty').hidden`);
  demo.close();
  empty.close();
  await page.run(SEED_SAMPLE);
  await expect(check, page, '설정: 토큰·지도 있으면 3단계가 지금 할 차례', `${STEPS} === 'done,done,active'`, STEPS);
  // 구역은 저장값을 읽은 뒤에 생기므로, 주소의 #구역으로 직접 옮겨 가고 목차도 그 구역을 표시한다(F-57)
  const deep = await browser.open(browser.ext('options.html#privacy'));
  await expect(check, deep, '설정: #privacy로 열면 그 구역으로 내려가고 목차가 표시', `scrollY > 0 && document.getElementById('privacy').getBoundingClientRect().top < innerHeight && document.querySelector('.toc a[aria-current]')?.getAttribute('href') === '#privacy'`, `[scrollY, document.querySelector('.toc a[aria-current]')?.getAttribute('href')]`);
  deep.close();
}

async function legendAndZoom(page: Page, check: Check): Promise<void> {
  await page.run(`document.getElementById('legend-db').click()`);
  const hidden = q(`$('legend-db').getAttribute('aria-pressed') + ',' + getComputedStyle($('legend-db').querySelector('.chip-label')).textDecorationLine`);
  await expect(check, page, '범례: DB 항목을 누르면 숨김 표시(줄긋기)', `${hidden} === 'false,line-through'`, hidden);
  await page.run(`document.getElementById('legend-db').click()`);
  for (const id of ['legend-page', 'legend-db', 'legend-unreadable']) await page.run(`document.getElementById('${id}').click()`);
  await expect(check, page, '범례: 모두 숨기면 숨김을 푸는 안내', q(`!$('empty').hidden && $('empty-settings').hidden && $('empty-text').textContent.includes('숨겼어요')`));
  for (const id of ['legend-page', 'legend-db', 'legend-unreadable']) await page.run(`document.getElementById('${id}').click()`);
  const now = async (): Promise<number> => Number(await page.run(`document.querySelector('#graph canvas').getContext('2d').getTransform().a`));
  // 확대·맞춤 움직임이 끝나 배율이 멈춘 뒤의 값(처음 열 때의 전체 맞춤이 끝나기 전에 누르면 덮어써진다)
  const settled = async (): Promise<number> => {
    let previous = Number.NaN;
    for (let i = 0; i < 30; i += 1, await sleep(300)) {
      const current = await now();
      if (current === previous) return current;
      previous = current;
    }
    return previous;
  };
  await settled();
  // 버튼 움직임(0.25초)이 겹치면 한 번만 줄어들어서, 한 번씩 멈출 때까지 기다리며 최소 배율 근처까지 줄인다
  for (let i = 0; i < 12; i += 1) {
    await page.run(`document.getElementById('zoom-out').click()`);
    await settled();
  }
  const s1 = await settled();
  await page.run(`document.getElementById('zoom-out').click()`);
  const s2 = await settled();
  await page.run(`document.getElementById('zoom-in').click()`);
  const s3 = await settled();
  // 최소 배율 근처에서도 축소는 실제로 작아지고(아무 일도 안 하면 실패) 확대는 커져야 한다(반대로 움직이던 버그의 재발 방지)
  check('확대 버튼: 최소 배율 근처에서도 축소는 작게, 확대는 크게', s1 < 0.05 && s2 < s1 && s3 > s2, { s1, s2, s3 });
}

export async function graphBasics(browser: Browser, check: Check): Promise<void> {
  const page = await openGraph(browser);
  await page.shot('graph-light');
  await legendAndZoom(page, check);
  await pick(page, '로드');
  await expect(check, page, '검색→Enter: 선택하고 "Notion에서 열기"로 초점', `document.activeElement.id === 'sel-open'`, `document.activeElement.id`);
  await expect(check, page, '백링크: 받은·보낸 연결 수', panelIs('로드맵 / 받은 연결 2개 / 보낸 연결 3개'), PANEL);
  const lists = q(`[...$('sel-in').children].map((li) => li.textContent).join(',') + ' | ' + [...$('sel-out').children].map((li) => li.textContent).join(',')`);
  await expect(check, page, '백링크: 목록 내용', `${lists} === '온보딩 가이드,채용 계획 | 주간 회고,팀 위키,항목 20'`, lists);
  await page.run(`document.querySelector('#sel-in button').click()`);
  await expect(check, page, '백링크: 받은 연결을 누르면 그 페이지 선택', panelStarts('온보딩 가이드'), PANEL);
  await page.shot('backlinks');
  await listView(page, check);
}

async function listView(page: Page, check: Check): Promise<void> {
  await page.run(`document.getElementById('view-list').click()`);
  await page.run(`(() => { const s = document.getElementById('search'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const first = q(`$('list-body').rows.length + ' | ' + [...$('list-body').rows[0].cells].slice(0, 4).map((c) => c.textContent).join('|')`);
  await expect(check, page, '목록 보기: 40행, 연결 많은 순', `${first} === '40 | 경쟁사 분석|페이지|5|2'`, first);
  await page.run(`document.querySelector('#list-body tr:nth-child(3) button').focus()`);
  const before = await page.run(`document.activeElement.getAttribute('aria-label')`);
  await page.run(`chrome.storage.local.set({ progress: { phase: 'done', read: 40, discovered: 41 } })`);
  await sleep(800);
  check('목록 보기: 색인 갱신으로 다시 그려도 초점 유지', (await page.run(`document.activeElement.getAttribute('aria-label')`)) === before);
  await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await expect(check, page, '목록 보기: 360px 가로 넘침 없음', NO_HSCROLL);
  await page.run(`document.getElementById('view-graph').click()`);
  await expect(check, page, '목록→그래프: 캔버스가 다시 화면 크기', `document.querySelector('#graph canvas').width === 360`, `document.querySelector('#graph canvas').width`);
}

/** 아이콘으로 연 지금 페이지는 한 번만 자동으로 고르고, 사용자가 고른 것은 덮어쓰지 않는다. */
export async function currentPage(browser: Browser, check: Check): Promise<void> {
  const page = await openGraph(browser);
  await page.run(`chrome.storage.session.set({ focusPageId: 'p2' })`);
  await expect(check, page, '지금 페이지: 바로 선택되고 초점은 옮기지 않음', `${panelIs('로드맵 / 받은 연결 2개 / 보낸 연결 3개')} && document.activeElement.tagName === 'BODY'`, PANEL);
  await pick(page, '항목 11');
  await waitFor(page, panelStarts('항목 11'));
  for (let i = 0; i < 2; i += 1) await page.run(`document.getElementById('legend-page').click()`);
  await sleep(500);
  await expect(check, page, '지금 페이지: 필터를 껐다 켜도 사용자 선택 유지', panelStarts('항목 11'), PANEL);
  // 서랍(F-60): 검색으로 골랐으면 초점은 서랍의 "Notion에서 열기"로, 서랍 안 Esc로 닫으면 검색창으로 돌아온다(가운데 창을 닫는 문서 Esc까지 가지 않음)
  await expect(check, page, '서랍: 고르면 초점이 "Notion에서 열기"로', `document.activeElement?.id === 'sel-open'`, `document.activeElement?.id`);
  const ESC = `document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`;
  // 경로 찾기 칸의 목록이 열려 있으면 Esc는 목록만 닫는다
  await page.run(`(() => { const s = document.getElementById('path-search'); s.value = ''; s.focus(); })()`);
  await page.type('로드');
  await waitFor(page, `document.getElementById('path-search').getAttribute('aria-expanded') === 'true'`);
  await page.run(ESC);
  await expect(check, page, '서랍: 경로 찾기 목록이 열려 있으면 Esc는 목록만 닫음', q(`$('path-search').getAttribute('aria-expanded') === 'false' && !$('selection').hidden`));
  await page.run(`document.getElementById('sel-open').focus()`);
  await page.run(`window.__escReached = false; window.__escSpy = (e) => { if (e.key === 'Escape') window.__escReached = true; }; document.addEventListener('keydown', window.__escSpy)`);
  await page.run(ESC);
  await expect(check, page, '서랍: 안에서 Esc를 누르면 닫히고 초점은 검색창으로, 문서까지 가지 않음', q(`$('selection').hidden && document.activeElement === $('search') && window.__escReached === false`), `document.activeElement?.id`);
  await page.run(`document.removeEventListener('keydown', window.__escSpy)`);
  await pick(page, '항목 11');
  await waitFor(page, panelStarts('항목 11'));
  await page.run(`document.getElementById('sel-clear').click()`);
  await expect(check, page, '선택 해제: ✕도 서랍을 닫고 초점을 돌려줌, 목록 비움', q(`$('selection').hidden && $('sel-in').children.length === 0 && document.activeElement === $('search')`));
  // 다른 까닭(점 종류를 숨겨 고른 페이지가 빠짐)으로 서랍이 닫혀도 서랍 안의 초점을 잃지 않는다
  await pick(page, '항목 11');
  await waitFor(page, `document.activeElement?.id === 'sel-open'`);
  await page.run(`document.getElementById('legend-db').click()`);
  await expect(check, page, '서랍: 고른 페이지가 숨겨져 닫혀도 초점이 검색창으로', q(`$('selection').hidden && document.activeElement === $('search')`), `document.activeElement?.id || document.activeElement?.tagName`);
  await page.run(`document.getElementById('legend-db').click()`);
  await page.run(`document.getElementById('view-list').click()`);
  await page.run(`chrome.storage.session.set({ focusPageId: 'p5' })`);
  await expect(check, page, '지금 페이지: 목록 보기에서도 선택', panelStarts('데이터 모델'), PANEL);
}

/** 자동 다시 만들기: 고른 주기로 알람이 걸리고, 끄면 사라지며, 고른 값이 남는다. 상태 줄에 마지막 갱신 시각이 보인다(P2-4). */
export async function autoRefreshSetting(browser: Browser, check: Check): Promise<void> {
  const page = await browser.open(browser.ext('options.html'));
  await waitFor(page, `document.getElementById('auto-refresh') !== null && document.readyState === 'complete'`);
  const choose = (value: string): Promise<unknown> => page.run(`(() => { const s = document.getElementById('auto-refresh'); s.value = '${value}'; s.dispatchEvent(new Event('change')); })()`);
  const period = `chrome.alarms.get('notidian-auto-refresh').then((a) => a?.periodInMinutes ?? 0)`;
  await choose('30');
  await expect(check, page, '자동 갱신: 30분을 고르면 30분 주기 알람', `${period}.then((m) => m === 30)`, period);
  await page.run('window.__beforeReload = true');
  await page.send('Page.reload');
  await waitFor(page, `window.__beforeReload === undefined && document.readyState === 'complete'`);
  await expect(check, page, '자동 갱신: 다시 열어도 고른 값이 남음', `document.getElementById('auto-refresh')?.value === '30'`, `document.getElementById('auto-refresh')?.value`);
  await choose('0');
  await expect(check, page, '자동 갱신: 끄면 알람이 사라짐', `${period}.then((m) => m === 0)`, period);
  await page.run(`chrome.storage.local.set({ progress: { phase: 'done', read: 40, discovered: 40, finishedAt: Date.now() - 5 * 60_000 } })`);
  await expect(check, page, '상태 줄: 마지막 갱신 시각', `document.getElementById('progress').textContent.endsWith('5분 전 갱신')`, `document.getElementById('progress').textContent`);
}

// 그래프 그림 안에서 이 색(±12)인 픽셀 수
const pixelsOf = (hex: string): string => `(() => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt('${hex}'.slice(i, i + 2), 16));
  const c = document.querySelector('#graph canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) <= 12 && Math.abs(d[i + 1] - g) <= 12 && Math.abs(d[i + 2] - b) <= 12) n += 1;
  return n;
})()`;

/** 보기 옵션: 외톨이 숨기기와 DB별 색(P2-3). */
export async function filtersAndGroups(browser: Browser, check: Check): Promise<void> {
  const page = await openGraph(browser);
  // F-59·F-63: 넓은 화면은 필터 패널이 펼쳐진 채 시작하고, 레이어(하위 페이지 선·DB 점·태그 점)는 처음엔 모두 켜짐
  await expect(check, page, '필터 패널: 넓은 화면은 펼쳐진 채 시작, 레이어 스위치가 보이고 처음엔 모두 켜짐', q(`$('filter-toggle').getAttribute('aria-expanded') === 'true' && ['hierarchy', 'db-nodes', 'tag-nodes'].every((id) => $(id).offsetParent !== null && $(id).checked)`));
  // A1: 하위 페이지 선 스위치도 DB 점·태그 점처럼 기억한다(끄면 다시 열어도 꺼짐)
  await page.run(`document.getElementById('hierarchy').click()`);
  await waitFor(page, `chrome.storage.local.get('showHierarchy').then((s) => s.showHierarchy === false)`);
  await page.run(`window.__beforeReload = 1; location.reload()`);
  await waitFor(page, `window.__beforeReload === undefined && !!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`);
  await expect(check, page, '보기 옵션: 하위 페이지 선 스위치를 끄면 다시 열어도 기억', `!document.getElementById('hierarchy').checked`);
  await page.run(`document.getElementById('hierarchy').click()`);
  await expect(check, page, '필터 패널: 외톨이 숨기기·DB별 색이 보이고 색 그룹은 접혀 있음', q(`['isolated', 'db-colors'].every((id) => $(id).offsetParent !== null) && !document.querySelector('details.groups').open`));
  // 필터 패널 접기는 기억한다(F-59)
  await page.run(`document.getElementById('filter-toggle').click()`);
  await expect(check, page, '필터 패널: 접으면 기억', `chrome.storage.local.get('filterPanelOpen').then((s) => s.filterPanelOpen === false && document.getElementById('isolated').offsetParent === null)`);
  await page.run(`document.getElementById('filter-toggle').click()`);
  // 내보내기는 ⚙ 메뉴 안(가끔 쓰는 것)
  await page.run(`document.getElementById('more-button').click()`);
  await expect(check, page, '⚙ 메뉴: 누르면 내보내기 세 버튼과 설정 열기가 보임', q(`['export-png', 'export-pages', 'export-links', 'open-settings'].every((id) => $(id).offsetParent !== null)`));
  await page.shot('more-menu');
  await page.run(`document.getElementById('more-menu').hidePopover()`);
  await page.shot('view-options');
  await page.run(`document.getElementById('db-colors').click()`);
  const legend = `document.getElementById('db-legend').textContent`;
  await expect(check, page, 'DB별 색: 범례에 처음 두 DB 이름과 기타 DB 1개', `!document.getElementById('db-legend').hidden && ${legend} === '할 일회의록 DB기타 DB 1개'`, legend);
  await sleep(800);
  const green = Number(await page.run(pixelsOf('#0e7c56')));
  check('DB별 색: 둘째 DB 항목이 초록으로 그려짐', green > 50, green);
  await page.shot('db-colors');
  await page.run(`document.getElementById('db-colors').click()`);
  await sleep(800);
  const after = Number(await page.run(pixelsOf('#0e7c56')));
  check('DB별 색: 끄면 초록이 사라지고 범례도 숨김', after === 0 && (await page.run(`document.getElementById('db-legend').hidden`)) === true, after);
  await page.run(`document.getElementById('view-list').click()`);
  const zeroRows = q(`[...$('list-body').rows].filter((r) => r.cells[2].textContent === '0' && r.cells[3].textContent === '0').length`);
  const before = Number(await page.run(zeroRows));
  await page.run(`document.getElementById('isolated').click()`);
  await expect(check, page, '외톨이 숨기기: 연결 없는 페이지가 목록에서 사라짐', `${zeroRows} === 0 && document.getElementById('list-body').rows.length === ${40 - before}`, `[${zeroRows}, document.getElementById('list-body').rows.length, ${before}]`);
  check('외톨이 숨기기: 점검 데이터에 외톨이가 있었음(점검이 의미 있는지)', before > 0, before);
}

/** 보기 초기화(F-59): 보기 옵션만 처음 상태로 돌리고, 사용자가 만든 색 그룹은 그대로 둔다. */
export async function viewReset(browser: Browser, check: Check): Promise<void> {
  const page = await openGraph(browser);
  await page.run(`document.getElementById('group-add').click()`);
  await waitFor(page, `chrome.storage.local.get('colorGroups').then((s) => s.colorGroups?.length === 1)`);
  await page.run(
    q(`(() => {
      for (const id of ['legend-db', 'link-mention', 'link-synced', 'hierarchy', 'db-nodes', 'tag-nodes', 'db-colors', 'tag-colors', 'isolated', 'recent', 'local']) $(id).click();
      $('local-depth').value = '3'; $('local-depth').dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('#edited-days [data-value="7"]').click();
    })()`),
  );
  await expect(check, page, '보기 초기화: 바꾸기 전 필터가 켜져 있음', `!document.getElementById('filters-clear').hidden`);
  await page.run(`document.getElementById('view-reset').click()`);
  const state = q(`JSON.stringify({
    pressed: [...document.querySelectorAll('#legend-page, #legend-db, #legend-unreadable, .link-kinds .kind')].every((b) => b.getAttribute('aria-pressed') !== 'false'),
    on: ['hierarchy', 'db-nodes', 'tag-nodes', 'recent'].filter((id) => $(id).checked).length,
    off: ['isolated', 'db-colors', 'tag-colors', 'local'].filter((id) => !$(id).checked).length,
    depth: $('local-depth').value,
    period: document.querySelector('#edited-days [aria-checked="true"]')?.dataset.value,
    chip: $('filters-clear').hidden,
  })`);
  await expect(check, page, '보기 초기화: 점·선 종류, 레이어, 색, 표시, 주변 단계, 기간이 처음 상태', `${state} === '{"pressed":true,"on":4,"off":4,"depth":"2","period":"","chip":true}'`, state);
  await expect(
    check,
    page,
    '보기 초기화: 기억하는 레이어 스위치 셋도 켜짐으로 저장, 색 그룹은 그대로, 알림',
    `chrome.storage.local.get(['showHierarchy', 'showDbNodes', 'showTagNodes', 'colorGroups']).then((s) => s.showHierarchy === true && s.showDbNodes === true && s.showTagNodes === true && s.colorGroups.length === 1 && document.getElementById('live').textContent.startsWith('보기를 처음 상태로'))`,
  );
  await page.run(`chrome.storage.local.remove('colorGroups')`);
}

/** 토큰 보안: 메모리에만 두기(켜고 끄면 옮겨짐)와 토큰만 지우기(연결 지도는 남음)(P2-6). 점검용 가짜 토큰만 쓴다. */
export async function tokenSecurity(browser: Browser, check: Check): Promise<void> {
  const page = await browser.open(browser.ext('options.html'));
  await waitFor(page, `document.getElementById('steps')?.children.length > 0`);
  const where = `Promise.all([chrome.storage.session.get('token'), chrome.storage.local.get('token')]).then(([s, l]) => (s.token ? 'session' : '') + (l.token ? 'local' : '') || 'none')`;
  await expect(check, page, '토큰: 처음엔 디스크(local)에만', `${where}.then((w) => w === 'local')`, where);
  await page.run(`document.getElementById('token-session').click()`);
  await expect(check, page, '토큰: "브라우저를 닫으면 지우기"를 켜면 메모리(session)로 옮겨지고 디스크에는 없음', `${where}.then((w) => w === 'session')`, where);
  await expect(check, page, '토큰: 메모리에 있어도 토큰이 있는 것으로 봄(시작 버튼 켜짐)', `!document.getElementById('index-start').disabled`);
  await page.run(`document.getElementById('token-session').click()`);
  await expect(check, page, '토큰: 끄면 다시 디스크로', `${where}.then((w) => w === 'local')`, where);
  const graph = await openGraph(browser);
  await page.run(`window.confirm = () => true; document.getElementById('token-clear').click()`);
  await expect(check, page, '토큰 지우기: 두 저장소에서 모두 사라짐', `${where}.then((w) => w === 'none')`, where);
  await expect(check, page, '토큰 지우기: 연결 지도는 남고 시작 버튼은 꺼지며 1단계로', `${STEPS} === 'active,todo,todo' && document.getElementById('index-start').disabled && chrome.storage.local.get('progress').then((p) => p.progress.phase === 'done')`, STEPS);
  await expect(check, graph, '토큰 지우기: 열려 있던 그래프 화면도 다시 만들기 버튼을 끔', `document.getElementById('reindex').disabled && !document.getElementById('reindex-hint').hidden`);
}

/** 내보내기(P2-8): 내려받기 링크 누르기를 가로채 만들어진 파일 내용을 확인한다(실제 파일은 만들지 않는다). */
export async function exportFiles(browser: Browser, check: Check): Promise<void> {
  const page = await openGraph(browser);
  await page.run(`window.__downloads = []; HTMLAnchorElement.prototype.click = function () { window.__downloads.push({ name: this.download, href: this.href }); }`);
  const last = `window.__downloads[window.__downloads.length - 1]`;
  await page.run(`document.getElementById('export-pages').click()`);
  // text()는 맨 앞 BOM을 떼어 내므로 바이트로 읽어 BOM(EF BB BF)을 직접 본다
  const pages = (await page.run(`fetch(${last}.href).then((r) => r.arrayBuffer()).then((buffer) => { const bytes = new Uint8Array(buffer); const t = new TextDecoder().decode(bytes); return { name: ${last}.name, bom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, head: t.split(String.fromCharCode(13, 10))[0], lines: t.trim().split(String.fromCharCode(13, 10)).length }; })`)) as { name: string; bom: boolean; head: string; lines: number };
  check('내보내기: 페이지 목록 CSV(BOM·머리글·40행)', pages.bom && pages.head === '이름,종류,받은 연결,보낸 연결,소속 DB,주소,ID' && pages.lines === 41 && pages.name.startsWith('notidian-페이지-'), pages);
  await page.run(`document.getElementById('export-links').click()`);
  const links = (await page.run(`fetch(${last}.href).then((r) => r.text()).then((t) => t.split(String.fromCharCode(13, 10))[0])`)) as string;
  check('내보내기: 연결 목록 CSV 머리글', links === '출발 페이지,도착 페이지,관계,출발 ID,도착 ID', links);
  await page.run(`document.getElementById('export-png').click()`);
  await waitFor(page, `window.__downloads.length === 3`);
  const png = (await page.run(`fetch(${last}.href).then((r) => r.blob()).then((b) => ({ type: b.type, size: b.size, name: ${last}.name }))`)) as { type: string; size: number; name: string };
  check('내보내기: 그래프 그림 PNG', png.type === 'image/png' && png.size > 5000 && png.name.endsWith('.png'), png);
  await page.run(`document.getElementById('view-list').click()`);
  await page.run(`document.getElementById('export-png').click()`);
  await expect(check, page, '내보내기: 목록 보기에서 그림 저장은 안내만', `document.getElementById('notice').textContent.includes('"그래프" 보기')`, `document.getElementById('notice').textContent`);
}
