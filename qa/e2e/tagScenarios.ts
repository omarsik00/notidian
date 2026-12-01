// 태그 점(F-47~F-51)·DB 점(F-52·F-53) 점검: 속성 목록 기본값, 태그 점 고르기·패널, 목록 보기 제외, 색 그룹 태그 조건. 예시 데이터를 쓴다
import { NO_HSCROLL } from './fixtures.ts';
import { expect, sleep, waitFor } from './harness.ts';
import type { Browser, Check } from './harness.ts';
import { pick } from './graphScenarios.ts';

const props = `[...document.querySelectorAll('#tag-prop-list input')].map((input) => input.parentElement.textContent + ':' + input.checked).join('|')`;
const members = `[...document.querySelectorAll('#sel-members button')].map((b) => b.textContent).join(',')`;

export async function tagNodes(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  await demo.run(`document.querySelector('details.options').open = true`);
  await expect(check, demo, '태그 속성: 다중 선택은 켜짐, 선택은 꺼짐(기본)', `${props} === '태그 (다중 선택 · 9개):true|상태 (선택 · 4개):false'`, props);
  await expect(check, demo, '태그 점: 기본은 꺼짐', `!document.getElementById('tag-nodes').checked`);

  await demo.run(`document.getElementById('tag-nodes').click()`);
  await pick(demo, '#디자인');
  await expect(
    check,
    demo,
    '태그 점: 고르면 그 태그를 단 페이지 목록, 열기·받은·보낸 연결·경로는 숨김',
    `!document.getElementById('members').hidden && document.getElementById('members-title').textContent === '이 태그를 단 페이지 3개' && document.getElementById('sel-open').hidden && document.getElementById('sel-in-box').hidden && document.getElementById('path').hidden`,
    members,
  );
  await expect(check, demo, '태그 점: 다른 DB의 같은 값이 하나로 묶임', `${members} === '디자인 리뷰,로그인 화면 만들기,참고 링크 모음'`, members);
  await expect(check, demo, '태그 점: 고르면 첫 페이지 버튼에 초점', `document.activeElement?.closest('#sel-members') !== null`);
  await sleep(1500);
  await demo.shot('tags');
  await demo.run(`document.querySelector('#sel-members button').click()`);
  await expect(
    check,
    demo,
    '태그 점: 목록의 페이지를 누르면 그 페이지 선택으로 돌아감',
    `document.getElementById('sel-title').textContent === '디자인 리뷰' && document.getElementById('members').hidden && !document.getElementById('sel-in-box').hidden && !document.getElementById('sel-open').hidden`,
  );

  await demo.run(`[...document.querySelectorAll('#tag-prop-list input')][1].click()`);
  await pick(demo, '#완료');
  await expect(check, demo, '태그 속성: 선택 속성을 켜면 그 값도 태그 점', `document.getElementById('members-title').textContent === '이 태그를 단 페이지 2개'`, members);

  await demo.run(`document.getElementById('view-list').click()`);
  await expect(check, demo, '태그 점: 목록 보기에는 넣지 않음', `![...document.querySelectorAll('#list-body th')].some((th) => th.textContent.startsWith('#'))`);
  await demo.run(`document.getElementById('view-graph').click()`);

  await demo.run(`document.querySelector('details.groups').open = true`);
  await demo.run(`document.getElementById('group-add').click()`);
  await demo.run(`(() => { const s = document.querySelector('[aria-label="그룹 1 조건"]'); s.value = 'tag'; s.dispatchEvent(new Event('change')); })()`);
  await demo.run(`(() => { const s = document.querySelector('[aria-label="그룹 1 태그"]'); s.value = '디자인'; s.dispatchEvent(new Event('change')); })()`);
  await expect(check, demo, '색 그룹: 태그 조건과 범례 이름 #값', `document.getElementById('group-legend').textContent.includes('#디자인 3개')`, `document.getElementById('group-legend').textContent`);
  demo.close();

  const narrow = await browser.open(browser.ext('graph.html?mode=side&demo=1'), { width: 360, height: 800 });
  await waitFor(narrow, `!!document.querySelector('#graph canvas')`);
  await narrow.run(`document.querySelector('details.options').open = true`);
  await expect(check, narrow, '태그 속성: 360px에서 가로 넘침 없음', NO_HSCROLL);
  narrow.close();
}

/** DB 점(F-52·F-53): 기본 꺼짐, 고르면 항목 목록, 주소를 모르면 "Notion에서 열기" 없음, 범례로 DB 항목을 숨기면 함께 숨음 */
export async function databaseNodes(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  await expect(check, demo, 'DB 점: 기본은 꺼짐', `!document.getElementById('db-nodes').checked`);
  await demo.run(`document.getElementById('db-nodes').click()`);
  await demo.run(`document.getElementById('hierarchy').click()`);
  await pick(demo, '할 일');
  await expect(
    check,
    demo,
    'DB 점: 고르면 그 DB의 항목 목록, 받은·보낸 연결은 숨김',
    `document.getElementById('sel-title').textContent === '할 일' && document.getElementById('members-title').textContent === '이 DB의 항목 4개' && document.getElementById('sel-in-box').hidden`,
    members,
  );
  await expect(check, demo, 'DB 점: 주소를 모르면(예시) Notion에서 열기 없음', `document.getElementById('sel-open').hidden`);
  await sleep(1500);
  await demo.shot('db-nodes');
  await demo.run(`document.getElementById('legend-db').click()`);
  await expect(check, demo, 'DB 점: 범례로 DB 항목을 숨기면 DB 점도 선택에서 빠짐', `document.getElementById('selection').hidden`);
  demo.close();
}
