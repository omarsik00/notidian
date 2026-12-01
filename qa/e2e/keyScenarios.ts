// 키보드로 그래프 다니기(B2) 점검: 방향키로 이웃 페이지로, Enter는 점 누르기와 같게, Esc는 선택만 푼다. 예시 데이터를 쓴다
import { expect, waitFor } from './harness.ts';
import { openGraph, pick } from './graphScenarios.ts';
import type { Browser, Check } from './harness.ts';

const key = (name: string): string => `document.getElementById('graph').dispatchEvent(new KeyboardEvent('keydown', { key: '${name}', bubbles: true, cancelable: true }))`;
const title = `document.getElementById('sel-title').textContent`;
const neighborsShown = `[...document.querySelectorAll('#sel-in button, #sel-out button, #sel-members button')].map((b) => b.textContent)`;

export async function keyboardGraph(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  await expect(check, demo, '키보드 그래프: 그래프에 Tab으로 들어갈 수 있고 쓰는 법을 알림', `document.getElementById('graph').tabIndex === 0 && document.getElementById('graph').getAttribute('aria-label').includes('방향키')`);
  await demo.run(`document.getElementById('graph').focus()`);
  await demo.run(key('ArrowRight'));
  await expect(check, demo, '키보드 그래프: 처음 방향키는 연결이 가장 많은 페이지를 고르고 알림, 초점은 그래프에 남음', `${title} === '프로젝트 A 기획' && document.getElementById('live').textContent.startsWith('프로젝트 A 기획, 이어진 점') && document.activeElement.id === 'graph'`, `[${title}, document.getElementById('live').textContent]`);
  // 네 방향 중 적어도 하나로 이웃에게 옮겨 가고, 옮긴 곳은 앞 페이지와 이어져 있다
  const moved = await demo.run(`(async () => {
    for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      const before = document.getElementById('sel-title').textContent;
      const shown = ${neighborsShown};
      document.getElementById('graph').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
      const after = document.getElementById('sel-title').textContent;
      if (after !== before) return { before, after, linked: shown.includes(after) };
    }
    return null;
  })()`);
  check('키보드 그래프: 방향키로 이어진 이웃 페이지로 옮겨 감', (moved as { linked?: boolean } | null)?.linked === true, moved);
  await demo.run(`document.getElementById('notice').textContent = ''`);
  await demo.run(key('Enter'));
  await expect(check, demo, '키보드 그래프: Enter는 점 누르기와 같음(예시 페이지는 열 수 없다는 안내)', `document.getElementById('notice').textContent.includes('예시 페이지라')`);
  await demo.run(`window.__escReached = false; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__escReached = true; }, { once: true })`);
  await demo.run(key('Escape'));
  await expect(check, demo, '키보드 그래프: Esc는 선택만 풀고(창 닫기로 번지지 않음) 초점은 그래프에', `document.getElementById('selection').hidden && window.__escReached === false && document.activeElement.id === 'graph'`);
  await demo.close();
}

// 기간 필터(C2): 위 기간 칩으로 최근 페이지만, "필터 n ✕"로 지우기
export async function periodFilter(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  const checked = `document.querySelector('#edited-days [aria-checked="true"]').dataset.value`;
  const chip = `document.getElementById('filters-clear')`;
  await expect(check, demo, '기간 필터: 처음엔 전체, 필터 칩 없음', `${checked} === '' && ${chip}.hidden`);
  await demo.run(`document.querySelector('#edited-days [data-value="7"]').click()`);
  // 예시 데이터에서 최근 7일 안에 고친 페이지는 4개다(demoData RECENT). 목록 보기로 센다
  await demo.run(`document.getElementById('view-list').click()`);
  await expect(check, demo, '기간 필터: 최근 7일이면 4개만, "필터 1" 칩에 이름', `${checked} === '7' && !${chip}.hidden && document.getElementById('filters-count').textContent === '1' && ${chip}.title.startsWith('최근 7일') && document.getElementById('list-body').rows.length === 4`, `[${chip}.title, document.getElementById('list-body').rows.length]`);
  await demo.run(`document.getElementById('view-graph').click()`);
  // 방향키로도 고른다(라디오 묶음)
  await demo.run(`document.querySelector('#edited-days [data-value="7"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`);
  await expect(check, demo, '기간 필터: 방향키로 다음 기간(30일)을 고르고 초점도 옮김', `${checked} === '30' && document.activeElement.dataset.value === '30'`);
  await demo.run(`${chip}.click()`);
  await expect(check, demo, '필터 칩(G7): 누르면 모두 끄고 칩은 사라지며 초점은 그래프로', `${checked} === '' && ${chip}.hidden && document.activeElement.id === 'graph'`);
  await demo.close();
}

// 보기 저장(C3): 지금 보기를 이름으로 저장하고, 바꾼 뒤 눌러 되살리고, 같은 이름은 덮어쓰고, ×로 지운다. 점검 데이터(실제 모드)를 쓴다
export async function savedViews(browser: Browser, check: Check): Promise<void> {
  const page = await openGraph(browser);
  const $ = (id: string): string => `document.getElementById('${id}')`;
  const state = `[${$('hierarchy')}.checked, ${$('isolated')}.checked, ${$('link-relation')}.getAttribute('aria-pressed'), ${$('local')}.checked, ${$('sel-title')}.textContent].join('|')`;
  const save = async (name: string): Promise<void> => {
    await page.run(`(() => { ${$('saved-view-name')}.value = ${JSON.stringify(name)}; ${$('saved-view-form')}.requestSubmit(); })()`);
  };
  await expect(check, page, '보기 저장: 처음엔 저장한 보기가 없다는 안내', `${$('saved-view-list')}.textContent === '아직 저장한 보기가 없어요'`);
  await pick(page, '로드');
  await page.run(`${$('hierarchy')}.click(); ${$('isolated')}.click(); ${$('link-relation')}.click(); ${$('local')}.click()`);
  const saved = await page.run(state);
  await save('로드맵 주변');
  await waitFor(page, `chrome.storage.local.get('savedViews').then((s) => (s.savedViews ?? []).length === 1)`);
  const stored = (await page.run(`chrome.storage.local.get('savedViews').then((s) => s.savedViews[0])`)) as { name: string; center?: string; controls: Record<string, unknown> };
  check('보기 저장: 이름·옵션·주변만 중심을 저장', stored.name === '로드맵 주변' && stored.controls.hierarchy === false && stored.controls['link-relation'] === false && typeof stored.center === 'string', stored);
  // 모두 되돌리고 선택도 푼 뒤 되살린다
  await page.run(`${$('local')}.click(); ${$('hierarchy')}.click(); ${$('isolated')}.click(); ${$('link-relation')}.click(); ${$('sel-clear')}.click()`);
  await page.run(`document.querySelector('#saved-view-list li button').click()`);
  await expect(check, page, '보기 저장: 이름을 누르면 스위치·선 종류·주변만 보기(중심 페이지)가 되살아남', `${state} === ${JSON.stringify(saved)} && ${$('live')}.textContent.startsWith('"로드맵 주변" 보기를 불러왔어요')`, state);
  await save('로드맵 주변');
  await expect(check, page, '보기 저장: 같은 이름은 덮어쓰고 하나만 남음', `${$('saved-view-list')}.children.length === 1 && ${$('live')}.textContent === '"로드맵 주변" 보기를 지금 보기로 바꿨어요.'`);
  await page.run(`document.querySelector('#saved-view-list li button.quiet').click()`);
  await expect(check, page, '보기 저장: ×로 지우면 목록과 저장소에서 사라지고 초점은 이름 칸', `${$('saved-view-list')}.textContent === '아직 저장한 보기가 없어요' && document.activeElement.id === 'saved-view-name'`);
  await waitFor(page, `chrome.storage.local.get('savedViews').then((s) => (s.savedViews ?? []).length === 0)`);
  // 다른 점검에 남지 않게 되돌린다(하위 페이지 선은 기억된다, 처음 값은 켜짐)
  await page.run(`${$('local')}.checked && ${$('local')}.click(); !${$('hierarchy')}.checked && ${$('hierarchy')}.click(); ${$('isolated')}.checked && ${$('isolated')}.click(); ${$('link-relation')}.getAttribute('aria-pressed') === 'false' && ${$('link-relation')}.click()`);
  await waitFor(page, `chrome.storage.local.get('showHierarchy').then((s) => s.showHierarchy !== false)`);
  await page.close();
}

// 태그별 색: "보기"의 "태그별로 색 나누기"를 켜면 범례 줄에 태그 이름·개수(많은 순), 끄면 사라진다. 예시 데이터(Notion 색이 든 태그)를 쓴다
export async function tagColors(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  const legend = `document.getElementById('tag-legend')`;
  await expect(check, demo, '태그별 색: 처음엔 꺼져 있고 범례 줄도 없음', `!document.getElementById('tag-colors').checked && ${legend}.hidden`);
  await demo.run(`document.getElementById('tag-colors').click()`);
  await expect(check, demo, '태그별 색: 켜면 범례 줄에 태그 이름·개수(많은 순), 기본색 태그(문서)는 없음, 다시 만들기 안내 없음(예시)', `!${legend}.hidden && ${legend}.textContent === '#디자인 3개#기획 2개#백엔드 1개#프론트 1개'`, `${legend}.textContent`);
  await demo.shot('tag-colors');
  await demo.run(`document.getElementById('tag-colors').click()`);
  await expect(check, demo, '태그별 색: 끄면 범례 줄이 사라짐', `${legend}.hidden`);
  await demo.close();
}

// DB 하위 항목·종속성(F-55): 예시 데이터의 "하위 항목/상위 항목"(한국어)·"Blocking/Blocked by"(영어) relation 속성을 이름으로 짐작해 한 방향 선으로 그린다
export async function relationRoles(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  const roleOf = (property: string): string =>
    `[...document.querySelectorAll('#relation-role-list label')].find((l) => l.textContent.startsWith(${JSON.stringify(`${property} (`)}))?.querySelector('select')?.value`;
  await expect(check, demo, 'relation 역할: 이름으로 짐작(상위 항목·하위 항목·Blocked by·Blocking), 그 밖은 일반', `${roleOf('상위 항목')} === 'parent' && ${roleOf('하위 항목')} === 'child' && ${roleOf('Blocked by')} === 'blockedBy' && ${roleOf('Blocking')} === 'blocking' && ${roleOf('할 일')} === 'none'`, `[...document.querySelectorAll('#relation-role-list label')].map((l) => l.textContent + '=' + l.querySelector('select')?.value)`);
  await expect(check, demo, 'relation 역할: 선 종류 버튼에 하위 항목·종속성', `document.getElementById('link-subItem')?.getAttribute('aria-pressed') === 'true' && document.getElementById('link-dependency')?.getAttribute('aria-pressed') === 'true'`);
  const sent = `[...document.querySelectorAll('#sel-out li')].map((li) => li.textContent).join('|')`;
  const received = `[...document.querySelectorAll('#sel-in li')].map((li) => li.textContent).join('|')`;
  await pick(demo, '로그인 화면');
  await waitFor(demo, `document.getElementById('sel-title').textContent.includes('로그인 화면 만들기')`);
  await expect(check, demo, '하위 항목: 상위(로그인 화면) → 하위(버그) 한 방향. 받은 연결에 버그가 없음', `${sent}.includes('버그: 그래프 깜빡임') && ${sent}.includes('하위 항목') && !${received}.includes('버그: 그래프 깜빡임')`, `[${sent}, ${received}]`);
  await pick(demo, '문서 정리');
  await waitFor(demo, `document.getElementById('sel-title').textContent.includes('문서 정리')`);
  await expect(check, demo, '종속성: 막는 일(검색 개선) → 막히는 일(문서 정리). 받은 연결에 종속성', `${received}.includes('검색 개선') && ${received}.includes('종속성') && !${sent}.includes('검색 개선')`, `[${sent}, ${received}]`);
  await demo.run(`document.getElementById('link-dependency').click()`);
  await expect(check, demo, '종속성을 끄면 그 선만 빠짐', `!${received}.includes('검색 개선')`, received);
  await demo.run(`document.getElementById('link-dependency').click()`);
  // 역할을 일반으로 바꾸면 예전처럼 양쪽 relation
  await demo.run(`(() => { const lists = [...document.querySelectorAll('#relation-role-list label')]; for (const l of lists) if (/^Block/.test(l.textContent)) { const s = l.querySelector('select'); s.value = 'none'; s.dispatchEvent(new Event('change', { bubbles: true })); } })()`);
  await pick(demo, '문서 정리');
  await waitFor(demo, `document.getElementById('sel-title').textContent.includes('문서 정리')`);
  await expect(check, demo, '역할을 일반 relation으로 바꾸면 양쪽 연결로 돌아감', `${received}.includes('검색 개선') && ${sent}.includes('검색 개선') && ${received}.includes('relation')`, `[${sent}, ${received}]`);
  await demo.shot('relation-roles');
  await demo.close();
}
