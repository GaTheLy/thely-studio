import { useState } from 'react';

/**
 * A per-viewer on/off setting kept in localStorage (panel open, section collapsed).
 * Falls back to the default when storage is unavailable; never used for data.
 */
export function useStoredFlag(key: string, fallback: boolean) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : raw === '1';
    } catch {
      return fallback;
    }
  });
  const set = (next: boolean) => {
    setValue(next);
    try {
      localStorage.setItem(key, next ? '1' : '0');
    } catch {
      // ponytail: storage blocked; the toggle still works for this session
    }
  };
  return [value, set] as const;
}
