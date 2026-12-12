import { useParams } from 'react-router';
import { EmptyState, PageHeader, Tabs } from '../../ui';
import { StrategyTab } from './StrategyTab';

const TABS = [
  { id: 'agent', label: 'Agent' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'topics', label: 'Research topics' },
  { id: 'voice', label: 'Brand voice' },
  { id: 'planning', label: 'Planning' },
  { id: 'templates', label: 'Templates' },
  { id: 'phone', label: 'Phone and footage' },
];

export function WorkspaceScreen() {
  const { tab = 'agent' } = useParams();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Workspace" />
      <Tabs label="Workspace" items={TABS.map((t) => ({ ...t, to: `/workspace/${t.id}` }))} />
      {tab === 'strategy' ? <StrategyTab /> : <EmptyState>This part of Workspace is coming in M7.</EmptyState>}
    </div>
  );
}
