import { useEffect, useRef, useState } from 'preact/hooks';
import type { Store } from './store.ts';

/** 저장소 값(또는 그 일부)을 컴포넌트에서 읽고, 바뀌면 다시 그린다. `pick`이 같은 값(===)을 돌려주면 다시 그리지 않는다 */
export function useStore<T extends object, S = T>(store: Store<T>, pick: (value: T) => S = (value) => value as unknown as S): S {
  // 고르는 함수가 props에 따라 바뀌어도 늘 최신 것으로 고른다(구독은 저장소마다 한 번)
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const [, rerender] = useState(0);
  const picked = pick(store.get());
  const shown = useRef(picked);
  shown.current = picked;
  useEffect(() => {
    const check = (value: T): void => {
      if (pickRef.current(value) !== shown.current) rerender((n) => n + 1);
    };
    // 그린 뒤 구독하기 전에 바뀐 값을 놓치지 않게 한 번 맞춘다
    check(store.get());
    return store.subscribe(check);
  }, [store]);
  return picked;
}
