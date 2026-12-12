import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { PLATFORM_NAMES } from '../../domain/board';
import { availableHours } from '../../domain/capacity';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { planHours } from '../../domain/planner';
import type { AgentChange, Db, Plan } from '../../domain/types';
import { useAddPlanSlot, useApprovePlan, useUndoChange } from '../../hooks/useDb';
import { useStoredFlag } from '../../hooks/useStoredFlag';
import { AgentCaret, Banner, Button, CapacityMeter, Chip, FormatIcon, LinkButton, Panel, Table, Td, Text, Th, Tr } from '../../ui';
import { PlanEditTable } from './PlanEditTable';

/**
 * The draft plan, above the composer. Approving it is the only way work reaches the
 * board. After approval it says what was queued, with Undo.
 */
export function PlanTray({ db, plan, queued, onPickFromInbox, onDismiss }: {
  db: Db;
  plan: Plan;
  queued?: AgentChange;
  onPickFromInbox: () => void;
  onDismiss: () => void;
}) {
  // Short windows start with the tray as one line, so the conversation stays visible.
  const [open, setOpen] = useStoredFlag('cde.ideas.tray', window.innerHeight >= 820);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const approve = useApprovePlan();
  const undo = useUndoChange();
  const addSlot = useAddPlanSlot();
  const posts = (planId: string) => Object.values(db.outputs).filter((o) => db.pieces[o.pieceId]?.planId === planId).length;

  if (queued) {
    const pieces = Object.values(db.pieces).filter((p) => p.planId === plan.id).length;
    return (
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <AgentCaret />
          <div className="flex flex-col">
            <Text as="span" variant="card">{pieces} pieces queued, {posts(plan.id)} posts.</Text>
            <Text as="span" variant="caption" tone="muted" mono>{queued.tool} · {queued.detail}</Text>
          </div>
          <span className="flex-1" />
          <Button size="sm" onClick={() => undo.mutate(queued.id, { onError: (e) => setError(e.message) })}>Undo</Button>
          <LinkButton size="sm" variant="primary" to="/board">See them on the board</LinkButton>
          <Button size="sm" variant="ghost" onClick={onDismiss}>Dismiss</Button>
        </div>
        {error && <div className="mt-3"><Banner>{error}</Banner></div>}
      </Panel>
    );
  }

  const planned = planHours(plan);
  const available = availableHours(plan.weekStart, db);
  return (
    <Panel>
      <section aria-label="Plan" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="ghost" icon={open ? ChevronDown : ChevronUp} aria-expanded={open} aria-label={open ? 'Collapse the plan' : 'Expand the plan'} onClick={() => setOpen(!open)} />
          <div className="flex items-baseline gap-2">
            <Text as="h2" variant="card">Plan · week of {fmtDay(plan.weekStart, true)}</Text>
            <Text as="span" variant="caption" tone="muted" mono>v{plan.version}</Text>
          </div>
          <span className="flex-1" />
          <CapacityMeter planned={planned} available={available} />
          {!open && (
            <Button size="sm" variant="primary" disabled={approve.isPending || plan.slots.length === 0} onClick={() => approve.mutate(plan.id, { onError: (e) => setError(e.message) })}>
              Approve and queue {plan.slots.length}
            </Button>
          )}
        </div>

        {open && (
          <>
            <div className="max-h-52 overflow-auto">
              {editing ? (
                <PlanEditTable db={db} plan={plan} />
              ) : (
                <Table label="Plan" head={<><Th>Date</Th><Th>Format</Th><Th>Title</Th><Th>Platforms</Th><Th>Hours</Th></>}>
                  {[...plan.slots].sort((a, b) => a.publishDate.localeCompare(b.publishDate)).map((s) => (
                    <Tr key={s.id}>
                      <Td mono>{fmtDay(s.publishDate, s.publishDate.slice(0, 7) !== plan.weekStart.slice(0, 7))}</Td>
                      <Td><span className="flex items-center gap-1.5 whitespace-nowrap"><FormatIcon format={s.format} /><Text as="span" variant="small">{FORMAT_NAMES[s.format]}</Text></span></Td>
                      <Td><Text as="span" variant="small">{s.title || 'Untitled'}</Text></Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {s.platforms.map((p) => <Chip key={p}>{PLATFORM_NAMES[p]}</Chip>)}
                          {s.extraOutputs?.map((x) => <Chip key={x.label}>{x.label}</Chip>)}
                        </div>
                      </Td>
                      <Td mono>{s.hoursThisWeek} h</Td>
                    </Tr>
                  ))}
                </Table>
              )}
            </div>
            {plan.notes.length > 0 && (
              <p className="line-clamp-2 text-caption text-ink-3" title={plan.notes.join(' ')}>{plan.notes.join(' ')}</p>
            )}
            {error && <Banner>{error}</Banner>}
            <div className="flex flex-wrap items-center gap-2">
              {editing ? (
                <>
                  <Button size="sm" onClick={onPickFromInbox}>Add an idea from your inbox</Button>
                  <Button size="sm" onClick={() => addSlot.mutate({ planId: plan.id })}>Add an empty slot</Button>
                  <span className="flex-1" />
                  <Button size="sm" variant="primary" onClick={() => setEditing(false)}>Done</Button>
                </>
              ) : (
                <>
                  <Button size="sm" onClick={() => setEditing(true)}>Edit plan</Button>
                  <span className="flex-1" />
                  <Button
                    variant="primary"
                    disabled={approve.isPending || plan.slots.length === 0}
                    onClick={() => {
                      setError(undefined);
                      approve.mutate(plan.id, { onError: (e) => setError(e.message) });
                    }}
                  >
                    Approve and queue {plan.slots.length}
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </Panel>
  );
}
