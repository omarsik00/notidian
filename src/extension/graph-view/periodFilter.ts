import { byId } from '../dom.ts';

/**
 * 기간 필터(C2): "보기" 메뉴의 "고친 때"로 그 기간 안에 고친 페이지만 본다. 켜져 있는 동안은 도구줄 아래에
 * "최근 N일 안에 고친 페이지만 보는 중 · 보이는 페이지 M개 [전체 보기]"를 보여 줘 페이지가 왜 빠졌는지 알 수 있게 한다.
 * 점 종류 버튼처럼 기억하지 않는다(다시 열면 전체)
 */
export function setupPeriodFilter(rebuild: () => void) {
  const select = byId<HTMLSelectElement>('edited-days');
  const banner = byId('period-banner');
  const text = byId('period-text');
  const days = (): number | undefined => (select.value === '' ? undefined : Number(select.value));

  select.addEventListener('change', rebuild);
  byId('period-clear').addEventListener('click', () => {
    select.value = '';
    rebuild();
    // 누른 단추가 사라지므로 초점을 옮긴다: 그래프가 보이면 그래프, 목록·언급 정리를 보는 중이면 그 보기 전환 단추(메뉴는 접혀 있을 수 있다)
    const graph = byId('graph');
    (graph.offsetParent !== null ? graph : document.querySelector<HTMLElement>('[role="radiogroup"] [aria-checked="true"]'))?.focus();
  });

  return {
    days,
    /** 다시 그린 뒤 보이는 페이지 수로 안내 줄을 고친다(지금·고른 페이지는 오래돼도 남고, 외톨이 숨기기로 빠진 페이지는 세지 않는다) */
    shown(pages: number): void {
      const value = days();
      banner.hidden = value === undefined;
      if (value === undefined) return;
      text.textContent = `${select.selectedOptions[0]?.textContent ?? `최근 ${value}일`} 안에 고친 페이지만 보는 중 · 보이는 페이지 ${pages}개`;
    },
  };
}
