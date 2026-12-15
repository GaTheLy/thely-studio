import { Navigate, useParams } from 'react-router';
import { useDb } from '../../hooks/useDb';
import { PageHeader, Skeleton, Tabs } from '../../ui';
import { ContentTab } from './ContentTab';
import { PlanningTab } from './PlanningTab';
import { SetupTab } from './SetupTab';

const TABS = [
  { id: 'content', label: 'Content' },
  { id: 'planning', label: 'Planning' },
  { id: 'setup', label: 'Setup' },
];
/** The old seven tabs, folded into three; old links land on the right one. */
const MOVED: Record<string, string> = { strategy: 'content', topics: 'content', voice: 'content', templates: 'planning', agent: 'setup', phone: 'setup', advanced: 'setup' };

/** Three tabs: what you make (Content), how you work (Planning), and setting CDE up (Setup). */
export function WorkspaceScreen() {
  const { tab = 'content' } = useParams();
  const db = useDb();
  const moved = MOVED[tab];
  if (moved) return <Navigate to={`/workspace/${moved}`} replace />;
  if (!TABS.some((t) => t.id === tab)) return <Navigate to="/workspace/content" replace />;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="Workspace" />
      <Tabs label="Workspace" items={TABS.map((t) => ({ ...t, to: `/workspace/${t.id}` }))} />
      {!db.data ? <Skeleton rows={6} label="Loading workspace" /> : (
        <>
          {tab === 'content' && <ContentTab db={db.data} />}
          {tab === 'planning' && <PlanningTab settings={db.data.settings} />}
          {tab === 'setup' && <SetupTab settings={db.data.settings} />}
        </>
      )}
    </div>
  );
}
