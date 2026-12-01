// 선 종류(F-40~F-44) 점검: 선 종류 버튼으로 숨기기, 동기화 블록 연결, 강조된 선 모양(스크린샷). 예시 데이터를 쓴다
import { NO_HSCROLL, q } from './fixtures.ts';
import { expect, sleep, waitFor } from './harness.ts';
import type { Browser, Check } from './harness.ts';
import { pick } from './graphScenarios.ts';

const titlesIn = (list: string): string => q(`[...$('${list}').children].map((li) => li.querySelector('button')?.textContent ?? '').join(',')`);
const evidenceIn = (list: string, title: string): string =>
  q(`[...$('${list}').children].find((li) => li.querySelector('button')?.textContent === ${JSON.stringify(title)})?.querySelector('.evidence')?.textContent ?? ''`);

export async function linkKinds(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  await pick(demo, '팀 위키');
  await expect(check, demo, '선 종류: 처음엔 @언급 연결도 보냄 목록에 있음', `${titlesIn('sel-out')}.includes('프로젝트 A 기획')`, titlesIn('sel-out'));
  await demo.run(`document.getElementById('link-mention').click()`);
  await expect(
    check,
    demo,
    '선 종류: @언급을 끄면 버튼이 꺼지고 @언급만으로 이은 연결이 빠짐',
    `document.getElementById('link-mention').getAttribute('aria-pressed') === 'false' && !${titlesIn('sel-out')}.includes('프로젝트 A 기획') && ${titlesIn('sel-out')}.includes('온보딩 가이드')`,
    titlesIn('sel-out'),
  );
  await demo.run(`document.getElementById('link-mention').click()`);
  await expect(check, demo, '선 종류: 다시 켜면 돌아옴', `${titlesIn('sel-out')}.includes('프로젝트 A 기획')`, titlesIn('sel-out'));

  await pick(demo, '채용 계획');
  await expect(check, demo, '동기화 블록: 사본 페이지 → 원본 페이지 연결과 근거', `${evidenceIn('sel-out', '온보딩 가이드')} === '동기화 블록'`, evidenceIn('sel-out', '온보딩 가이드'));
  await demo.run(`document.getElementById('link-synced').click()`);
  await expect(check, demo, '동기화 블록: 끄면 그 연결이 빠짐', `!${titlesIn('sel-out')}.includes('온보딩 가이드')`, titlesIn('sel-out'));
  await demo.run(`document.getElementById('link-synced').click()`);

  // 강조된 선 모양은 경로로 강조해 스크린샷으로 본다(@언급 → relation)
  await pick(demo, '팀 위키');
  await demo.run(`(() => { const s = document.getElementById('path-search'); s.value = ''; s.focus(); })()`);
  await demo.type('로그인');
  await waitFor(demo, `document.getElementById('path-search').getAttribute('aria-expanded') === 'true'`);
  await demo.press('Enter');
  await sleep(1500);
  await demo.shot('link-styles');
  demo.close();

  const narrow = await browser.open(browser.ext('graph.html?mode=side&demo=1'), { width: 360, height: 800 });
  await waitFor(narrow, `!!document.querySelector('#graph canvas')`);
  await narrow.run(`document.querySelector('details.options').open = true`);
  await expect(check, narrow, '선 종류: 360px에서 버튼 일곱 개(하위 항목·종속성 포함)가 보이고 가로 넘침 없음', `document.querySelectorAll('.link-kinds button').length === 7 && ${NO_HSCROLL}`);
  await narrow.run(`document.getElementById('link-kinds-title').scrollIntoView()`);
  await narrow.shot('link-kinds-360');
}

/** 아이콘(F-45)·최근 7일 표시(F-46): 목록 제목 앞 이모지, 보기 옵션, 스크린샷 */
export async function iconsAndRecent(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  await demo.run(`document.getElementById('view-list').click()`);
  const names = `[...document.querySelectorAll('#list-body th')].map((th) => th.textContent)`;
  await expect(check, demo, '아이콘: 목록 제목 앞에 이모지, 아이콘 없는 페이지는 제목만', `${names}.includes('📚 팀 위키') && ${names}.includes('경쟁사 분석')`, names);
  await expect(check, demo, '아이콘: 열기 버튼 이름은 제목만', `[...document.querySelectorAll('#list-body button')].some((b) => b.getAttribute('aria-label') === '팀 위키 Notion에서 열기')`);
  await demo.run(`document.getElementById('view-graph').click()`);
  await expect(check, demo, '최근 수정: 보기 옵션에 켜진 체크 상자', `document.getElementById('recent').checked`);
  await pick(demo, '프로젝트 A');
  await sleep(2500);
  await demo.shot('icons-recent');
  await demo.run(`document.getElementById('recent').click()`);
  await sleep(300);
  await demo.shot('icons-recent-off');
  demo.close();
}

// 범례 카드(B1): 점·선 모양을 한곳에, 꺼진 스위치·숨긴 종류는 "꺼짐"·"숨김"으로 따라가고 Esc로 닫힌다
export async function legendCard(browser: Browser, check: Check): Promise<void> {
  const demo = await browser.open(browser.ext('graph.html?mode=full&demo=1'));
  await waitFor(demo, `!!document.querySelector('#graph canvas')`);
  const rowOf = (from: string): string => `document.querySelector('#graph-legend [data-from="${from}"]')`;
  const stateOf = (from: string): string => `${rowOf(from)}.querySelector('.state').textContent`;
  await expect(check, demo, '범례: 처음엔 접혀 있음', `!document.getElementById('graph-legend').open`);
  await demo.run(`document.querySelector('#graph-legend summary').click()`);
  const off = `['db-nodes', 'tag-nodes', 'hierarchy'].every((id) => document.querySelector('#graph-legend [data-from="' + id + '"] .state').textContent === '꺼짐')`;
  const counts = `[...document.querySelectorAll('#graph-legend ul')].map((ul) => ul.children.length).join(',')`;
  await expect(check, demo, '범례: 펼치면 점 6줄·선 9줄(하위 항목·종속성 포함), 꺼진 DB 점·태그 점·하위 페이지 선은 "꺼짐"', `${counts} === '6,9' && ${off}`, counts);
  await demo.run(`document.getElementById('tag-nodes').click(); document.getElementById('link-relation').click()`);
  await expect(check, demo, '범례: 태그 점을 켜면 "꺼짐"이 사라지고, relation을 숨기면 "숨김"', `${stateOf('tag-nodes')} === '' && ${stateOf('link-relation')} === '숨김' && ${rowOf('link-relation')}.classList.contains('off')`, `[${stateOf('tag-nodes')}, ${stateOf('link-relation')}]`);
  await demo.run(`document.getElementById('tag-nodes').click(); document.getElementById('link-relation').click()`);
  await demo.shot('legend-card');
  // 가운데 창은 문서까지 올라온 Esc로 창 전체를 닫으므로, 범례의 Esc는 문서까지 가면 안 된다
  await demo.run(`window.__escReached = false; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__escReached = true; }, { once: true })`);
  await demo.run(`document.querySelector('#graph-legend li').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await expect(check, demo, '범례: Esc로 닫히고 초점은 범례 단추로, 창 닫기(문서의 Esc)로는 번지지 않음', `!document.getElementById('graph-legend').open && document.activeElement === document.querySelector('#graph-legend summary') && window.__escReached === false`);
  await demo.close();
}
