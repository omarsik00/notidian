import { byId } from '../dom.ts';
import { setupRadioGroup } from './radioGroup.ts';

/**
 * 기간 필터(C2): 위 칩 줄의 [전체|7일|30일|90일|1년]으로 그 기간 안에 고친 페이지만 본다.
 * 켜져 있는 동안은 옆의 "필터 n"이 함께 세어 페이지가 왜 빠졌는지 알 수 있다(G7). 점 종류 버튼처럼 기억하지 않는다(다시 열면 전체).
 * 값은 칸의 `data-value`('' = 전체, 아니면 일 수)이고, 저장한 보기는 이 값을 그대로 저장한다
 */
export function setupPeriodFilter(rebuild: () => void) {
  const buttons = [...byId('edited-days').querySelectorAll<HTMLButtonElement>('button')];
  const values = buttons.map((button) => button.dataset.value ?? '');
  let value = '';
  const mark = setupRadioGroup(buttons, (index) => set(values[index] ?? ''));

  function set(next: string): void {
    const index = values.indexOf(next);
    if (index < 0 || next === value) return;
    value = next;
    mark(index);
    rebuild();
  }

  return {
    days: (): number | undefined => (value === '' ? undefined : Number(value)),
    value: (): string => value,
    /** 저장한 보기·필터 모두 끄기에서 바꾼다. 없는 값이면 그대로 둔다 */
    set,
  };
}
