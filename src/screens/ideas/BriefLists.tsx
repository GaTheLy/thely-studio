import type { Idea, IdeaBrief } from '../../domain/types';
import { useToggleBriefItem, useUpdateResearch } from '../../hooks/useDb';
import { Text } from '../../ui';
import { ResearchList, type ResearchItem } from './ResearchList';

/**
 * The idea's research, shared by everything made from it: the reading list, what to get first,
 * sources and where it could go next. The agent fills it when asked; every line is also yours
 * to edit, add or remove.
 */
export function BriefLists({ idea }: { idea: Idea }) {
  const toggle = useToggleBriefItem();
  const update = useUpdateResearch();
  const { sources, learnFrom, needs, sequels } = idea.brief;
  const save = (patch: Partial<IdeaBrief>) => update.mutate({ ideaId: idea.id, research: { ...idea.brief, ...patch } });

  return (
    <div className="flex flex-col gap-8">
      <Text variant="small" tone="muted">The research below belongs to the idea, so every piece made from it shares it. Reading and needs become prep tasks for its first piece.</Text>
      <ResearchList
        title="Learn from"
        numbered
        subLabel="Why read it"
        addLabel="Add something to read or watch"
        empty="No reading yet. Add some, or ask the agent to research this idea."
        items={learnFrom.map((l) => ({ id: l.id, text: l.title, sub: l.why, done: l.done }))}
        onToggle={(itemId) => toggle.mutate({ ideaId: idea.id, list: 'learnFrom', itemId })}
        onChange={(items) => save({ learnFrom: items.map((x) => ({ id: x.id, title: x.text, why: x.sub ?? '', done: Boolean(x.done) })) })}
      />
      <ResearchList
        title="Needs"
        addLabel="Add something to get or make first"
        empty="Nothing to get or make first."
        items={needs.map((n) => ({ id: n.id, text: n.text, done: n.done }))}
        onToggle={(itemId) => toggle.mutate({ ideaId: idea.id, list: 'needs', itemId })}
        onChange={(items) => save({ needs: items.map((x) => ({ id: x.id, text: x.text, done: Boolean(x.done) })) })}
      />
      <ResearchList
        title="Sources"
        subLabel="Note"
        addLabel="Add a source"
        empty="No sources yet."
        items={sources.map((s) => ({ id: s.id, text: s.title, sub: s.note }))}
        onChange={(items) => save({ sources: items.map((x) => ({ id: x.id, title: x.text, ...(x.sub ? { note: x.sub } : {}) })) })}
        footer={<Text variant="caption" tone="muted">We keep a short summary and the link, never the full page.</Text>}
      />
      <ResearchList
        title="Sequel angles"
        addLabel="Add an angle for a follow-up"
        empty="No follow-up angles yet."
        items={sequels.map((text, i) => ({ id: `sequel-${i}`, text } satisfies ResearchItem))}
        onChange={(items) => save({ sequels: items.map((x) => x.text) })}
      />
    </div>
  );
}
