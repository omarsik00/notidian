import { createGraphView } from '../src/extension/graph-view/render.ts';
import { applyPaletteVars, currentPalette } from '../src/extension/graph-view/palette.ts';
import { buildGraph } from '../src/graph/buildGraph.ts';
import { withTagNodes } from '../src/graph/tags.ts';
import type { LinkKind, PageRecord, RawLink } from '../src/graph/types.ts';
import type { GraphView } from '../src/extension/graph-view/render.ts';

// NF-1 점검: 실제 그래프 그리기 코드에 가짜 점·선을 넣고 "첫 그림까지 시간"과 "프레임 속도"를 잰다
const MEASURE_MS = 3000;

function fakeData(nodeCount: number): { pages: PageRecord[]; links: RawLink[] } {
  let seed = 42;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const pages = Array.from({ length: nodeCount }, (_, index): PageRecord => ({
    id: `page-${index}`,
    title: `가짜 페이지 ${index}`,
    kind: random() < 0.15 ? 'dbItem' : 'page',
    url: '',
    lastEdited: '2026-11-13T00:00:00.000Z',
    status: 'ok',
    failCount: 0,
  }));
  const links = Array.from({ length: Math.round(nodeCount * 2.5) }, (): RawLink => ({
    from: `page-${Math.floor(random() * nodeCount)}`,
    to: `page-${Math.floor(random() * nodeCount)}`,
  }));
  return { pages, links };
}

// NF-19 점검: 첫 점에 연결 `count`개를 더한다. `plain`이면 종류 없이(실선), 아니면 @언급·relation·링크를 섞는다(강조 선 모양)
function addHub(links: RawLink[], nodeCount: number, count: number, plain: boolean): void {
  const kinds: LinkKind[] = ['mention', 'relation', 'link'];
  // 대상끼리는 겹치지 않지만, 무작위 연결에 이미 있던 쌍과는 합쳐질 수 있어 결과에는 실제로 그린 선 수를 적는다
  for (let index = 1; index <= Math.min(count, nodeCount - 1); index += 1) {
    const kind = kinds[index % kinds.length] ?? 'link';
    links.push({ from: 'page-0', to: `page-${index}`, ...(plain ? {} : { evidence: { kinds: [kind] } }) });
  }
}

// NF-21 점검: 페이지마다 태그 0~2개를 `count`가지 값 중에서 단다(값마다 달린 페이지 수가 고르지 않게 앞 값에 더 몰린다)
function addTags(pages: PageRecord[], count: number): void {
  pages.forEach((page, index) => {
    const picks: number[] = [];
    if (index % 3 !== 0) picks.push(Math.floor((((index * 7919) % 1000) / 1000) * count));
    if (index % 5 === 0) picks.push((index * 31) % Math.max(1, Math.round(count / 4)));
    page.tags = picks.map((value) => ({ property: '태그', type: 'multi_select', value: `태그 ${value}` }));
  });
}

// 허브 점을 가운데로 옮긴 뒤 마우스를 허브와 빈 곳에 번갈아 올려(매번 강조가 바뀌어 다시 그린다) 그 동안의 프레임을 잰다
async function measureHover(container: HTMLElement, view: GraphView): Promise<string> {
  view.focusNode('page-0');
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const box = container.getBoundingClientRect();
  const spots = [
    { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 },
    { clientX: box.left + 2, clientY: box.top + 2 },
  ];
  const frames: number[] = [];
  const start = performance.now();
  let last = start;
  await new Promise<void>((resolve) => {
    const tick = (): void => {
      const now = performance.now();
      frames.push(now - last);
      last = now;
      container.dispatchEvent(new MouseEvent('mousemove', { ...spots[frames.length % 2], bubbles: true }));
      if (now - start >= MEASURE_MS) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const average = frames.reduce((sum, frame) => sum + frame, 0) / Math.max(frames.length, 1);
  return `허브에 마우스를 번갈아 올리는 동안 평균 ${(1000 / average).toFixed(0)}fps, 가장 긴 프레임 ${Math.round(Math.max(...frames))}ms`;
}

function hasPaintedPixel(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d');
  if (!context) return false;
  const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const [r, g, b] = [data[0], data[1], data[2]];
  for (let i = 4; i < data.length; i += 4) if (data[i] !== r || data[i + 1] !== g || data[i + 2] !== b) return true;
  return false;
}

function measure(container: HTMLElement, start: number): Promise<string> {
  return new Promise((resolve) => {
    let firstPaint: number | undefined;
    const frames: number[] = [];
    let last = performance.now();
    // requestAnimationFrame이 주는 시각은 프레임 시작 시각이라 측정 시작보다 앞설 수 있어서(음수가 나오던 원인) 직접 읽는다
    const tick = (): void => {
      const now = performance.now();
      const canvas = container.querySelector('canvas');
      if (firstPaint === undefined && canvas && hasPaintedPixel(canvas)) firstPaint = now - start;
      if (firstPaint !== undefined) frames.push(now - last);
      last = now;
      if (firstPaint !== undefined && now - start - firstPaint >= MEASURE_MS) {
        const average = frames.reduce((sum, frame) => sum + frame, 0) / Math.max(frames.length, 1);
        resolve(`첫 그림까지 ${Math.round(firstPaint)}ms, 이후 ${MEASURE_MS / 1000}초 동안 평균 ${(1000 / average).toFixed(0)}fps, 가장 긴 프레임 ${Math.round(Math.max(...frames))}ms`);
        return;
      }
      if (now - start > 30_000) {
        resolve('30초 안에 그려지지 않았습니다');
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function run(): Promise<void> {
  const out = document.getElementById('out');
  const container = document.getElementById('graph');
  if (!out || !container) return;
  const params = new URLSearchParams(location.search);
  const nodeCount = Number(params.get('n') ?? 500);
  const hub = Number(params.get('hub') ?? 0);
  const palette = currentPalette();
  applyPaletteVars(palette);
  if (document.visibilityState !== 'visible') {
    out.textContent = `창이 보이지 않아 측정할 수 없습니다(visibilityState=${document.visibilityState}). 창을 앞으로 가져와 다시 여세요.`;
    return;
  }
  const { pages, links } = fakeData(nodeCount);
  // 선 모양을 늘 그리는 비용(F-41): `kinds=1`이면 모든 선에 @언급·relation·링크·동기화를 돌아가며 붙인다(`kinds=mention,link`처럼 고를 수도 있다)
  const kindParam = params.get('kinds');
  if (kindParam) {
    const kinds = (kindParam === '1' ? ['mention', 'relation', 'link', 'synced'] : kindParam.split(',')) as LinkKind[];
    links.forEach((link, index) => (link.evidence ??= { kinds: [kinds[index % kinds.length] ?? 'link'] }));
  }
  // 허브 선은 종류를 붙인 뒤에 더한다(`plain=1`이면 허브 선은 실선 그대로)
  if (hub > 0) addHub(links, nodeCount, hub, params.get('plain') === '1');
  const tagCount = Number(params.get('tags') ?? 0);
  if (tagCount > 0) addTags(pages, tagCount);
  const start = performance.now();
  let settledMs: number | undefined;
  const view = createGraphView(container, palette, {
    onNodeClick: () => undefined,
    onSettled: () => {
      settledMs ??= performance.now() - start;
    },
  });
  view.resize(container.clientWidth, container.clientHeight);
  const base = buildGraph(pages, links, { hierarchy: false });
  const graph = tagCount > 0 ? withTagNodes(base, new Map(pages.map((page) => [page.id, page])), {}) : base;
  view.setData(graph);
  const frames = await measure(container, start);
  while (settledMs === undefined && performance.now() - start < 30_000) await new Promise((resolve) => setTimeout(resolve, 200));
  const settled = settledMs === undefined ? '30초 넘음' : `${Math.round(settledMs)}ms`;
  const hover = hub > 0 ? `, ${await measureHover(container, view)}` : '';
  out.textContent = `${graph.nodes.length}점(태그 ${graph.nodes.length - nodeCount}개)·선 ${graph.links.length}개 — ${frames}, 배치가 멈출 때까지 ${settled}${hover}`;
}

void run();
