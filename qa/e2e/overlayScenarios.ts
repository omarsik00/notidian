// ⌘K 명령 창(F-62)과 점 옆 도구줄(F-61) 점검. 예시 데이터를 쓴다
import { NO_HSCROLL, q } from './fixtures.ts';
import { expect, sleep, waitFor } from './harness.ts';
import type { Browser, Check, Page } from './harness.ts';
import { pick } from './graphScenarios.ts';

const OPEN = `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true }))`;
const IS_OPEN = `document.getElementById('palette').open`;
const FIRST = `(document.querySelector('#palette-list li[aria-selected="true"] .palette-label')?.textContent ?? '')`;
const BAR = `document.getElementById('node-toolbar')`;
const BAR_BUTTONS = `[...${BAR}.querySelectorAll('button')].map((b) => b.textContent).join(',')`;
const barButton = (label: string): string => `[...${BAR}.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(label)})`;

// 명령 창을 열고 찾을 말을 쳐서 맨 위 항목이 그 이름이 될 때까지 기다린 뒤 Enter
async function run(page: Page, query: string, first: string): Promise<[boolean, unknown]> {
  await page.run(OPEN);
  await waitFor(page, `${IS_OPEN} && document.activeElement?.id === 'palette-input'`);
  await page.type(query);
  const ready = await waitFor(page, `${FIRST} === ${JSON.stringify(first)}`);
  // 실패하면 그때 화면(열림·초점·입력값·맨 위 항목)을 남긴다
  const seen = ready || (await page.run(`JSON.stringify([${IS_OPEN}, document.activeElement?.id, document.getElementById('palette-input')?.value, ${FIRST}])`));
  await page.press('Enter');
  await waitFor(page, `!${IS_OPEN}`);
  return [ready, seen];
}

export async function paletteAndToolbar(browser: Browser, check: Check): Promise<void> {
  const page = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(page, `!!document.querySelector('#graph canvas')`);

  await page.run(OPEN);
  await expect(check, page, '명령 창: Ctrl+K로 열리고 찾는 칸에 초점, 처음엔 명령 목록', `${IS_OPEN} && document.activeElement?.id === 'palette-input' && document.querySelectorAll('#palette-list li').length > 10`);
  const LABELS = `[...document.querySelectorAll('#palette-list .palette-label')].map((l) => l.textContent)`;
  await expect(check, page, '명령 창: 선 종류 명령 이름은 보이는 글자만(견본 그림 글자 없음)', `${LABELS}.includes('선: @언급 숨기기') && ${LABELS}.includes('목록 보기')`, `${LABELS}.join('|')`);
  await sleep(300);
  await page.shot('palette');
  await page.run(`window.__escReached = false; window.__escSpy = (e) => { if (e.key === 'Escape') window.__escReached = true; }; document.addEventListener('keydown', window.__escSpy)`);
  await page.run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await expect(check, page, '명령 창: Esc로 닫히고 문서(가운데 창 닫기)까지 가지 않음', `!${IS_OPEN} && window.__escReached === false`);
  await page.run(`document.removeEventListener('keydown', window.__escSpy)`);

  check('명령 창: "하위 페이지 선 끄기"를 찾아 실행', ...(await run(page, '하위 페이지', '하위 페이지 선 끄기')));
  await expect(check, page, '명령 창: 실행하면 스위치가 꺼짐(누른 것과 같음)', `!document.getElementById('hierarchy').checked`);
  check('명령 창: 다시 열면 "켜기"로 바뀐 이름', ...(await run(page, '하위 페이지', '하위 페이지 선 켜기')));
  check('명령 창: 보기 바꾸기', ...(await run(page, '목록 보기', '목록 보기')));
  await expect(check, page, '명령 창: 목록 보기로 바뀜', `document.getElementById('view-list').getAttribute('aria-checked') === 'true'`);
  check('명령 창: 그래프 보기로 돌아가기', ...(await run(page, '그래프 보기', '그래프 보기')));

  await page.run(OPEN);
  await waitFor(page, `${IS_OPEN} && document.activeElement?.id === 'palette-input'`);
  await page.type('#디자인');
  const KIND = `(document.querySelector('#palette-list li[aria-selected="true"] .palette-kind')?.textContent ?? '')`;
  await expect(check, page, '명령 창: 태그 점은 "태그"로 적음(페이지와 구분)', `${FIRST} === '#디자인' && ${KIND} === '태그'`, `${FIRST} + '/' + ${KIND}`);
  await page.run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  check('명령 창: 페이지 제목이 먼저 나옴', ...(await run(page, '로드맵', '로드맵 2027')));
  await expect(check, page, '명령 창: 페이지를 고르면 서랍이 열리고 초점이 "Notion에서 열기"로', q(`!$('selection').hidden && $('sel-title').textContent === '로드맵 2027' && document.activeElement === $('sel-open')`), `document.getElementById('sel-title').textContent`);

  // 점 옆 도구줄: 고른 점 아래에 뜨고, 위 칩 줄과 겹치지 않는다
  await expect(
    check,
    page,
    '도구줄: 고른 페이지 점 아래에 열기·주변만·경로',
    `!${BAR}.hidden && ${BAR}.style.visibility !== 'hidden' && ${BAR_BUTTONS} === '열기,주변만,경로' && ${BAR}.getBoundingClientRect().top > document.querySelector('.hud').getBoundingClientRect().bottom`,
    `JSON.stringify([${BAR}.hidden, ${BAR}.style.cssText, ${BAR_BUTTONS}, ${BAR}.getBoundingClientRect().top, document.querySelector('.hud').getBoundingClientRect().bottom])`,
  );
  await sleep(800);
  await page.shot('node-toolbar');
  await page.run(`${barButton('주변만')}.click()`);
  await expect(check, page, '도구줄: 주변만을 누르면 켜지고 눌린 모양', `document.getElementById('local').checked && ${barButton('주변만')}?.getAttribute('aria-pressed') === 'true'`);
  await page.run(`${barButton('주변만')}.click()`);
  await page.run(`${barButton('경로')}.click()`);
  await expect(check, page, '도구줄: 경로를 누르면 서랍의 경로 찾기 칸으로', `!document.getElementById('local').checked && document.activeElement?.id === 'path-search'`);

  await pick(page, '#디자인');
  await expect(check, page, '도구줄: 태그 점은 목록·주변만(열기·경로 없음)', `${BAR_BUTTONS} === '목록,주변만'`, BAR_BUTTONS);
  await page.run(`document.getElementById('sel-clear').click()`);
  await expect(check, page, '도구줄: 선택을 풀면 사라짐', `${BAR}.hidden`);
  page.close();

  const narrow = await browser.open(browser.ext('graph.html?mode=side&demo=1'), { width: 360, height: 800 });
  await waitFor(narrow, `!!document.querySelector('#graph canvas')`);
  await narrow.run(OPEN);
  await expect(check, narrow, '명령 창: 360px에서 화면 안, 가로 넘침 없음', `${IS_OPEN} && ${NO_HSCROLL} && document.getElementById('palette').getBoundingClientRect().right <= 360`);
  await narrow.shot('palette-360');
  await narrow.run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  // 필터 단추(좁으면 위 둘째 줄)가 언급 정리의 첫 줄(제목)을 가리지 않는다
  await narrow.run(`document.getElementById('view-cleanup').click()`);
  const HEAD = `[document.querySelector('#cleanup-view h2')?.getBoundingClientRect().top, document.getElementById('filter-toggle').getBoundingClientRect().bottom]`;
  await expect(check, narrow, '좁은 폭: 언급 정리 제목이 필터 단추 아래에서 시작', `(([head, panel]) => head >= panel)(${HEAD})`, `JSON.stringify(${HEAD})`);
  narrow.close();
}

// 새 탭으로 열고, 여는 쪽 창을 건드리지 못하게(noopener) 하는지
const SAFE_LINK = (id: string): string => `(() => { const a = document.getElementById('${id}'); return !!a && a.target === '_blank' && a.rel.includes('noopener'); })()`;

/** 도움·의견 링크(F-64): 바깥 사이트가 열리므로 누르지 않고 주소·열기 방식만 본다 */
export async function helpLinks(browser: Browser, check: Check): Promise<void> {
  const options = await browser.open(browser.ext('options.html'));
  await waitFor(options, `!!document.getElementById('help-bug')`);
  const bug = `new URL(document.getElementById('help-bug').href)`;
  await expect(check, options, '설정 맨 아래: 버그 신고 양식에 확장 버전만 붙음', `${bug}.searchParams.get('template') === 'bug_report.yml' && ${bug}.searchParams.get('version') === chrome.runtime.getManifest().version && [...${bug}.searchParams.keys()].length === 2`, `document.getElementById('help-bug').href`);
  await expect(check, options, '설정 맨 아래: 기능 제안·소스 코드·후원 링크', `document.getElementById('help-feature').href.endsWith('template=feature_request.yml') && document.getElementById('help-source').href === 'https://github.com/sikomar00/notidian' && document.getElementById('help-donate').href === 'https://buymeacoffee.com/ys_doing1'`);
  await expect(check, options, '설정 맨 아래: 링크 4개 모두 새 탭·noopener', ['help-bug', 'help-feature', 'help-source', 'help-donate'].map(SAFE_LINK).join(' && '));
  options.close();

  const page = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(page, `!!document.querySelector('#graph canvas')`);
  await expect(check, page, '⚙ 메뉴: "의견 보내기"가 이슈 양식 고르기로, 새 탭·noopener', `document.getElementById('more-menu').contains(document.getElementById('feedback')) && document.getElementById('feedback').href.endsWith('/issues/new/choose') && ${SAFE_LINK('feedback')}`);
  // 400px에서 ⚙ 메뉴가 옆으로 넘치지 않는다(긴 항목 이름에 가로 스크롤바가 생기지 않게)
  await page.send('Emulation.setDeviceMetricsOverride', { width: 400, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.run(`document.getElementById('more-button').click()`);
  const menu = `document.getElementById('more-menu')`;
  await expect(check, page, '⚙ 메뉴: 400px에서 가로로 넘치지 않음', `${menu}.matches(':popover-open') && ${menu}.scrollWidth <= ${menu}.clientWidth`, `[${menu}.scrollWidth, ${menu}.clientWidth]`);
  await page.run(`${menu}.hidePopover()`);
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.run(OPEN);
  await waitFor(page, IS_OPEN);
  await page.type('의견');
  await expect(check, page, '명령 창: "의견 보내기" 명령', `${FIRST}.startsWith('의견 보내기')`, FIRST);
  page.close();
}
