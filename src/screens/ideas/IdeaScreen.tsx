import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { fmtDay } from '../../domain/dates';
import { isMade, piecesOf } from '../../domain/ideas';
import { useDb, useRestoreRows } from '../../hooks/useDb';
import { useRemoveIdea, useUpdateIdea } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Button, EditableText, EmptyState, Field, Select, Skeleton, Text } from '../../ui';
import { BriefLists } from './BriefLists';
import { IdeaLists } from './IdeaLists';
import { IdeaNotes } from './IdeaNotes';
import { MadeAs } from './MadeAs';
import { MakeItSheet } from './MakeItSheet';

/**
 * One idea, zoomed in: the story (pillar, pattern, why now), your notes, what it became, and its
 * research, shared by every piece made from it. Make it is the way onto the board. Its own
 * conversation with the agent (research) is beside it.
 */
export function IdeaScreen() {
  const { ideaId = '' } = useParams();
  const db = useDb();
  const update = useUpdateIdea();
  const remove = useRemoveIdea();
  const restore = useRestoreRows();
  const toast = useToast();
  const navigate = useNavigate();
  const [making, setMaking] = useState(false);

  if (!db.data) return <Skeleton rows={8} label="Loading the idea" />;
  const data = db.data;
  const idea = data.ideas[ideaId];
  if (!idea) return <EmptyState>This idea doesn't exist any more. It may have been removed or undone.</EmptyState>;
  const { pillars, patterns } = data.settings.strategy;
  const list = idea.listIds.map((l) => data.ideaLists[l]?.name).find(Boolean);
  const pattern = patterns.find((p) => p.id === idea.patternId);
  const pieces = piecesOf(data, idea);
  const set = (patch: Parameters<typeof update.mutate>[0]['patch']) => update.mutate({ id: idea.id, patch });

  return (
    <div className="mx-auto flex max-w-doc flex-col gap-8 pb-12">
      <div className="flex flex-col gap-3">
        <Text variant="small" tone="muted"><Link to="/ideas" className="rounded-tag hover:text-ink">Ideas{list ? ` / ${list}` : ''}</Link></Text>
        <EditableText key={idea.title} label="Working title" value={idea.title} size="page" onCommit={(title) => title.trim() && set({ title })} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pillar">
            <Select value={idea.pillarId ?? ''} onChange={(e) => set({ pillarId: e.target.value || undefined })}>
              <option value="">No pillar</option>
              {pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Pattern">
            <Select value={idea.patternId ?? ''} onChange={(e) => set({ patternId: e.target.value || undefined })}>
              <option value="">None</option>
              {patterns.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        </div>
        {pattern && <Text variant="caption" tone="muted">General pattern: {pattern.why.toLowerCase()}. {pattern.rule}.</Text>}
        <Text variant="small" tone="secondary">
          {idea.whyNow ? <>Why now: {idea.whyNow.text} <Text as="span" variant="caption" tone="muted" mono>· {idea.whyNow.source} · {fmtDay(idea.whyNow.at.slice(0, 10))}</Text></> : 'No find behind this one yet. Ask the agent to research it.'}
        </Text>
        <IdeaLists db={data} idea={idea} />
        <div className="pt-2"><Button variant="primary" onClick={() => setMaking(true)}>Make it</Button></div>
      </div>

      {/* Keyed by the saved notes too, so an Undo or reset shows in the field. */}
      <IdeaNotes key={`${idea.id}:${idea.notes}`} idea={idea} />
      {pieces.length > 0 && <MadeAs db={data} ideaTitle={idea.title} pieces={pieces} onMakeAnother={() => setMaking(true)} />}
      <BriefLists idea={idea} />

      {!isMade(data, idea) && (
        <div>
          <Button
            variant="ghost"
            icon={Trash2}
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(idea.id, {
                onSuccess: (rows) => {
                  navigate('/ideas');
                  toast({ text: `Removed "${idea.title}".`, undo: () => void restore.mutateAsync(rows).catch((err: Error) => toast({ text: err.message })) });
                },
                onError: (err) => toast({ text: err.message }),
              })
            }
          >
            Remove idea
          </Button>
        </div>
      )}
      <MakeItSheet db={data} idea={idea} open={making} onClose={() => setMaking(false)} />
    </div>
  );
}
