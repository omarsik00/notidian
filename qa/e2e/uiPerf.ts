// 개편한 그래프 화면의 그리기 비용(문서 20의 6단계): 가짜 2,000점·선 5,000개를 넣고, 배치가 도는 동안 3초의 프레임을 잰다.
// 고른 점이 없을 때와, 점을 골라 서랍·점 옆 도구줄이 매 장면 따라갈 때를 비교한다. 눈으로 보는 측정이라 run.ts에 넣지 않는다.
// 실제 Notion·토큰은 쓰지 않는다. 헤드리스 소프트웨어 렌더링이라 실제 GPU와 다를 수 있다
import { PUT_ALL } from './fixtures.ts';
import { launch, sleep, waitFor } from './harness.ts';

const COUNT = 2000;
const SEED_LARGE = `(async () => {
  const pages = []; const links = []; let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let i = 0; i < ${COUNT}; i += 1) pages.push({ id: 'p' + i, title: '가짜 페이지 ' + i, kind: rand() < 0.15 ? 'dbItem' : 'page', url: '', lastEdited: '2026-11-13T00:00:00.000Z', status: 'ok', readAt: '2026-11-13T01:00:00.000Z', failCount: 0 });
  for (let i = 0; i < ${COUNT * 2.5}; i += 1) { const a = Math.floor(rand() * ${COUNT}), b = Math.floor(rand() * ${COUNT}); if (a !== b) links.push({ from: 'p' + a, to: 'p' + b }); }
  ${PUT_ALL}
  await chrome.storage.local.set({ token: 'e2e-fake-token', tokenKind: 'internal', progress: { phase: 'done', read: ${COUNT}, discovered: ${COUNT} } });
})()`;

// 3초 동안 장면 사이 간격: 평균 fps와 가장 긴 프레임
const FRAMES = `new Promise((done) => {
  const frames = []; let last = performance.now(); const start = last;
  const tick = (now) => { frames.push(now - last); last = now; if (now - start < 3000) requestAnimationFrame(tick); else done({ fps: Math.round(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)), longest: Math.round(Math.max(...frames)) }); };
  requestAnimationFrame(tick);
})`;

const browser = await launch('dist', 'qa/e2e/out');
try {
  const seed = await browser.open(browser.ext('options.html'));
  await waitFor(seed, `document.readyState === 'complete'`);
  await seed.run(SEED_LARGE);
  seed.close();
  for (let round = 1; round <= 2; round += 1) {
    for (const [label, width, height, mode, selected] of [
      ['1280px 고른 점 없음', 1280, 860, 'full', false],
      ['1280px 점 고름(서랍·도구줄)', 1280, 860, 'full', true],
      ['400px 점 고름(아래 시트·도구줄)', 400, 900, 'side', true],
    ] as const) {
      const page = await browser.open(browser.ext(`graph.html?mode=${mode}`), { width, height });
      await waitFor(page, `!!document.querySelector('#graph canvas') && document.getElementById('empty').hidden`, 30_000);
      if (selected) {
        await page.run(`(() => { const s = document.getElementById('search'); s.focus(); s.value = '가짜 페이지 7'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await sleep(200);
        await page.run(`document.getElementById('search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
      }
      const result = (await page.run(FRAMES)) as { fps: number; longest: number };
      const toolbar = selected ? `, 도구줄 ${String(await page.run(`!document.getElementById('node-toolbar').hidden`))}` : '';
      console.log(`${round}회 ${label}: 평균 ${result.fps}fps, 가장 긴 프레임 ${result.longest}ms${toolbar}`);
      page.close();
      await sleep(500);
    }
  }
} finally {
  browser.stop();
}
