import type { ResearchChange } from '../../domain/items';
import type { Idea } from '../../domain/types';
import { useEditResearch } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Text } from '../../ui';
import { ResearchList, type ResearchActions } from './ResearchList';

const newId = () => crypto.randomUUID();

/**
 * The idea's research, shared by everything made from it, in two parts: what to do before
 * making it (read, watch, get, try: one checklist, whose open items become prep tasks) and the
 * sources it came from. The agent fills both when asked; every line is also yours to edit,
 * tick, remove or add.
 */
export function BriefLists({ idea }: { idea: Idea }) {
  const edit = useEditResearch();
  const toast = useToast();
  const { prep, sources } = idea.brief;
  const send = (change: ResearchChange) => edit.mutate({ ideaId: idea.id, change }, { onError: (e) => toast({ text: e.message }) });

  const before: ResearchActions = {
    add: (text, url) => send({ list: 'prep', op: { kind: 'add', item: { id: newId(), text, ...(url ? { url } : {}), done: false } } }),
    edit: (id, p) => send({ list: 'prep', op: { kind: 'edit', id, patch: { ...(p.text !== undefined ? { text: p.text } : {}), ...(p.sub !== undefined ? { note: p.sub || undefined } : {}), ...(p.url !== undefined ? { url: p.url ?? undefined } : {}) } } }),
    remove: (id) => send({ list: 'prep', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'prep', op: { kind: 'add', item: { id: x.id, text: x.text, ...(x.sub ? { note: x.sub } : {}), ...(x.url ? { url: x.url } : {}), done: Boolean(x.done) }, at } }),
    tick: (id, done) => send({ list: 'prep', op: { kind: 'edit', id, patch: { done } } }),
  };
  const from: ResearchActions = {
    add: (text, url) => send({ list: 'sources', op: { kind: 'add', item: { id: newId(), title: text, ...(url ? { url } : {}) } } }),
    edit: (id, p) => send({ list: 'sources', op: { kind: 'edit', id, patch: { ...(p.text !== undefined ? { title: p.text } : {}), ...(p.sub !== undefined ? { note: p.sub || undefined } : {}), ...(p.url !== undefined ? { url: p.url ?? undefined } : {}) } } }),
    remove: (id) => send({ list: 'sources', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'sources', op: { kind: 'add', item: { id: x.id, title: x.text, ...(x.sub ? { note: x.sub } : {}), ...(x.url ? { url: x.url } : {}) }, at } }),
  };

  return (
    <div className="flex flex-col gap-8">
      <ResearchList
        title="Before you make it"
        subLabel="Note"
        addLabel="Add something to read, watch, get or try, or paste a link"
        empty="Nothing yet. Add what you need to read, get or try first, or ask the agent to research this idea."
        items={prep.map((p) => ({ id: p.id, text: p.text, sub: p.note, url: p.url, done: p.done }))}
        actions={before}
        footer={<Text variant="caption" tone="muted">Anything not ticked becomes a task two days before the first piece goes out.</Text>}
      />
      <ResearchList
        title="Sources"
        subLabel="Note"
        addLabel="Add a source, or paste a link"
        empty="No sources yet."
        items={sources.map((s) => ({ id: s.id, text: s.title, sub: s.note, url: s.url }))}
        actions={from}
        footer={<Text variant="caption" tone="muted">Where the research came from. We keep a short summary and the link, never the full page.</Text>}
      />
    </div>
  );
}
