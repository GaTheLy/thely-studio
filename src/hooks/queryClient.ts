import { MutationCache, QueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { keys } from './keys';
import { reportSaveError, saveErrorText } from './saveErrors';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false, retry: 1 } },
  // A failed write is never silent: one toast, unless the mutation shows the error itself.
  mutationCache: new MutationCache({
    onError: (err, _v, _c, m) => {
      const text = saveErrorText(err, m.meta);
      if (text) reportSaveError(text);
    },
  }),
});

// One place for invalidation: every db event refreshes the snapshot and the threads.
api.subscribe((e) => {
  if (e.type === 'changed') void queryClient.invalidateQueries({ queryKey: keys.all });
  else if (e.type === 'agent') queryClient.setQueryData(keys.agentState(e.thread), e.state);
  else if (e.type === 'activity') queryClient.setQueryData(keys.activity(e.thread), e.activity);
  else queryClient.setQueryData(keys.progress(e.thread), e.progress);
});
