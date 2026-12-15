import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toMake } from '../../domain/ideas';
import type { Db } from '../../domain/types';
import { Button, Chip, LinkButton, PageHeader, PlatformIcon, Tabs, Text } from '../../ui';
import { NewIdeaSheet } from './NewIdeaSheet';
import { RemixVideoSheet } from './RemixVideoSheet';

/** Shared top of the Ideas pages: title, New idea, Remix a video, the strategy strip and the tabs. */
export function IdeasHeader({ db }: { db: Db }) {
  const [creating, setCreating] = useState(false);
  const [remixing, setRemixing] = useState(false);
  const { pillars, guardrails } = db.settings.strategy;
  const finds = Object.values(db.finds).length;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Ideas"
        actions={
          <div className="flex items-center gap-2">
            <Button onClick={() => setRemixing(true)}>
              <PlatformIcon platform="youtube" size={14} />
              <span>Remix YouTube</span>
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New idea</Button>
          </div>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        {pillars.length === 0 ? (
          <Text as="span" variant="small" tone="muted">No pillars yet. Set them up so ideas stay on topic.</Text>
        ) : (
          <>
            {pillars.map((p) => (
              <Chip key={p.id}>{p.name}</Chip>
            ))}
            <Text as="span" variant="caption" tone="muted" mono>{guardrails.length} guardrails</Text>
          </>
        )}
        <span className="h-3.5 w-px bg-line" aria-hidden />
        <LinkButton size="sm" variant="ghost" to="/workspace/content">Edit strategy</LinkButton>
      </div>
      <Tabs
        label="Ideas"
        items={[
          // Ideas with nothing made yet; the ones made into pieces sit below the list.
          { id: 'ideas', label: 'Ideas', count: toMake(db).length, to: '/ideas' },
          { id: 'finds', label: 'Finds', count: finds, to: '/ideas/finds' },
        ]}
      />
      <NewIdeaSheet db={db} open={creating} onClose={() => setCreating(false)} />
      <RemixVideoSheet open={remixing} onClose={() => setRemixing(false)} />
    </div>
  );
}
