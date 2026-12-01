import type { KindFilter } from '../../graph/filter.ts';
import { activeFilters, kindCounts } from '../../graph/filterSummary.ts';
import type { NodeKind } from '../../graph/filterSummary.ts';
import type { LinkKind, PageRecord } from '../../graph/types.ts';
import { byId } from '../dom.ts';
import type { Insets } from './fitMath.ts';

/** 필터 패널 열림 상태(넓은 화면에서만 이 브라우저에 기억, F-59) */
export const FILTER_PANEL_KEY = 'filterPanelOpen';
// 이 폭 이하(옆 패널 등)에서는 패널이 지도를 가리므로 늘 접은 채 시작하고, 열고 닫은 것도 기억하지 않는다
const NARROW = 640;
const KIND_BUTTON: Record<NodeKind, string> = { page: 'legend-page', dbItem: 'legend-db', unreadable: 'legend-unreadable' };

interface HudDeps {
  demo: boolean;
  notice: HTMLElement;
  hiddenKinds: () => KindFilter;
  hiddenLinks: () => ReadonlySet<LinkKind>;
  period: { days(): number | undefined; set(value: string): void };
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * 지도 위 조작의 공통 상태(F-58·F-59):
 * - 위 칩 줄: 점 종류마다 개수(0이고 숨기지 않았으면 칩을 감춘다)
 * - "필터 n ✕"(G7)와 필터 패널 머리 요약: 무언가를 숨기는 설정만 센다. 누르면 모두 끈다
 * - 필터 패널 접고 펴기(기억)
 * - 전체 맞춤 때 피할 가장자리(위 칩 줄·아래 독·펼친 필터 패널)
 */
export function setupHud({ demo, notice, hiddenKinds, hiddenLinks, period }: HudDeps) {
  const chip = byId<HTMLButtonElement>('filters-clear');
  const clearAllButton = byId<HTMLButtonElement>('filter-clear-all');
  const toggle = byId<HTMLButtonElement>('filter-toggle');
  const panel = byId('filter-panel');
  const isolated = byId<HTMLInputElement>('isolated');
  const local = byId<HTMLInputElement>('local');

  function renderFilters(): void {
    const kinds = hiddenKinds();
    const names = activeFilters({
      hiddenKinds: (Object.keys(KIND_BUTTON) as NodeKind[]).filter((kind) => kinds[kind]),
      hiddenLinks: hiddenLinks().size,
      isolated: isolated.checked,
      periodDays: period.days(),
      local: local.checked,
    });
    const count = String(names.length);
    chip.hidden = names.length === 0;
    byId('filters-count').textContent = count;
    chip.setAttribute('aria-label', `켜진 필터 ${count}개 모두 끄기: ${names.join(', ')}`);
    chip.title = `${names.join(' · ')} — 눌러서 모두 끄기`;
    const badge = byId('filter-count');
    badge.hidden = names.length === 0;
    badge.textContent = count;
    byId('filter-summary').textContent = names.join(' · ');
    clearAllButton.hidden = names.length === 0;
  }

  function renderCounts(pages: readonly PageRecord[]): void {
    const counts = kindCounts(pages);
    for (const [kind, id] of Object.entries(KIND_BUTTON) as [NodeKind, string][]) {
      const button = byId<HTMLButtonElement>(id);
      button.querySelector('.count')!.textContent = counts[kind].toLocaleString('ko-KR');
      // 없는 종류는 칩을 감춘다. 숨겨 둔 종류는 개수가 0이 되어도 다시 켤 수 있게 남긴다
      button.hidden = counts[kind] === 0 && button.getAttribute('aria-pressed') !== 'false';
    }
  }

  // 무언가를 숨기는 칸만 끈다(같은 처리기를 거치게 사용자가 누른 것처럼). 레이어·색은 그대로 둔다
  function clearAll(): void {
    for (const id of [...Object.values(KIND_BUTTON), ...[...document.querySelectorAll<HTMLElement>('.link-kinds .kind')].map((button) => button.id)]) {
      const button = byId(id);
      if (button.getAttribute('aria-pressed') === 'false') button.click();
    }
    for (const box of [isolated, local]) if (box.checked) box.click();
    period.set('');
    // 누른 단추가 사라지므로 초점을 옮긴다: 그래프가 보이면 그래프, 아니면 보기 전환 단추
    const graph = byId('graph');
    (graph.offsetParent !== null ? graph : document.querySelector<HTMLElement>('.view-switch [aria-checked="true"]'))?.focus();
  }
  chip.addEventListener('click', clearAll);
  clearAllButton.addEventListener('click', clearAll);
  // 주변만 보기는 다시 짜지 않고 그릴 점만 바꿔서(main.ts) 여기서 따로 센다
  local.addEventListener('change', renderFilters);

  // 목록 보기·언급 정리는 지도처럼 뒤에 깔리지 않고 위 칩 줄·아래 독 사이에 보여야 해서 두 높이를 CSS에 알린다.
  // 접힌 필터 패널(머리 단추만)은 위 칩 줄 바로 아래에 떠서 첫 줄을 가리므로 위 높이에 넣는다(펼치면 왼쪽 여백으로 비킨다).
  // 패널은 열고 접을 때만 다시 잰다: 패널을 ResizeObserver로 지켜보면 뒤에 깔린 탭의 옆 패널이 눈에 띄게 느려졌다(자동 점검 sidePanelFollow)
  const hud = document.querySelector<HTMLElement>('.hud')!;
  const dock = document.querySelector<HTMLElement>('.dock')!;
  function measure(): void {
    const shell = document.querySelector<HTMLElement>('.map-shell')!;
    const top = Math.max(hud.getBoundingClientRect().bottom, panel.classList.contains('collapsed') ? panel.getBoundingClientRect().bottom : 0);
    shell.style.setProperty('--hud-h', `${Math.round(top)}px`);
    shell.style.setProperty('--dock-h', `${Math.round(innerHeight - dock.getBoundingClientRect().top)}px`);
  }

  // 넓은 화면에서 마지막으로 연 상태(좁혔다가 다시 넓히면 되돌린다)
  let wideOpen = true;
  function setOpen(open: boolean, remember: boolean): void {
    if (innerWidth > NARROW) wideOpen = open;
    toggle.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('collapsed', !open);
    measure();
    if (!remember || demo || innerWidth <= NARROW) return;
    chrome.storage.local.set({ [FILTER_PANEL_KEY]: open }).catch((error: unknown) => (notice.textContent = `필터 패널 상태를 기억하지 못했어요: ${message(error)}`));
  }
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true', true));
  setOpen(innerWidth > NARROW, false);
  if (!demo && innerWidth > NARROW) {
    void chrome.storage.local.get(FILTER_PANEL_KEY).then(
      (stored) => {
        if (typeof stored[FILTER_PANEL_KEY] === 'boolean') setOpen(stored[FILTER_PANEL_KEY], false);
      },
      (error: unknown) => (notice.textContent = `필터 패널 상태를 읽지 못했어요: ${message(error)}`),
    );
  }

  for (const element of [hud, dock]) new ResizeObserver(measure).observe(element);

  // 좁은 화면(옆 패널)에서는 위를 두 줄로 줄인다(지도 85% 이상, 문서 20): 필터 단추는 둘째 줄(저장한 보기 앞)로,
  // 창 모드 단추는 ⚙ 메뉴로 옮긴다. 요소를 그대로 옮겨서 id·처리기·상태가 따라간다
  const viewsRow = document.querySelector<HTMLElement>('.views-row')!;
  const modes = document.querySelector<HTMLElement>('.mode-switch')!;
  const narrow = matchMedia(`(max-width: ${NARROW}px)`);
  function placeForWidth(): void {
    // 옮기면 초점이 빠지므로, 옮기는 요소 안에 초점이 있었으면 되돌린다
    const focused = document.activeElement;
    const keep = focused instanceof HTMLElement && (toggle.contains(focused) || modes.contains(focused)) ? focused : null;
    if (narrow.matches) {
      viewsRow.prepend(toggle);
      byId('menu-modes').append(modes);
    } else {
      panel.prepend(toggle);
      document.querySelector('.hud-end')!.append(modes);
    }
    keep?.focus();
    measure();
  }
  narrow.addEventListener('change', () => {
    placeForWidth();
    // 좁아지면 지도를 가리지 않게 접고, 다시 넓어지면 넓은 화면에서 쓰던 상태로
    setOpen(narrow.matches ? false : wideOpen, false);
  });
  placeForWidth();

  return {
    /** 다시 그린 뒤 부른다: 점 종류 개수와 켜진 필터 */
    refresh(pages: readonly PageRecord[]): void {
      renderCounts(pages);
      renderFilters();
    },
    /** 그래프 칸 기준으로 떠 있는 조작이 가리는 가장자리 */
    insets(): Insets {
      const area = byId('graph').getBoundingClientRect();
      // 접힌 필터 패널 머리는 위 칩 줄 아래에 떠 있어 그만큼 더 가린다(--hud-h와 같은 기준)
      const collapsed = panel.classList.contains('collapsed') ? panel.getBoundingClientRect().bottom : 0;
      const top = Math.max(0, Math.max(hud.getBoundingClientRect().bottom, collapsed) - area.top);
      const bottom = Math.max(0, area.bottom - dock.getBoundingClientRect().top);
      const open = toggle.getAttribute('aria-expanded') === 'true' && area.width > NARROW;
      const left = open ? Math.max(0, panel.getBoundingClientRect().right - area.left) : 0;
      // 선택 서랍: 넓으면 오른쪽을, 좁으면(아래 시트) 아래를 가린다
      const drawer = byId('selection');
      const sheet = drawer.hidden ? undefined : drawer.getBoundingClientRect();
      const isSheet = sheet !== undefined && sheet.width >= area.width * 0.9;
      const right = sheet && !isSheet ? Math.max(0, area.right - sheet.left) : 0;
      const covered = sheet && isSheet ? Math.max(bottom, area.bottom - sheet.top) : bottom;
      return { top, right, bottom: covered, left };
    },
  };
}
