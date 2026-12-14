import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import type { ProposalRowPatch, RemovedList, ResearchProgress } from '../api/types';
import { applyResearchChange, type ResearchChange } from '../domain/items';
import type { ChatMessage, ID } from '../domain/types';
import { keys } from './keys';
import { useOptimistic } from './useDb';

// Ideas, Make it, lists, research and the agent's proposal cards.
export const useCreateIdea = () => useMutation({ mutationFn: (v: Parameters<typeof api.createIdea>[0]) => api.createIdea(v) });
export const useUpdateIdea = () => useMutation({ mutationFn: (v: { id: ID; patch: Parameters<typeof api.updateIdea>[1] }) => api.updateIdea(v.id, v.patch) });
export const useMakeIt = () => useMutation({ mutationFn: (v: Parameters<typeof api.makeIt>[0]) => api.makeIt(v) });
export const useRemoveIdea = () => useMutation({ mutationFn: (id: ID) => api.removeIdea(id) });
/** A change to one research line: shows at once, applied to the research as it is now. */
export const useEditResearch = () =>
  useOptimistic(
    (v: { ideaId: ID; change: ResearchChange }) => api.editResearch(v.ideaId, v.change),
    (db, v) => {
      const i = db.ideas[v.ideaId];
      if (i) db.ideas[v.ideaId] = { ...i, brief: applyResearchChange(i.brief, v.change) };
    },
    'research',
  );
export const useSetIdeaLists = () => useMutation({ meta: { handlesError: true }, mutationFn: (v: { ideaId: ID; listIds: ID[] }) => api.setIdeaLists(v.ideaId, v.listIds) });
export const useCreateList = () => useMutation({ meta: { handlesError: true }, mutationFn: (name: string) => api.createList(name) });
export const useRemoveList = () => useMutation({ mutationFn: (id: ID) => api.removeList(id) });
export const useRestoreList = () => useMutation({ mutationFn: (removed: RemovedList) => api.restoreList(removed) });

/** Live research progress for a thread, pushed by the agent; null when nothing is running. */
export function useResearchProgress(thread: string) {
  return useQuery({ queryKey: keys.progress(thread), queryFn: () => null as ResearchProgress | null, initialData: null, staleTime: Infinity });
}

// The agent's cards: a proposal or an overload. Nothing is made until the user answers.
export const useChooseOption = () => useMutation({ meta: { handlesError: true }, mutationFn: (v: { messageId: ID; optionId: Parameters<typeof api.chooseOption>[1] }) => api.chooseOption(v.messageId, v.optionId) });
/** Ticking shows at once; a new date or format waits for the work days to be redone. */
export function useUpdateProposalRow(thread: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { messageId: ID; rowId: ID; patch: ProposalRowPatch }) => api.updateProposalRow(v.messageId, v.rowId, v.patch),
    onMutate: async (v) => {
      const { ticked } = v.patch;
      if (ticked === undefined) return;
      await qc.cancelQueries({ queryKey: keys.thread(thread) });
      qc.setQueryData<ChatMessage[]>(keys.thread(thread), (list) =>
        list?.map((m) => (m.id === v.messageId && m.choice?.kind === 'proposal' ? { ...m, choice: { ...m.choice, rows: m.choice.rows.map((r) => (r.id === v.rowId ? { ...r, ticked } : r)) } } : m)),
      );
    },
    onError: () => qc.invalidateQueries({ queryKey: keys.thread(thread) }),
  });
}
