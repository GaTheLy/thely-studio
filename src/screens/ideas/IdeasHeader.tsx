import { Plus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { toMake } from '../../domain/ideas';
import type { Db } from '../../domain/types';
import { Button, LinkButton, PageHeader, Tabs } from '../../ui';
import { NewIdeaSheet } from './NewIdeaSheet';

/** Shared top of the Ideas pages: title, strategy action, New idea, and tabs. */
export function IdeasHeader({ db }: { db: Db }) {
  const [creating, setCreating] = useState(false);
  const { pillars, guardrails } = db.settings.strategy;
  const usedFinds = new Set([
    ...Object.values(db.ideas).flatMap((i) => i.findIds),
    ...Object.values(db.pieces).flatMap((p) => p.findIds),
  ]);
  const unusedFinds = Object.values(db.finds).filter((f) => !usedFinds.has(f.id)).length;

  const meta =
    pillars.length === 0
      ? 'No pillars set yet'
      : `${pillars.length} ${pillars.length === 1 ? 'pillar' : 'pillars'} · ${guardrails.length} ${guardrails.length === 1 ? 'guardrail' : 'guardrails'}`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Ideas"
        meta={meta}
        actions={
          <div className="flex items-center gap-2">
            <LinkButton icon={SlidersHorizontal} to="/workspace/content">Edit strategy</LinkButton>
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New idea</Button>
          </div>
        }
      />
      <Tabs
        label="Ideas"
        items={[
          // Ideas with nothing made yet; the ones made into pieces sit below the list.
          { id: 'ideas', label: 'Ideas', count: toMake(db).length, to: '/ideas' },
          { id: 'finds', label: 'Finds', count: unusedFinds, to: '/ideas/finds' },
        ]}
      />
      <NewIdeaSheet db={db} open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
