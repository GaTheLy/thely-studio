import { Link, useNavigate, useParams } from 'react-router';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { IDEA_STATUS_LABELS, ideaStatus, isStale, SHELF_LABELS } from '../../domain/ideas';
import type { ShelfLife } from '../../domain/types';
import { useAddIdeaToPlan, useDb, useToday, useUpdateIdea } from '../../hooks/useDb';
import { Button, Chip, EditableText, EmptyState, Field, Select, Skeleton, Text } from '../../ui';
import { BriefFields } from './BriefFields';
import { BriefLists } from './BriefLists';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/** One idea, zoomed in: its brief by format, beside its own conversation with the agent. */
export function IdeaScreen() {
  const { ideaId = '' } = useParams();
  const db = useDb();
  const today = useToday();
  const navigate = useNavigate();
  const update = useUpdateIdea();
  const addToPlan = useAddIdeaToPlan();

  if (!db.data) return <Skeleton rows={8} label="Loading the idea" />;
  const data = db.data;
  const idea = data.ideas[ideaId];
  if (!idea) return <EmptyState>This idea doesn't exist any more. It may have been undone.</EmptyState>;
  const { pillars, patterns } = data.settings.strategy;
  const status = ideaStatus(idea, data);
  const list = idea.listIds.map((l) => data.ideaLists[l]?.name).find(Boolean);
  const pattern = patterns.find((p) => p.id === idea.patternId);
  const plan = Object.values(data.plans).find((p) => p.slots.some((s) => s.ideaId === idea.id));
  const set = (patch: Parameters<typeof update.mutate>[0]['patch']) => update.mutate({ id: idea.id, patch });

  return (
    <div className="mx-auto flex max-w-doc flex-col gap-8 pb-12">
      <div className="flex flex-col gap-3">
        <Text variant="small" tone="muted"><Link to="/ideas" className="rounded-tag hover:text-ink">Ideas{list ? ` / ${list}` : ''}</Link></Text>
        <EditableText key={idea.title} label="Working title" value={idea.title} size="page" onCommit={(title) => title.trim() && set({ title })} />
        <div className="flex flex-wrap items-center gap-2">
          <Chip>{IDEA_STATUS_LABELS[status]}</Chip>
          {isStale(idea, today) && <Chip>Going stale</Chip>}
          <span className="flex-1" />
          {status === 'planned' && plan ? (
            <Button onClick={() => navigate(`/ideas/plans/${plan.id}`)}>Open its plan</Button>
          ) : status === 'skipped' ? (
            <Button onClick={() => set({ status: 'developing' })}>Bring it back</Button>
          ) : status !== 'posted' && (
            <>
              <Button variant="ghost" onClick={() => set({ status: 'skipped' })}>Skip</Button>
              <Button variant="primary" disabled={addToPlan.isPending} onClick={() => addToPlan.mutate(idea.id, { onSuccess: (planId) => navigate(`/ideas/plans/${planId}`) })}>Add to plan</Button>
            </>
          )}
        </div>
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
          <Field label="Format">
            <Select value={idea.format} onChange={(e) => set({ format: e.target.value as Format })}>
              {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
            </Select>
          </Field>
          <Field label="Shelf life">
            <Select value={idea.shelfLife} onChange={(e) => set({ shelfLife: e.target.value as ShelfLife })}>
              {(Object.keys(SHELF_LABELS) as ShelfLife[]).map((s) => <option key={s} value={s}>{SHELF_LABELS[s]}</option>)}
            </Select>
          </Field>
        </div>
        {pattern && <Text variant="caption" tone="muted">General pattern: {pattern.why.toLowerCase()}. {pattern.rule}.</Text>}
        <Text variant="small" tone="secondary">
          {idea.whyNow ? <>Why now: {idea.whyNow.text} <Text as="span" variant="caption" tone="muted" mono>· {idea.whyNow.source} · {fmtDay(idea.whyNow.at.slice(0, 10))}</Text></> : 'No find behind this one yet. Ask the agent to research it.'}
        </Text>
      </div>
      <BriefFields idea={idea} />
      <BriefLists idea={idea} />
    </div>
  );
}
