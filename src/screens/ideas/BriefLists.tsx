import type { ResearchChange } from '../../domain/items';
import type { Idea } from '../../domain/types';
import { useEditResearch } from '../../hooks/useIdeas';
import { Text } from '../../ui';
import { ResearchList, type ResearchActions } from './ResearchList';

const newId = () => crypto.randomUUID();

/**
 * The idea's research, shared by everything made from it, in two parts: what to do before
 * making it and the sources it came from. On the Idea page they are plain editable lists;
 * on a piece's Research tab (`checklists = true`, unlocked at Queued) both become interactive checklists.
 */
export function BriefLists({ idea, checklists = false }: { idea: Idea; checklists?: boolean }) {
  const edit = useEditResearch();
  const { prep, sources } = idea.brief;
  const send = (change: ResearchChange) => edit.mutate({ ideaId: idea.id, change });

  const before: ResearchActions = {
    add: (text, url) => send({ list: 'prep', op: { kind: 'add', item: { id: newId(), text, ...(url ? { url } : {}), done: false } } }),
    edit: (id, p) => send({ list: 'prep', op: { kind: 'edit', id, patch: { ...(p.text !== undefined ? { text: p.text } : {}), ...(p.sub !== undefined ? { note: p.sub || undefined } : {}), ...(p.url !== undefined ? { url: p.url ?? undefined } : {}) } } }),
    remove: (id) => send({ list: 'prep', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'prep', op: { kind: 'add', item: { id: x.id, text: x.text, ...(x.sub ? { note: x.sub } : {}), ...(x.url ? { url: x.url } : {}), done: Boolean(x.done) }, at } }),
    ...(checklists ? { tick: (id: string, done: boolean) => send({ list: 'prep', op: { kind: 'edit', id, patch: { done } } }) } : {}),
  };
  const from: ResearchActions = {
    add: (text, url) => send({ list: 'sources', op: { kind: 'add', item: { id: newId(), title: text, ...(url ? { url } : {}), done: false } } }),
    edit: (id, p) => send({ list: 'sources', op: { kind: 'edit', id, patch: { ...(p.text !== undefined ? { title: p.text } : {}), ...(p.sub !== undefined ? { note: p.sub || undefined } : {}), ...(p.url !== undefined ? { url: p.url ?? undefined } : {}) } } }),
    remove: (id) => send({ list: 'sources', op: { kind: 'remove', id } }),
    restore: (x, at) => send({ list: 'sources', op: { kind: 'add', item: { id: x.id, title: x.text, ...(x.sub ? { note: x.sub } : {}), ...(x.url ? { url: x.url } : {}), ...(x.done !== undefined ? { done: x.done } : {}) }, at } }),
    ...(checklists ? { tick: (id: string, done: boolean) => send({ list: 'sources', op: { kind: 'edit', id, patch: { done } } }) } : {}),
  };

  return (
    <div className="flex flex-col gap-8">
      <ResearchList
        title="Before you make it"
        subLabel="Note"
        addLabel="Add something to read, watch, get or try, or paste a link"
        empty="Nothing yet. Add what you need to read, get or try first, or ask the agent to research this idea."
        items={prep.map((p) => ({ id: p.id, text: p.text, sub: p.note, url: p.url, done: checklists ? p.done : false }))}
        actions={before}
        footer={
          <Text variant="caption" tone="muted">
            {checklists
              ? 'Tick items off as you prep. Anything still open becomes a task two days before the first piece goes out.'
              : 'You can tick these off once you move this idea onto the board (Queued › Research).'}
          </Text>
        }
      />
      <ResearchList
        title="Sources"
        subLabel="Note"
        addLabel="Add a source, or paste a link"
        empty="No sources yet."
        items={sources.map((s) => ({ id: s.id, text: s.title, sub: s.note, url: s.url, done: checklists ? Boolean(s.done) : false }))}
        actions={from}
        footer={<Text variant="caption" tone="muted">Where the research came from. TheLy keeps a short summary and the link, never the full page.</Text>}
      />
    </div>
  );
}
