import { GripVertical, Trash2 } from 'lucide-react';
import { addDays, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import type { Db, Plan } from '../../domain/types';
import { useReorderPlanSlots, useRemovePlanSlot, useUpdatePlanSlot } from '../../hooks/useDb';
import { Button, Input, isCdeDrag, readDrag, Select, startDrag, Table, Td, Th, Tr } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/** Every part of the draft is editable by hand: order, date, format, title, hours. */
export function PlanEditTable({ db, plan }: { db: Db; plan: Plan }) {
  const update = useUpdatePlanSlot();
  const remove = useRemovePlanSlot();
  const reorder = useReorderPlanSlots();
  const ids = plan.slots.map((s) => s.id);
  const dates = Array.from({ length: 21 }, (_, i) => addDays(plan.weekStart, i));
  const set = (slotId: string, patch: Parameters<typeof update.mutate>[0]['patch']) => update.mutate({ planId: plan.id, slotId, patch });
  const moveTo = (id: string, to: number) => {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
    reorder.mutate({ planId: plan.id, ids: rest });
  };

  return (
    <Table label="Edit plan" head={<><Th><span className="sr-only">Order</span></Th><Th>Date</Th><Th>Format</Th><Th>Title</Th><Th>Hours</Th><Th><span className="sr-only">Remove</span></Th></>}>
      {plan.slots.map((s, i) => (
        <Tr
          key={s.id}
          onDragOver={(e) => isCdeDrag(e) && e.preventDefault()}
          onDrop={(e) => {
            const item = readDrag(e);
            if (item?.kind === 'slot' && item.id !== s.id) moveTo(item.id, i);
          }}
        >
          <Td>
            <span draggable onDragStart={(e) => startDrag(e, { kind: 'slot', id: s.id })} className="inline-flex cursor-grab">
              <Button
                size="sm"
                variant="ghost"
                icon={GripVertical}
                aria-label={`Move "${s.title || 'untitled'}". Drag, or press Alt with up or down.`}
                onKeyDown={(e) => {
                  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                  e.preventDefault();
                  moveTo(s.id, i + (e.key === 'ArrowUp' ? -1 : 1));
                }}
              />
            </span>
          </Td>
          <Td>
            <Select aria-label="Date" value={s.publishDate} onChange={(e) => set(s.id, { publishDate: e.target.value })}>
              {dates.map((d) => <option key={d} value={d}>{fmtDay(d, true)}{db.settings.daysOff.includes(d) ? ' · day off' : ''}</option>)}
            </Select>
          </Td>
          <Td>
            <Select aria-label="Format" value={s.format} onChange={(e) => set(s.id, { format: e.target.value as Format })}>
              {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
            </Select>
          </Td>
          <Td>
            <Input key={`${s.id}-${s.title}`} aria-label="Title" defaultValue={s.title} placeholder="Untitled" onBlur={(e) => e.target.value !== s.title && set(s.id, { title: e.target.value })} />
          </Td>
          <Td>
            <div className="w-16">
              <Input
                key={`${s.id}-${s.hoursThisWeek}`}
                aria-label="Hours this week"
                type="number"
                min={0}
                step={0.5}
                defaultValue={s.hoursThisWeek}
                onBlur={(e) => {
                  const h = Number(e.target.value);
                  if (Number.isFinite(h) && h >= 0 && h !== s.hoursThisWeek) set(s.id, { hoursThisWeek: h });
                }}
              />
            </div>
          </Td>
          <Td>
            <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove "${s.title || 'untitled'}"`} onClick={() => remove.mutate({ planId: plan.id, slotId: s.id })} />
          </Td>
        </Tr>
      ))}
    </Table>
  );
}
