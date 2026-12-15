import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'thely.theme';

function resolveInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // storage unavailable
  }
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme === 'dark' ? 'rgb(9, 9, 11)' : 'rgb(248, 248, 249)';
  }
}

const listeners = new Set<(theme: Theme) => void>();
let currentTheme: Theme = resolveInitialTheme();

/** Synchronously apply the persisted/system theme before first React paint. */
export function initTheme() {
  currentTheme = resolveInitialTheme();
  applyTheme(currentTheme);
}

function setSharedTheme(next: Theme) {
  currentTheme = next;
  applyTheme(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // storage blocked
  }
  listeners.forEach((fn) => fn(next));
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => currentTheme);

  useEffect(() => {
    const listener = (next: Theme) => setThemeState(next);
    listeners.add(listener);
    applyTheme(currentTheme);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const setTheme = useCallback((next: Theme) => setSharedTheme(next), []);
  const toggleTheme = useCallback(() => setSharedTheme(currentTheme === 'dark' ? 'light' : 'dark'), []);

  return { theme, setTheme, toggleTheme } as const;
}
