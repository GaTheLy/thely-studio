import { useMutation } from '@tanstack/react-query';
import { api } from '../api';
import type { AgentChange } from '../domain/types';
import { useToast } from '../shell/Toasts';
import { useBase } from './useBase';

/**
 * An agent change started from a button (Do this, Use a screenshot, the teaser fix, Make a shot list).
 * Its receipt goes in the piece's conversation; on the phone, where that isn't beside the button,
 * a toast also shows it with Undo (rule 3). The Mac's agent panel already shows it, so no toast there.
 */
export function useAgentButton<V>(fn: (v: V) => Promise<AgentChange | null>) {
  const phone = useBase() === '/m';
  const toast = useToast();
  return useMutation({
    // Callers show the error beside the button.
    meta: { handlesError: true },
    mutationFn: fn,
    onSuccess: (c) => {
      // api directly, not a mutation hook: the button's component is often gone by the time Undo is pressed.
      if (phone && c) toast({ text: `${c.summary}: ${c.detail}`, undo: () => void api.undoChange(c.id).catch((e: Error) => toast({ text: e.message })) });
    },
  });
}
