// 그래프 화면 모양 확인용 스크린샷(밝게·어둡게 × 1280·400·360px). 점검이 아니라 눈으로 보는 용도라 run.ts에 넣지 않는다.
// 옆 패널 폭에서는 지도가 화면 높이의 몇 %를 차지하는지도 적는다(목표 85% 이상, 문서 20).
import { SEED_SAMPLE } from './fixtures.ts';
import { launch, sleep, waitFor } from './harness.ts';
import type { Page } from './harness.ts';

const SIZES = [
  ['1280', 1280, 860, 'full'],
  ['400', 400, 900, 'side'],
  ['360', 360, 800, 'side'],
] as const;

// 위(칩 줄·접힌 필터 단추)와 아래(독) 사이에 가리는 것 없이 보이는 지도 높이
const MAP_SHARE = `(() => {
  const panel = document.getElementById('filter-panel');
  const top = Math.max(document.querySelector('.hud').getBoundingClientRect().bottom, panel.classList.contains('collapsed') ? panel.getBoundingClientRect().bottom : 0);
  const bottom = document.querySelector('.dock').getBoundingClientRect().top;
  return Math.round(((bottom - top) / innerHeight) * 100);
})()`;

async function pickPage(page: Page, query: string): Promise<void> {
  await page.run(`(() => { const s = document.getElementById('search'); s.focus(); s.value = '${query}'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(300);
  await page.run(`document.getElementById('search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
  await sleep(1500);
}

const browser = await launch('dist', 'qa/e2e/out');
try {
  const seed = await browser.open(browser.ext('options.html'));
  await waitFor(seed, `document.getElementById('steps')?.children.length > 0`);
  await seed.run(SEED_SAMPLE);
  for (const [name, width, height, mode] of SIZES) {
    for (const scheme of ['light', 'dark'] as const) {
      const page = await browser.open(browser.ext(`graph.html?mode=${mode}`), { width, height, scheme });
      await waitFor(page, `!!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`);
      await sleep(6000);
      const shot = (state: string): Promise<void> => page.shot(`ui-${name}-${scheme}-${state}`);
      await shot('base');
      if (scheme === 'light') console.log(`${name}px: 지도 높이 ${String(await page.run(MAP_SHARE))}% (페이지 높이 ${height})`);
      // 필터 패널: 넓으면 처음에 열려 있어 접어 보고, 좁으면 접혀 있어 열어 본다
      await page.run(`document.getElementById('filter-toggle').click()`);
      await sleep(400);
      await shot('panel');
      await page.run(`document.getElementById('filter-toggle').click()`);
      await pickPage(page, '로드');
      await shot('selected');
      await page.run(`document.getElementById('palette-open').click()`);
      await sleep(300);
      await page.type('회의');
      await sleep(300);
      await shot('palette');
      await page.run(`document.getElementById('palette').close()`);
      await page.run(`document.getElementById('more-button').click()`);
      await sleep(300);
      await shot('menu');
      await page.run(`document.getElementById('more-menu').hidePopover()`);
      await page.run(`document.getElementById('sel-clear').click()`);
      await page.run(`document.getElementById('view-list').click()`);
      await sleep(500);
      await shot('list');
      page.close();
    }
  }
} finally {
  browser.stop();
}
