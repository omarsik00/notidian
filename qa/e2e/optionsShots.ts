// 설정 화면 모양 확인용 스크린샷(밝게·어둡게 × 1280·400·360px, 처음·준비 끝). 점검이 아니라 눈으로 보는 용도라 run.ts에 넣지 않는다
import { SEED_SAMPLE } from './fixtures.ts';
import { launch, sleep, waitFor } from './harness.ts';
import type { Page } from './harness.ts';

const SIZES = [
  ['1280', 1280, 900],
  ['400', 400, 900],
  ['360', 360, 800],
] as const;

async function shoot(page: Page, state: string): Promise<void> {
  for (const [name, width, height] of SIZES) {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    for (const scheme of ['light', 'dark']) {
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await page.run('scrollTo(0, 0)');
      await sleep(200);
      await page.shot(`options-${name}-${scheme}-${state}`);
    }
  }
}

const browser = await launch('dist', 'qa/e2e/out');
try {
  const page = await browser.open(browser.ext('options.html'));
  await waitFor(page, `document.getElementById('steps')?.children.length > 0`);
  await shoot(page, 'first');
  await page.run(SEED_SAMPLE);
  await waitFor(page, `document.getElementById('progress').textContent.startsWith('연결 지도 완성')`);
  await shoot(page, 'ready');
  // 아래쪽 구역(개인정보·위험 구역)
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await page.run('scrollTo(0, document.body.scrollHeight)');
  await sleep(200);
  await page.shot('options-1280-light-bottom');
} finally {
  browser.stop();
}
