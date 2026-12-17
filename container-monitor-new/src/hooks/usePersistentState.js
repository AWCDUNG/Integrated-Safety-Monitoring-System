// src/hooks/usePersistentState.js
// State nằm ở module (ngoài component) nên KHÔNG bị mất khi chuyển trang / unmount.
// Dùng như useState, thêm tham số đầu là key duy nhất.
import { useCallback, useEffect, useState } from 'react';

const store = new Map();
const listeners = new Map();
const resetHooks = new Set();

export function onResetPersistentState(fn) {
  if (typeof fn === 'function') resetHooks.add(fn);
  return () => resetHooks.delete(fn);
}

// Gọi khi login/logout để không rò state giữa các tài khoản
export function resetPersistentState() {
  store.clear();
  listeners.forEach((set) => set.forEach((fn) => fn()));
  resetHooks.forEach((fn) => {
    try { fn(); } catch { /* bỏ qua */ }
  });
}

export function usePersistentState(key, initial) {
  const [, force] = useState(0);

  if (!store.has(key)) {
    store.set(key, typeof initial === 'function' ? initial() : initial);
  }

  useEffect(() => {
    let set = listeners.get(key);
    if (!set) { set = new Set(); listeners.set(key, set); }
    const fn = () => force((n) => n + 1);
    set.add(fn);
    return () => { set.delete(fn); };
  }, [key]);

  const setValue = useCallback((v) => {
    const prev = store.get(key);
    const next = typeof v === 'function' ? v(prev) : v;
    if (Object.is(prev, next)) return;
    store.set(key, next);
    listeners.get(key)?.forEach((fn) => fn());
  }, [key]);

  return [store.get(key), setValue];
}

export function getPersistentValue(key, fallback = null) {
  return store.has(key) ? store.get(key) : fallback;
}

export function setPersistentValue(key, value) {
  store.set(key, value);
}