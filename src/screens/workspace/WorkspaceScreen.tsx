import { useParams } from 'react-router';
import { useDb } from '../../hooks/useDb';
import { PageHeader, Skeleton, Tabs } from '../../ui';
import { AgentTab } from './AgentTab';
import { PhoneTab } from './PhoneTab';
import { PlanningTab } from './PlanningTab';
import { StrategyTab } from './StrategyTab';
import { TemplatesTab } from './TemplatesTab';
import { TopicsTab } from './TopicsTab';
import { VoiceTab } from './VoiceTab';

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
  const db = useDb();
  const s = db.data?.settings;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Workspace" />
      <Tabs label="Workspace" items={TABS.map((t) => ({ ...t, to: `/workspace/${t.id}` }))} />
      {!db.data || !s ? <Skeleton rows={6} label="Loading workspace" /> : (
        <>
          {tab === 'agent' && <AgentTab settings={s} />}
          {tab === 'strategy' && <StrategyTab />}
          {tab === 'topics' && <TopicsTab db={db.data} />}
          {tab === 'voice' && <VoiceTab settings={s} />}
          {tab === 'planning' && <PlanningTab settings={s} />}
          {tab === 'templates' && <TemplatesTab settings={s} />}
          {tab === 'phone' && <PhoneTab settings={s} />}
        </>
      )}
    </div>
  );
}
