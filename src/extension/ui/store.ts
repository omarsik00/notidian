/**
 * 화면 상태 저장소(docs/20 공통 기반). Preact 컴포넌트와 기존 화면 코드가 같은 값을 보게 하는 작은 저장소다.
 * 값은 통째로 바꾸고(불변), 바뀌면 구독자를 부른다. 같은 값(===)이면 부르지 않는다. 추가 패키지(signals 등)는 쓰지 않는다
 */
export interface Store<T> {
  get(): T;
  /** 새 값 또는 이전 값으로 새 값을 만드는 함수. 일부만 바꿀 때는 `update` */
  set(next: T | ((prev: T) => T)): void;
  /** 객체 값의 일부 칸만 바꾼다 */
  update(patch: Partial<T>): void;
  subscribe(listener: (value: T) => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<(value: T) => void>();
  const set = (next: T | ((prev: T) => T)): void => {
    const resolved = typeof next === 'function' ? (next as (prev: T) => T)(value) : next;
    if (resolved === value) return;
    value = resolved;
    // 부르는 중에 구독을 풀거나 더해도 이번 차례는 그대로 돈다
    for (const listener of [...listeners]) listener(value);
  };
  return {
    get: () => value,
    set,
    update(patch) {
      if (Object.entries(patch).every(([key, item]) => (value as Record<string, unknown>)[key] === item)) return;
      set({ ...value, ...patch });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
