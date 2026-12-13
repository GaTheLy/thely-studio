import { ArrowRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { STAGE_NAMES } from '../../domain/board';
import { fmtDay } from '../../domain/dates';
import { STAGES } from '../../domain/types';
import { isMade, piecesOf } from '../../domain/ideas';
import { useDb, useRestoreRows } from '../../hooks/useDb';
import { useRemoveIdea, useUpdateIdea } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Button, EditableText, EmptyState, Select, Skeleton, StageSteps, Text } from '../../ui';
import { BriefLists } from './BriefLists';
import { IdeaLists } from './IdeaLists';
import { IdeaNotes } from './IdeaNotes';
import { MadeAs } from './MadeAs';
import { MakeItSheet } from './MakeItSheet';

// Where an idea sits in the waterfall: before Queued. Make it is the step onto the board.
const STEPS = [{ id: 'idea', label: 'Idea' }, ...STAGES.map((s) => ({ id: s, label: STAGE_NAMES[s] }))];

/**
 * One idea, zoomed in: the story (pillar, lists, why now), your notes, what it became, and its
 * research, shared by every piece made from it. Make it, beside the stages, moves it onto the
 * board. Its own conversation with the agent (research) is beside it.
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
  const { pillars } = data.settings.strategy;
  const list = idea.listIds.map((l) => data.ideaLists[l]?.name).find(Boolean);
  const made = isMade(data, idea);
  const pieces = piecesOf(data, idea);
  const set = (patch: Parameters<typeof update.mutate>[0]['patch']) => update.mutate({ id: idea.id, patch });

  return (
    <div className="mx-auto flex max-w-doc flex-col gap-8 pb-12">
      <div className="flex flex-col gap-3">
        <Text variant="small" tone="muted"><Link to="/ideas" className="rounded-tag hover:text-ink">Ideas{list ? ` / ${list}` : ''}</Link></Text>
        {/* The step onto the board is the page's one primary action, beside the title like a piece's next step. */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1"><EditableText key={idea.title} label="Working title" value={idea.title} size="page" onCommit={(title) => title.trim() && set({ title })} /></div>
          <div className="shrink-0 pt-1"><Button variant="primary" icon={ArrowRight} onClick={() => setMaking(true)}>{made ? 'Make another format' : 'Make it'}</Button></div>
        </div>
        <StageSteps steps={STEPS} current="idea" label="Where this idea is" />
        <Text variant="caption" tone="muted">{made ? 'Each format you make is its own piece on the board.' : 'Make it picks the formats and dates, and puts it on the board in Queued.'}</Text>
      </div>

      <dl className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <dt className="w-24 shrink-0"><Text as="span" variant="small" tone="muted">Pillar</Text></dt>
          <dd className="w-64">
            <Select aria-label="Pillar" value={idea.pillarId ?? ''} onChange={(e) => set({ pillarId: e.target.value || undefined })}>
              <option value="">No pillar</option>
              {pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </dd>
        </div>
        <div className="flex items-center gap-3">
          <dt className="w-24 shrink-0"><Text as="span" variant="small" tone="muted">Lists</Text></dt>
          <dd className="min-w-0 flex-1"><IdeaLists db={data} idea={idea} /></dd>
        </div>
        <div className="flex items-start gap-3 pt-2">
          <dt className="w-24 shrink-0"><Text as="span" variant="small" tone="muted">Why now</Text></dt>
          <dd className="min-w-0 flex-1">
            <Text variant="small" tone="secondary">
              {idea.whyNow ? <>{idea.whyNow.text} <Text as="span" variant="caption" tone="muted" mono>· {idea.whyNow.source} · {fmtDay(idea.whyNow.at.slice(0, 10))}</Text></> : 'No find behind this one yet. Ask the agent to research it.'}
            </Text>
          </dd>
        </div>
      </dl>

      {/* Keyed by the saved notes too, so an Undo or reset shows in the field. */}
      <IdeaNotes key={`${idea.id}:${idea.notes}`} idea={idea} />
      {pieces.length > 0 && <MadeAs db={data} ideaTitle={idea.title} pieces={pieces} />}
      <BriefLists idea={idea} />

      {!made && (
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
