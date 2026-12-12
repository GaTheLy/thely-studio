import { Plus } from 'lucide-react';
import { useState } from 'react';
import type { Db } from '../../domain/types';
import { Button, LinkButton, PageHeader, Tabs, Text } from '../../ui';
import { NewIdeaSheet } from './NewIdeaSheet';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Shared top of the Ideas pages: title, New idea, the strategy strip and the tabs. */
export function IdeasHeader({ db }: { db: Db }) {
  const [creating, setCreating] = useState(false);
  const { pillars, postsPerWeek, guardrails } = db.settings.strategy;
  const finds = Object.values(db.finds).length;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Ideas" actions={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New idea</Button>} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {pillars.length === 0 ? (
          <Text as="span" variant="small" tone="muted">No pillars yet. Set them up so plans follow your weekly rhythm.</Text>
        ) : (
          <>
            {pillars.map((p) => (
              <Text key={p.id} as="span" variant="small" tone="secondary">
                {p.weekday !== undefined && <Text as="span" variant="caption" tone="muted" mono>{DAYS[p.weekday]} </Text>}
                {p.name}
              </Text>
            ))}
            <Text as="span" variant="caption" tone="muted" mono>{postsPerWeek} posts a week · {guardrails.length} guardrails</Text>
          </>
        )}
        <LinkButton size="sm" variant="ghost" to="/workspace/strategy">Edit strategy</LinkButton>
      </div>
      <Tabs
        label="Ideas"
        items={[
          { id: 'ideas', label: 'Ideas', count: Object.keys(db.ideas).length, to: '/ideas' },
          { id: 'inbox', label: 'Inbox', count: finds, to: '/ideas/inbox' },
          { id: 'plans', label: 'Plans', count: Object.keys(db.plans).length, to: '/ideas/plans' },
        ]}
      />
      <NewIdeaSheet db={db} open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
