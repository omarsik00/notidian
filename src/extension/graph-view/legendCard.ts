import { byId } from '../dom.ts';

/**
 * 그래프 왼쪽 아래 "범례" 카드(B1). 점·선 모양의 뜻을 한곳에 모아 보여 준다. 켜고 끄기는 하지 않고(도구줄·"보기" 메뉴),
 * 줄마다 `data-from`에 적힌 스위치·버튼을 읽어 지금 꺼져 있거나 숨긴 것을 흐리게 하고 "꺼짐"·"숨김"을 붙인다.
 * 열림 상태는 기억하지 않는다(옆 패널에서 그래프를 덮지 않게 늘 접힌 채 시작한다).
 * 돌려주는 함수는 스위치가 바뀐 뒤(다시 그릴 때) 부른다. 접혀 있으면 열 때 읽으므로 아무것도 하지 않는다
 */
export function setupLegendCard(): () => void {
  const card = byId<HTMLDetailsElement>('graph-legend');
  const rows = [...card.querySelectorAll<HTMLElement>('[data-from]')];

  function refresh(): void {
    if (!card.open) return;
    for (const row of rows) {
      const source = byId(row.dataset.from ?? '');
      const isSwitch = source instanceof HTMLInputElement;
      const on = isSwitch ? source.checked : source.getAttribute('aria-pressed') !== 'false';
      row.classList.toggle('off', !on);
      const state = row.querySelector('.state');
      if (state) state.textContent = on ? '' : isSwitch ? '꺼짐' : '숨김';
    }
  }

  card.addEventListener('toggle', refresh);
  // 다시 그리지 않는 스위치(최근 7일 표시)도 따라간다
  document.addEventListener('change', refresh);
  card.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !card.open) return;
    // 가운데 창은 문서의 Esc로 창 전체를 닫는다(main.ts). 범례만 접고 거기까지 가지 않게 한다
    event.stopPropagation();
    card.open = false;
    card.querySelector('summary')?.focus();
  });
  return refresh;
}
