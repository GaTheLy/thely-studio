import { useNavigate, useSearchParams } from 'react-router';
import { changePath } from '../domain/changes';
import { useBase } from '../hooks/useBase';
import type { AgentChange, Db } from '../domain/types';

/** Carets and receipts link to each other: a caret selects its receipt (?change=id), a receipt opens its target (on the phone, in the phone's pages). */
export function useChangeLink() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const phone = useBase() === '/m';
  return {
    selected: params.get('change') ?? undefined,
    select: (id: string) =>
      setParams((p) => {
        p.set('change', id);
        return p;
      }),
    open: (change: AgentChange, db: Db) => {
      const to = changePath(change, db, phone);
      if (to) navigate(to);
    },
  };
}
