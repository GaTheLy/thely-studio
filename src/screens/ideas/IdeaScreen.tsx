import { Link, useParams, useSearchParams } from 'react-router';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { useDb, useUpdateIdea } from '../../hooks/useDb';
import { EditableText, EmptyState, Field, Section, Segmented, Select, Skeleton, Text } from '../../ui';
import { BriefFields } from './BriefFields';
import { BriefLists } from './BriefLists';
import { IdeaFormats } from './IdeaFormats';

/**
 * One idea, zoomed in: the story (pillar, pattern, why now), the formats it'll be told in and
 * where each stands, the open format's brief, and the research all formats share. Its own
 * conversation with the agent is beside it; brief writing goes to the open format.
 */
export function IdeaScreen() {
  const { ideaId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const db = useDb();
  const update = useUpdateIdea();

  if (!db.data) return <Skeleton rows={8} label="Loading the idea" />;
  const data = db.data;
  const idea = data.ideas[ideaId];
  if (!idea) return <EmptyState>This idea doesn't exist any more. It may have been undone.</EmptyState>;
  const { pillars, patterns } = data.settings.strategy;
  const list = idea.listIds.map((l) => data.ideaLists[l]?.name).find(Boolean);
  const pattern = patterns.find((p) => p.id === idea.patternId);
  const open = idea.formats.find((f) => f.id === params.get('format')) ?? idea.formats[0];
  const openFormat = (id: string) => setParams((p) => { p.set('format', id); return p; }, { replace: true });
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
      </div>

      <IdeaFormats db={data} idea={idea} open={open} onOpen={openFormat} />

      {open && (
        <Section title="Brief">
          {idea.formats.length > 1 && (
            <Segmented label="Brief for" value={open.id} onChange={openFormat} options={idea.formats.map((f) => ({ value: f.id, label: FORMAT_NAMES[f.format] }))} />
          )}
          <BriefFields idea={idea} fmt={open} />
        </Section>
      )}
      <BriefLists idea={idea} />
    </div>
  );
}
