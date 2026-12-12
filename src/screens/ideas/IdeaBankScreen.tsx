import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { availableHours } from '../../domain/capacity';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { briefProgress, IDEA_STATUS_LABELS, ideaStatus, isStale, planOrder, SHELF_LABELS, type IdeaStatus } from '../../domain/ideas';
import { insights } from '../../domain/insights';
import { planHours } from '../../domain/planner';
import type { ShelfLife } from '../../domain/types';
import { useDb, useToday } from '../../hooks/useDb';
import { Banner, Button, Chip, EmptyState, LinkButton, Segmented, Select, Skeleton, Table, Td, Text, Th, Tr } from '../../ui';
import { IdeasHeader } from './IdeasHeader';
import { WorkingSheet } from './WorkingSheet';

/** The idea bank: every idea, its why now, shelf life, status and how far its brief has come. */
export function IdeaBankScreen() {
  const db = useDb();
  const today = useToday();
  const navigate = useNavigate();
  const [list, setList] = useState('all');
  const [pillar, setPillar] = useState('');
  const [shelf, setShelf] = useState('');
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState(false);

  if (!db.data) return <Skeleton rows={8} label="Loading ideas" />;
  const data = db.data;
  const { pillars, patterns } = data.settings.strategy;
  // Hottest first: this week, then the next few weeks, then evergreen; newest reason first.
  const all = planOrder(Object.values(data.ideas));
  const shown = all.filter(
    (i) =>
      (list === 'all' || i.listIds.includes(list)) &&
      (!pillar || i.pillarId === pillar) &&
      (!shelf || i.shelfLife === shelf) &&
      (!status || ideaStatus(i, data) === status),
  );
  const draft = Object.values(data.plans).filter((p) => p.status === 'draft').pop();

  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={data} />
      {draft && (
        <Banner action={<LinkButton size="sm" to={`/ideas/plans/${draft.id}`}>Open plan</LinkButton>}>
          Draft plan for the week of {fmtDay(draft.weekStart, true)}: {draft.slots.length} ideas, {planHours(draft)} h of {availableHours(draft.weekStart, data)} h.
        </Banner>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="List"
          value={list}
          onChange={setList}
          options={[{ value: 'all', label: 'All', count: all.length }, ...Object.values(data.ideaLists).map((l) => ({ value: l.id, label: l.name, count: all.filter((i) => i.listIds.includes(l.id)).length }))]}
        />
        <span className="flex-1" />
        <div className="w-40"><Select aria-label="Pillar" value={pillar} onChange={(e) => setPillar(e.target.value)}><option value="">All pillars</option>{pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>
        <div className="w-40"><Select aria-label="Shelf life" value={shelf} onChange={(e) => setShelf(e.target.value)}><option value="">Any shelf life</option>{(Object.keys(SHELF_LABELS) as ShelfLife[]).map((s) => <option key={s} value={s}>{SHELF_LABELS[s]}</option>)}</Select></div>
        <div className="w-36"><Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{(Object.keys(IDEA_STATUS_LABELS) as IdeaStatus[]).map((s) => <option key={s} value={s}>{IDEA_STATUS_LABELS[s]}</option>)}</Select></div>
      </div>

      {shown.length === 0 ? (
        <EmptyState>{all.length === 0 ? "No ideas yet. Ask the agent for ideas from this morning's finds, or add your own with New idea." : 'No ideas match these filters.'}</EmptyState>
      ) : (
        <Table label="Ideas" head={<><Th>Idea</Th><Th>Why now</Th><Th>Shelf life</Th><Th>Status</Th><Th>Brief</Th></>}>
          {shown.map((i) => {
            const p = briefProgress(i);
            return (
              <Tr key={i.id} onClick={() => navigate(`/ideas/${i.id}`)}>
                <Td>
                  <Link to={`/ideas/${i.id}`} onClick={(e) => e.stopPropagation()} className="rounded-tag"><Text as="span" variant="small">{i.title}</Text></Link>
                  <Text variant="caption" tone="muted">
                    {[FORMAT_NAMES[i.format], pillars.find((x) => x.id === i.pillarId)?.name, patterns.find((x) => x.id === i.patternId)?.name].filter(Boolean).join(' · ')}
                  </Text>
                </Td>
                <Td>
                  {i.whyNow ? (
                    <>
                      <Text variant="caption" tone="secondary">{i.whyNow.text}</Text>
                      <Text variant="caption" tone="muted" mono>{i.whyNow.source} · {fmtDay(i.whyNow.at.slice(0, 10))}</Text>
                    </>
                  ) : <Text as="span" variant="caption" tone="faint">No find yet</Text>}
                </Td>
                <Td><Chip>{isStale(i, today) ? 'Going stale' : SHELF_LABELS[i.shelfLife]}</Chip></Td>
                <Td><Chip>{IDEA_STATUS_LABELS[ideaStatus(i, data)]}</Chip></Td>
                <Td mono><span className="whitespace-nowrap">{p.done} of {p.total}</span></Td>
              </Tr>
            );
          })}
        </Table>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="caption" tone="muted">Patterns are general advice from the agent, not something your numbers have shown yet.</Text>
        {insights(data, today).length > 0 && <Button size="sm" variant="ghost" onClick={() => setWorking(true)}>What's working lately</Button>}
      </div>
      <WorkingSheet db={data} today={today} open={working} onClose={() => setWorking(false)} />
    </div>
  );
}
