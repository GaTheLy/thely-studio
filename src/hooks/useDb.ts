import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../api';
import type { Db } from '../domain/types';
import { keys } from './keys';

/** The whole db; components select what they need. Shared cache, one fetch. */
export function useDb<T = Db>(select?: (db: Db) => T) {
  return useQuery({ queryKey: keys.snapshot, queryFn: () => api.getSnapshot(), select });
}

export const useToday = () => api.today();

export const usePieces = () => useDb((db) => Object.values(db.pieces));
export const useOutputs = () => useDb((db) => Object.values(db.outputs));
export const useSettings = () => useDb((db) => db.settings);
/** Newest first. */
export const useChanges = () => useDb((db) => Object.values(db.changes).reverse());

export function useThread(thread: string) {
  return useQuery({ queryKey: keys.thread(thread), queryFn: () => api.getThread(thread) });
}

/** "idle" or "working" for a thread, pushed by the agent. */
export function useAgentState(thread: string) {
  return useQuery({ queryKey: keys.agentState(thread), queryFn: () => 'idle' as 'idle' | 'working', initialData: 'idle', staleTime: Infinity });
}

// Writes. The subscription in queryClient.ts invalidates after each one, so these only call the api.
export const useUndoChange = () => useMutation({ mutationFn: (id: string) => api.undoChange(id) });
export const useResetDemo = () => useMutation({ mutationFn: (mode: 'seed' | 'empty') => api.resetDemo(mode) });
export const useSendMessage = () => useMutation({ mutationFn: (v: { thread: string; text: string }) => api.sendMessage(v.thread, v.text) });
