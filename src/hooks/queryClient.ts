import { QueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { keys } from './keys';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false } },
});

// One place for invalidation: every db event refreshes the snapshot and the threads.
api.subscribe((e) => {
  if (e.type === 'changed') void queryClient.invalidateQueries({ queryKey: keys.all });
  else queryClient.setQueryData(keys.agentState(e.thread), e.state);
});
