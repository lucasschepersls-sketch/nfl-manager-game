import { useState, type Dispatch, type SetStateAction } from 'react';

/** useState que lembra o valor entre visitas (filtros e ordenações de tabelas). */
export function usePersistentState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const k = `tagm-ui:${key}`;
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(k);
      return raw == null ? initial : (JSON.parse(raw) as T);
    } catch { return initial; }
  });
  const set: Dispatch<SetStateAction<T>> = next => {
    setV(prev => {
      const val = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      try { localStorage.setItem(k, JSON.stringify(val)); } catch { /* sem storage */ }
      return val;
    });
  };
  return [v, set];
}
