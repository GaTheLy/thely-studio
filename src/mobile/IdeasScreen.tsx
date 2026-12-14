import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ideaRows } from '../domain/phone';
import { useDb } from '../hooks/useDb';
import { FindsList } from '../screens/ideas/FindsList';
import { EmptyState, LoadError, Segmented, Skeleton, Text } from '../ui';

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-control py-1 text-left hover:bg-hover';
type Tab = 'ideas' | 'finds';

/** The Ideas tab: the idea bank newest first, filtered by list, and a switch to Finds. */
export function IdeasScreen({ tab }: { tab: Tab }) {
  const db = useDb();
  const navigate = useNavigate();
  const [picked, setPicked] = useState('all');
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={5} label="Loading ideas" />;
  const data = db.data;
  const lists = Object.values(data.ideaLists);
  // A list removed on the Mac falls back to All.
  const list = data.ideaLists[picked] ? picked : 'all';
  const rows = ideaRows(data, list);

  return (
    <div className="flex flex-col gap-4">
      <Text as="h1" variant="section">Ideas</Text>
      <Segmented<Tab>
        label="Ideas or finds"
        value={tab}
        onChange={(t) => navigate(t === 'finds' ? '/m/ideas/finds' : '/m/ideas')}
        options={[{ value: 'ideas', label: 'Ideas' }, { value: 'finds', label: 'Finds' }]}
      />
      {tab === 'finds' ? <FindsList db={data} /> : (
        <>
          {lists.length > 0 && (
            <div className="-mx-4 overflow-x-auto px-4">
              <Segmented label="List" value={list} onChange={setPicked} options={[{ value: 'all', label: 'All' }, ...lists.map((l) => ({ value: l.id, label: l.name }))]} />
            </div>
          )}
          {rows.length === 0 ? (
            <EmptyState>{list === 'all' ? 'No ideas yet. Add one with +, or ask the agent for ideas from your research.' : 'No ideas in this list.'}</EmptyState>
          ) : (
            <ul className="flex flex-col">
              {rows.map(({ idea, lists: names, made }) => (
                <li key={idea.id}>
                  <Link to={`/m/ideas/${idea.id}`} className={ROW}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Text as="span" variant="small">{idea.title}</Text>
                      {(names.length > 0 || made > 0) && (
                        <Text as="span" variant="caption" tone="muted">{[names.join(', '), made > 0 ? `Made as ${made}` : ''].filter(Boolean).join(' · ')}</Text>
                      )}
                    </span>
                    <ChevronRight size={20} strokeWidth={1.75} className="text-ink-3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
