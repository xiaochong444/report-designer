export type StorePartial<T> = Partial<T> | ((state: T) => Partial<T> | T);
export type StoreSetState<T> = (partial: StorePartial<T>, replace?: boolean) => void;
export type StoreGetState<T> = () => T;
export type StoreListener<T> = (state: T, prevState: T) => void;

export interface VanillaStore<T extends object> {
  getState: StoreGetState<T>;
  setState: StoreSetState<T>;
  subscribe: (listener: StoreListener<T>) => () => void;
  subscribeSelector: <U>(
    selector: (state: T) => U,
    listener: (next: U, prev: U) => void,
    equalityFn?: (a: U, b: U) => boolean,
  ) => () => void;
}

export function createVanillaStore<T extends object>(
  initializer: (set: StoreSetState<T>, get: StoreGetState<T>) => T,
): VanillaStore<T> {
  let state: T;
  const listeners = new Set<StoreListener<T>>();

  const getState: StoreGetState<T> = () => state;

  const setState: StoreSetState<T> = (partial, replace = false) => {
    const nextPartial = typeof partial === 'function' ? partial(state) : partial;
    if (Object.is(nextPartial, state)) return;
    const prevState = state;
    state = replace
      ? (nextPartial as T)
      : Object.assign({}, state, nextPartial);
    for (const listener of Array.from(listeners)) {
      listener(state, prevState);
    }
  };

  const subscribe = (listener: StoreListener<T>): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const subscribeSelector = <U>(
    selector: (current: T) => U,
    listener: (next: U, prev: U) => void,
    equalityFn: (a: U, b: U) => boolean = Object.is,
  ): (() => void) => {
    let currentSlice = selector(state);
    return subscribe((nextState) => {
      const nextSlice = selector(nextState);
      if (!equalityFn(nextSlice, currentSlice)) {
        const prevSlice = currentSlice;
        currentSlice = nextSlice;
        listener(nextSlice, prevSlice);
      }
    });
  };

  state = initializer(setState, getState);

  return {
    getState,
    setState,
    subscribe,
    subscribeSelector,
  };
}
