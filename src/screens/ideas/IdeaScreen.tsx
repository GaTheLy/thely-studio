import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { STAGE_NAMES } from '../../domain/board';
import { STAGES } from '../../domain/types';
import { isMade, piecesOf } from '../../domain/ideas';
import { useDb, useUpdateSettings } from '../../hooks/useDb';
import { useUpdateIdea } from '../../hooks/useIdeas';
import { BackLink, Button, EmptyState, Input, LinkButton, LoadError, Select, Skeleton, StageSteps, Text } from '../../ui';
import { BriefLists } from './BriefLists';
import { IdeaLists } from './IdeaLists';
import { IdeaNotes } from './IdeaNotes';
import { IdeaTitle } from './IdeaTitle';
import { MadeAs } from './MadeAs';
import { MakeItSheet } from './MakeItSheet';
import { useRemoveIdeaWithUndo } from './useRemoveIdeaWithUndo';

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
  const updateSettings = useUpdateSettings();
  const remove = useRemoveIdeaWithUndo('/ideas');
  const [making, setMaking] = useState(false);
  const [addingPillar, setAddingPillar] = useState(false);
  const [newPillarName, setNewPillarName] = useState('');

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading the idea" />;
  const data = db.data;
  const idea = data.ideas[ideaId];
  if (!idea) return <EmptyState action={<LinkButton to="/ideas">Go to Ideas</LinkButton>}>This idea isn't here any more. It may have been removed or undone.</EmptyState>;
  const { pillars } = data.settings.strategy;
  const list = idea.listIds.map((l) => data.ideaLists[l]?.name).find(Boolean);
  const made = isMade(data, idea);
  const pieces = piecesOf(data, idea);
  const set = (patch: Parameters<typeof update.mutate>[0]['patch']) => update.mutate({ id: idea.id, patch });

  const createPillar = () => {
    const name = newPillarName.trim();
    if (!name) return;
    const id = `pil-${Date.now().toString(36)}`;
    const nextPillars = [...pillars, { id, name, description: '' }];
    updateSettings.mutate(
      { strategy: { ...data.settings.strategy, pillars: nextPillars } },
      {
        onSuccess: () => {
          set({ pillarId: id });
          setNewPillarName('');
          setAddingPillar(false);
        },
      },
    );
  };

  return (
    <div className="flex w-full flex-col gap-6 pb-12">
      <div className="flex flex-col gap-3">
        <BackLink to="/ideas">Ideas{list ? ` / ${list}` : ''}</BackLink>
        {/* The step onto the board is the page's one primary action, beside the title like a piece's next step. */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1"><IdeaTitle idea={idea} /></div>
          <div className="shrink-0 pt-1"><Button variant="primary" icon={ArrowRight} onClick={() => setMaking(true)}>{made ? 'Make another format' : 'Make it'}</Button></div>
        </div>
        <StageSteps steps={STEPS} current="idea" label="Where this idea is" />
        <Text variant="caption" tone="muted">{made ? 'Each format you make is its own piece on the board.' : 'Make it picks the formats and dates, and puts it on the board in Queued.'}</Text>
      </div>

      <dl className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <dt className="w-24 shrink-0"><Text as="span" variant="small" tone="muted">Pillar</Text></dt>
          <dd className="min-w-0 flex-1">
            {addingPillar ? (
              <div className="flex max-w-sm items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    autoFocus
                    aria-label="New pillar name"
                    placeholder="e.g. Creator workflows"
                    value={newPillarName}
                    onChange={(e) => setNewPillarName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') createPillar();
                      if (e.key === 'Escape') {
                        setAddingPillar(false);
                        setNewPillarName('');
                      }
                    }}
                  />
                </div>
                <Button size="sm" variant="primary" disabled={!newPillarName.trim() || updateSettings.isPending} onClick={createPillar}>
                  Add
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setAddingPillar(false);
                    setNewPillarName('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            ) : pillars.length === 0 ? (
              <Button size="sm" icon={Plus} onClick={() => setAddingPillar(true)}>
                Add a pillar
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <div className="w-64">
                  <Select
                    aria-label="Pillar"
                    value={idea.pillarId ?? ''}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setAddingPillar(true);
                        return;
                      }
                      set({ pillarId: e.target.value || undefined });
                    }}
                  >
                    <option value="">No pillar</option>
                    {pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value="__new__">+ Add new pillar…</option>
                  </Select>
                </div>
              </div>
            )}
          </dd>
        </div>
        <div className="flex items-center gap-3">
          <dt className="w-24 shrink-0"><Text as="span" variant="small" tone="muted">Lists</Text></dt>
          <dd className="min-w-0 flex-1"><IdeaLists db={data} idea={idea} /></dd>
        </div>
      </dl>

      {/* Keyed by the saved notes too, so an Undo or reset shows in the field. */}
      <IdeaNotes key={`${idea.id}:${idea.notes}`} idea={idea} />
      {pieces.length > 0 && <MadeAs db={data} ideaTitle={idea.title} pieces={pieces} />}
      <BriefLists idea={idea} />

      {!made && (
        <div>
          <Button variant="ghost" icon={Trash2} disabled={remove.pending} onClick={() => remove.remove(idea)}>
            Remove idea
          </Button>
        </div>
      )}
      <MakeItSheet db={data} idea={idea} open={making} onClose={() => setMaking(false)} />
    </div>
  );
}
