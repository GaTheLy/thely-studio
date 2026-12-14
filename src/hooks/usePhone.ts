import { useMutation } from '@tanstack/react-query';
import { api } from '../api';
import type { ID } from '../domain/types';

// The phone's own writes: takes from its camera and links from the share sheet.
export const useRecordTake = () => useMutation({ mutationFn: (shotId: ID) => api.recordTake(shotId) });
export const useSaveFind = () => useMutation({ mutationFn: (v: { url: string; note?: string }) => api.saveFind(v) });
export const useSetMacAsleep = () => useMutation({ mutationFn: (asleep: boolean) => api.setMacAsleep(asleep) });
