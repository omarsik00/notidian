// public/icons의 SVG를 확장 아이콘 PNG로 바꾼다. 16·32px(툴바)은 여백 없는 icon-small.svg, 48·128px은 웹스토어 규격(둘레 16px 투명)인 icon.svg.
// 새 라이브러리 없이 헤드리스 Chrome의 스크린샷 기능을 쓴다(Chrome이 페이지를 다 그린 뒤 찍는다).
// 사용: node scripts/make-icons.ts (macOS 등은 CHROME_PATH 지정) — 아이콘 모양을 바꿀 때만 다시 돌린다
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SOURCES: Record<number, string> = { 16: 'icon-small.svg', 32: 'icon-small.svg', 48: 'icon.svg', 128: 'icon.svg' };
// macOS의 헤드리스 Chrome은 스크린샷을 저장하고도 끝나지 않을 때가 있어, 이 시간이 지나면 끊고 파일이 새로 써졌는지로 판단한다
const TIMEOUT_MS = 20_000;
const work = mkdtempSync(join(tmpdir(), 'notidian-icons-'));
try {
  for (const [sizeText, source] of Object.entries(SOURCES)) {
    const size = Number(sizeText);
    const svg = readFileSync(join('public/icons', source), 'utf8');
    const page = join(work, `icon-${size}.html`);
    writeFileSync(page, `<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    const out = resolve(`public/icons/icon-${size}.png`);
    const started = Date.now();
    // 투명 배경(둥근 모서리 바깥), 창 크기 = 아이콘 크기
    const flags = ['--headless=new', `--user-data-dir=${join(work, 'profile')}`, '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${out}`];
    try {
      execFileSync(CHROME, [...flags, pathToFileURL(page).href], { stdio: 'ignore', timeout: TIMEOUT_MS });
    } catch (error) {
      const written = existsSync(out) && statSync(out).mtimeMs >= started;
      if (!written) throw error;
    }
    console.log(out);
  }
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
