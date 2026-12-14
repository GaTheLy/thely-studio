import { useDb } from '../../hooks/useDb';
import { LoadError, Skeleton } from '../../ui';
import { FindsList } from './FindsList';
import { IdeasHeader } from './IdeasHeader';

/** Every find and research brief, under the Ideas header. */
export function FindsScreen() {
  const db = useDb();
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading finds" />;
  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={db.data} />
      <FindsList db={db.data} />
    </div>
  );
}
