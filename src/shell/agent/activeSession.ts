import { useSyncExternalStore } from 'react';
import { createSessionThreadId, isBoardThread, isIdeasThread, type MultiSessionScope } from '../../domain/chatSessions';

const STORAGE_KEY = 'thely.agent.activeSessions.v1';

interface ActiveSessionsState {
  ideas: string;
  board: string;
}

function loadState(): ActiveSessionsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ideas: 'ideas', board: 'board' };
    const parsed = JSON.parse(raw) as Partial<ActiveSessionsState>;
    return {
      ideas: typeof parsed.ideas === 'string' && isIdeasThread(parsed.ideas) ? parsed.ideas : 'ideas',
      board: typeof parsed.board === 'string' && isBoardThread(parsed.board) ? parsed.board : 'board',
    };
  } catch {
    return { ideas: 'ideas', board: 'board' };
  }
}

let state: ActiveSessionsState = loadState();
const listeners = new Set<() => void>();

function saveAndEmit(next: ActiveSessionsState) {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  for (const fn of listeners) fn();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveSessionThread(scope: MultiSessionScope): string {
  return state[scope];
}

export function setActiveSessionThread(scope: MultiSessionScope, thread: string): void {
  if (state[scope] === thread) return;
  saveAndEmit({ ...state, [scope]: thread });
}

export function startNewSession(scope: MultiSessionScope): string {
  const nextThread = createSessionThreadId(scope);
  saveAndEmit({ ...state, [scope]: nextThread });
  return nextThread;
}

export function useActiveSessionThread(scope: MultiSessionScope): string {
  return useSyncExternalStore(
    subscribe,
    () => state[scope],
    () => scope,
  );
}
