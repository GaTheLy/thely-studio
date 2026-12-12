import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { PLATFORM_NAMES, STAGE_NAMES } from '../../domain/board';
import { availableHours } from '../../domain/capacity';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { ideaStatus } from '../../domain/ideas';
import { planHours } from '../../domain/planner';
import { useAddIdeaToPlan, useAddPlanSlot, useApprovePlan, useDb, useUndoChange } from '../../hooks/useDb';
import { AgentCaret, Banner, Button, CapacityMeter, Chip, EmptyState, LinkButton, ListGroup, PageHeader, Section, Sheet, Skeleton, Table, Td, Text, Th, Tr } from '../../ui';
import { PlanEditTable } from './PlanEditTable';
import { PlanBriefs, PlanHabits, PlanPrep } from './PlanSections';

/** A plan as a page: the calendar, the briefs, the prep and the habits. Approving queues it. */
export function PlanScreen() {
  const { planId = '' } = useParams();
  const db = useDb();
  const approve = useApprovePlan();
  const undo = useUndoChange();
  const addSlot = useAddPlanSlot();
  const addIdea = useAddIdeaToPlan();
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string>();

  if (!db.data) return <Skeleton rows={8} label="Loading the plan" />;
  const data = db.data;
  const plan = data.plans[planId];
  if (!plan) return <EmptyState>This plan doesn't exist any more. It may have been undone.</EmptyState>;
  const draft = plan.status === 'draft';
  const queued = Object.values(data.changes).filter((c) => c.tool === 'queue_plan' && c.target?.id === plan.id && !c.undone).pop();
  const pieces = Object.values(data.pieces).filter((p) => p.planId === plan.id);
  const pieceFor = (slot: (typeof plan.slots)[number]) => pieces.find((p) => (slot.ideaId ? p.ideaId === slot.ideaId : p.title === slot.title));
  const pillarOf = (ideaId?: string) => data.settings.strategy.pillars.find((p) => p.id === (ideaId ? data.ideas[ideaId]?.pillarId : undefined))?.name ?? '–';
  const onError = (e: Error) => setError(e.message);
  const candidates = Object.values(data.ideas).filter((i) => ['new', 'developing'].includes(ideaStatus(i, data)));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Text variant="small" tone="muted"><Link to="/ideas/plans" className="rounded-tag hover:text-ink">Ideas / Plans</Link></Text>
        <PageHeader
          title={`Plan for the week of ${fmtDay(plan.weekStart, true)}`}
          meta={`v${plan.version} · ${draft ? 'draft' : plan.status}`}
          actions={
            <>
              {/* After approval its own work counts as committed, so the meter would read as over. */}
              {draft && <CapacityMeter planned={planHours(plan)} available={availableHours(plan.weekStart, data)} />}
              {draft && (
                <Button variant="primary" disabled={approve.isPending || plan.slots.length === 0} onClick={() => approve.mutate(plan.id, { onError })}>
                  Approve and queue {plan.slots.length}
                </Button>
              )}
            </>
          }
        />
        {plan.notes.length > 0 && <Text variant="small" tone="muted">{plan.notes.join(' ')}</Text>}
      </div>
      {queued && (
        <Banner action={<><Button size="sm" onClick={() => undo.mutate(queued.id, { onError })}>Undo</Button><LinkButton size="sm" to="/board">See them on the board</LinkButton></>}>
          <span className="inline-flex items-center gap-1"><AgentCaret /> {pieces.length} pieces queued, {Object.values(data.outputs).filter((o) => pieces.some((p) => p.id === o.pieceId)).length} posts. <Text as="span" variant="caption" tone="muted" mono>{queued.tool} · {queued.detail}</Text></span>
        </Banner>
      )}
      {error && <Banner>{error}</Banner>}

      <Section title="Calendar">
        {editing && draft ? (
          <PlanEditTable db={data} plan={plan} />
        ) : (
          <Table label="Plan calendar" head={<><Th>Date</Th><Th>Pillar</Th><Th>Post</Th><Th>Format</Th><Th>Platforms</Th><Th>Hours</Th><Th>Status</Th></>}>
            {[...plan.slots].sort((a, b) => a.publishDate.localeCompare(b.publishDate)).map((s) => {
              const piece = pieceFor(s);
              return (
                <Tr key={s.id}>
                  <Td mono>{fmtDay(s.publishDate, s.publishDate.slice(0, 7) !== plan.weekStart.slice(0, 7))}</Td>
                  <Td><Text as="span" variant="small" tone="secondary">{pillarOf(s.ideaId)}</Text></Td>
                  <Td>{s.ideaId ? <Link to={`/ideas/${s.ideaId}`} className="rounded-tag"><Text as="span" variant="small">{s.title || 'Untitled'}</Text></Link> : <Text as="span" variant="small">{s.title || 'Untitled'}</Text>}</Td>
                  <Td><Text as="span" variant="small" tone="secondary">{FORMAT_NAMES[s.format]}</Text></Td>
                  <Td><div className="flex flex-wrap gap-1">{s.platforms.map((p) => <Chip key={p}>{PLATFORM_NAMES[p]}</Chip>)}{s.extraOutputs?.map((x) => <Chip key={x.label}>{x.label}</Chip>)}</div></Td>
                  <Td mono>{s.hoursThisWeek} h</Td>
                  <Td><Chip>{piece ? STAGE_NAMES[piece.stage] : 'Planned'}</Chip></Td>
                </Tr>
              );
            })}
          </Table>
        )}
        {draft && (
          <div className="flex flex-wrap gap-2">
            {editing ? (
              <>
                <Button size="sm" onClick={() => setPicking(true)}>Add an idea</Button>
                <Button size="sm" onClick={() => addSlot.mutate({ planId: plan.id })}>Add an empty slot</Button>
                <span className="flex-1" />
                <Button size="sm" variant="primary" onClick={() => setEditing(false)}>Done</Button>
              </>
            ) : (
              <Button size="sm" onClick={() => setEditing(true)}>Edit plan</Button>
            )}
          </div>
        )}
      </Section>

      <PlanBriefs db={data} plan={plan} />
      <PlanPrep db={data} plan={plan} />
      <PlanHabits db={data} />

      <Sheet open={picking} onClose={() => setPicking(false)} title="Add an idea">
        {candidates.length === 0 ? <EmptyState>Every idea is already in a plan, posted or skipped.</EmptyState> : (
          <ListGroup>
            {candidates.map((i) => (
              <div key={i.id} className="flex items-center gap-3">
                <div className="flex min-w-0 flex-1 flex-col"><Text variant="small">{i.title}</Text><Text variant="caption" tone="muted">{FORMAT_NAMES[i.format]}</Text></div>
                <Button size="sm" onClick={() => { addIdea.mutate(i.id, { onError }); setPicking(false); }}>Add</Button>
              </div>
            ))}
          </ListGroup>
        )}
      </Sheet>
    </div>
  );
}
