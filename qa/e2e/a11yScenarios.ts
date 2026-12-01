// 접근성 기본 점검(문서 20의 6단계): 이름 없는 조작, id 중복, Tab으로 끝까지 돌기(숨은 곳·화면 밖·갇힘 없음, 초점 테두리), 명령 창 안에 초점 가두기.
// 실제 화면 읽기 프로그램으로 듣는 것은 대신하지 않는다(qa-guide의 사용자 표)
import { pick } from './graphScenarios.ts';
import { expect, waitFor } from './harness.ts';
import type { Browser, Check, Page } from './harness.ts';

// 이름이 꼭 있어야 하는 역할(목록의 항목·그룹처럼 내용으로 읽히는 것은 뺀다)
const NAMED_ROLES = new Set(['button', 'link', 'checkbox', 'switch', 'radio', 'textbox', 'searchbox', 'combobox', 'menuitem', 'tab', 'slider', 'spinbutton', 'listbox']);

interface AxNode {
  ignored?: boolean;
  role?: { value?: string };
  name?: { value?: string };
  backendDOMNodeId?: number;
}

/** 보이는 조작 중 화면 읽기 프로그램이 읽을 이름이 없는 것(역할#id 또는 역할<태그>) */
async function unnamedControls(page: Page): Promise<string[]> {
  await page.send('Accessibility.enable');
  const { nodes } = (await page.send('Accessibility.getFullAXTree')) as { nodes: AxNode[] };
  const unnamed = nodes.filter((node) => !node.ignored && NAMED_ROLES.has(node.role?.value ?? '') && !(node.name?.value ?? '').trim());
  const labels: string[] = [];
  for (const node of unnamed) {
    const { node: dom } = (await page.send('DOM.describeNode', { backendNodeId: node.backendDOMNodeId })) as { node: { localName: string; attributes?: string[] } };
    const attributes = dom.attributes ?? [];
    const id = attributes[attributes.indexOf('id') + 1];
    labels.push(`${node.role?.value ?? '?'}${attributes.includes('id') ? `#${id}` : `<${dom.localName}>`}`);
  }
  await page.send('Accessibility.disable');
  return labels;
}

const DUPLICATE_IDS = `(() => { const seen = new Set(), dup = []; for (const e of document.querySelectorAll('[id]')) { if (seen.has(e.id)) dup.push(e.id); seen.add(e.id); } return dup; })()`;

// 지금 초점이 간 요소: 처음 본 순서 번호, 이름표, 보이는지, 화면 안인지, 초점 테두리(outline 또는 box-shadow)가 있는지
const FOCUSED = `(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  const seen = (window.__a11ySeen ??= new Map());
  if (!seen.has(e)) seen.set(e, seen.size);
  const r = e.getBoundingClientRect(), st = getComputedStyle(e);
  return {
    order: seen.get(e),
    label: e.id || e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''),
    visible: r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && !e.closest('[hidden], [inert]'),
    inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    ring: (st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0) || st.boxShadow !== 'none',
  };
})()`;

interface Focused {
  order: number;
  label: string;
  visible: boolean;
  inView: boolean;
  ring: boolean;
}

/** 문서 처음부터 Tab으로 한 바퀴 돈다(처음 간 곳으로 돌아오거나 문서 밖으로 나가면 멈춘다) */
async function tabWalk(page: Page, limit = 200): Promise<Focused[]> {
  await page.run(`(document.activeElement?.blur(), window.__a11ySeen = new Map(), true)`);
  const stops: Focused[] = [];
  for (let step = 0; step < limit; step += 1) {
    await page.press('Tab');
    const now = (await page.run(FOCUSED)) as Focused | null;
    if (now === null || (stops.length > 0 && now.order === 0)) break;
    // 같은 곳에서 못 벗어나면(갇힘) 그대로 기록하고 멈춘다
    if (stops.at(-1)?.order === now.order) {
      stops.push(now);
      break;
    }
    stops.push(now);
  }
  return stops;
}

async function checkPage(check: Check, page: Page, name: string, mustReach: string[]): Promise<void> {
  const unnamed = await unnamedControls(page);
  check(`${name}: 이름 없는 조작 없음`, unnamed.length === 0, unnamed);
  const duplicates = (await page.run(DUPLICATE_IDS)) as string[];
  check(`${name}: id 중복 없음`, duplicates.length === 0, duplicates);
  const stops = await tabWalk(page);
  const labels = stops.map((stop) => stop.label);
  const stuck = stops.length > 1 && stops.at(-1)?.order === stops.at(-2)?.order;
  check(`${name}: Tab으로 한 바퀴(갇힘 없음, ${stops.length}곳)`, stops.length > 5 && !stuck, labels.slice(-5));
  const hidden = stops.filter((stop) => !stop.visible || !stop.inView).map((stop) => stop.label);
  check(`${name}: Tab이 숨은 곳·화면 밖에 가지 않음`, hidden.length === 0, hidden);
  const noRing = stops.filter((stop) => !stop.ring).map((stop) => stop.label);
  check(`${name}: 초점이 간 곳마다 테두리가 보임`, noRing.length === 0, noRing);
  const missing = mustReach.filter((id) => !labels.includes(id));
  check(`${name}: 주요 조작에 Tab으로 감(${mustReach.join('·')})`, missing.length === 0, missing);
}

export async function a11yBasics(browser: Browser, check: Check): Promise<void> {
  // 넓은 화면: 필터 패널을 편 채로, 점을 골라 서랍과 점 옆 도구줄까지
  const wide = await browser.open(browser.ext('graph.html?mode=full'));
  if (!(await waitFor(wide, `!!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`))) throw new Error('그래프가 그려지지 않았어요');
  await pick(wide, '로드');
  await waitFor(wide, `!document.getElementById('node-toolbar')?.hidden`);
  await checkPage(check, wide, '그래프 1280px', ['legend-page', 'filter-toggle', 'isolated', 'graph', 'sel-open', 'search', 'more-button']);
  // 명령 창(모달)이 열려 있으면 Tab이 창 안에서만 돈다
  await wide.run(`document.getElementById('palette-open').click()`);
  await waitFor(wide, `document.getElementById('palette').open`);
  for (let step = 0; step < 4; step += 1) await wide.press('Tab');
  await expect(check, wide, '명령 창: Tab이 창 밖으로 나가지 않음', `document.getElementById('palette').contains(document.activeElement)`, `document.activeElement?.id`);
  wide.close();

  // 옆 패널 폭: 위 두 줄(필터 단추가 칩 줄로 옮겨 감)과 아래 시트. 보기 전환은 라디오 묶음이라 Tab은 고른 것(그래프)에만 간다
  const side = await browser.open(browser.ext('graph.html?mode=side'), { width: 360, height: 800 });
  if (!(await waitFor(side, `!!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`))) throw new Error('옆 패널 그래프가 그려지지 않았어요');
  await pick(side, '로드');
  await checkPage(check, side, '그래프 360px', ['legend-page', 'view-graph', 'filter-toggle', 'graph', 'sel-open', 'search', 'more-button']);
  side.close();

  for (const [width, height] of [
    [1280, 900],
    [360, 800],
  ] as const) {
    const options = await browser.open(browser.ext('options.html'), { width, height });
    await waitFor(options, `document.getElementById('steps')?.children.length > 0`);
    await checkPage(check, options, `설정 ${width}px`, ['open-graph']);
    options.close();
  }
}
