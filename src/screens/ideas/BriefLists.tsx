import type { ResearchChange } from '../../domain/items';
import type { Idea } from '../../domain/types';
import { useEditResearch } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Text } from '../../ui';
import { ResearchList, type ResearchActions } from './ResearchList';

const newId = () => crypto.randomUUID();

/**
 * The idea's research, shared by everything made from it: the reading list, what to get first,
 * sources and where it could go next. The agent fills it when asked; every line is also yours
 * to edit, add, tick or remove.
 */
export function BriefLists({ idea }: { idea: Idea }) {
  const edit = useEditResearch();
  const toast = useToast();
  const { sources, learnFrom, needs, sequels } = idea.brief;
  const send = (change: ResearchChange) => edit.mutate({ ideaId: idea.id, change }, { onError: (e) => toast({ text: e.message }) });

  const reading: ResearchActions = {
    add: (text) => send({ list: 'learnFrom', op: { kind: 'add', item: { id: newId(), title: text, why: '', done: false } } }),
    edit: (id, p) => send({ list: 'learnFrom', op: { kind: 'edit', id, patch: { ...(p.text !== undefined ? { title: p.text } : {}), ...(p.sub !== undefined ? { why: p.sub } : {}) } } }),
    remove: (id) => send({ list: 'learnFrom', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'learnFrom', op: { kind: 'add', item: { id: x.id, title: x.text, why: x.sub ?? '', done: Boolean(x.done) }, at } }),
    tick: (id, done) => send({ list: 'learnFrom', op: { kind: 'edit', id, patch: { done } } }),
  };
  const toGet: ResearchActions = {
    add: (text) => send({ list: 'needs', op: { kind: 'add', item: { id: newId(), text, done: false } } }),
    edit: (id, p) => p.text !== undefined && send({ list: 'needs', op: { kind: 'edit', id, patch: { text: p.text } } }),
    remove: (id) => send({ list: 'needs', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'needs', op: { kind: 'add', item: { id: x.id, text: x.text, done: Boolean(x.done) }, at } }),
    tick: (id, done) => send({ list: 'needs', op: { kind: 'edit', id, patch: { done } } }),
  };
  const from: ResearchActions = {
    add: (text) => send({ list: 'sources', op: { kind: 'add', item: { id: newId(), title: text } } }),
    edit: (id, p) => send({ list: 'sources', op: { kind: 'edit', id, patch: { ...(p.text !== undefined ? { title: p.text } : {}), ...(p.sub !== undefined ? { note: p.sub || undefined } : {}) } } }),
    remove: (id) => send({ list: 'sources', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'sources', op: { kind: 'add', item: { id: x.id, title: x.text, ...(x.sub ? { note: x.sub } : {}) }, at } }),
  };
  const next: ResearchActions = {
    add: (text) => send({ list: 'sequels', op: { kind: 'add', item: { id: text, text } } }),
    edit: (id, p) => p.text !== undefined && send({ list: 'sequels', op: { kind: 'edit', id, patch: { text: p.text } } }),
    remove: (id) => send({ list: 'sequels', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'sequels', op: { kind: 'add', item: { id: x.id, text: x.text }, at } }),
  };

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
        actions={reading}
      />
      <ResearchList title="Needs" addLabel="Add something to get or make first" empty="Nothing to get or make first." items={needs.map((n) => ({ id: n.id, text: n.text, done: n.done }))} actions={toGet} />
      <ResearchList
        title="Sources"
        subLabel="Note"
        addLabel="Add a source"
        empty="No sources yet."
        items={sources.map((s) => ({ id: s.id, text: s.title, sub: s.note }))}
        actions={from}
        footer={<Text variant="caption" tone="muted">We keep a short summary and the link, never the full page.</Text>}
      />
      {/* A sequel angle's text is its id, so it stays put while the list changes around it. */}
      <ResearchList title="Sequel angles" addLabel="Add an angle for a follow-up" empty="No follow-up angles yet." items={sequels.map((text) => ({ id: text, text }))} actions={next} />
    </div>
  );
}
