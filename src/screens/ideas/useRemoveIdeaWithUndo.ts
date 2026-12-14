import { useNavigate } from 'react-router';
import type { Idea } from '../../domain/types';
import { useRestoreRows } from '../../hooks/useDb';
import { useRemoveIdea } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';

/** Remove idea: back to the list, with a toast whose Undo puts it back. `listUrl` is the Mac's or the phone's list. */
export function useRemoveIdeaWithUndo(listUrl: string) {
  const remove = useRemoveIdea();
  const restore = useRestoreRows();
  const toast = useToast();
  const navigate = useNavigate();
  return {
    pending: remove.isPending,
    remove: (idea: Idea) =>
      remove.mutate(idea.id, {
        onSuccess: (rows) => {
          navigate(listUrl);
          toast({ text: `Removed "${idea.title}".`, undo: () => void restore.mutateAsync(rows).catch((err: Error) => toast({ text: err.message })) });
        },
        onError: (err) => toast({ text: err.message }),
      }),
  };
}
