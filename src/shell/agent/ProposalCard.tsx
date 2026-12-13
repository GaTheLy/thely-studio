import type { ProposalRowPatch } from '../../api/types';
import { PLATFORM_NAMES } from '../../domain/board';
import { addDays, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import type { ChatChoice, ID, ISODate, ProposalRow } from '../../domain/types';
import { useToday, useUpdateProposalRow } from '../../hooks/useDb';
import { Button, CapacityMeter, Checkbox, DateField, Select, Text } from '../../ui';

type Proposal = Extract<ChatChoice, { kind: 'proposal' }>;
const FORMATS = Object.keys(FORMAT_NAMES) as Format[];
const pieces = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

/** The proposal card wired to the mock: row changes are the user's own writes. */
export function ProposalCard({ thread, messageId, ...props }: { thread: string; messageId: ID } & Omit<Parameters<typeof ProposalCardView>[0], 'onRowChange' | 'saving' | 'today'>) {
  const update = useUpdateProposalRow(thread);
  return <ProposalCardView {...props} today={useToday()} saving={update.isPending} onRowChange={(rowId, patch) => update.mutate({ messageId, rowId, patch })} />;
}

/**
 * The agent's suggestion of pieces to make: the user unticks, changes a date or a format, then
 * makes them. Nothing changes until Make. The meter counts the week's existing work too.
 */
export function ProposalCardView({ choice, weeklyHours, today, busy, saving, onRowChange, onChoose }: {
  choice: Proposal;
  weeklyHours: number;
  today: ISODate;
  busy: boolean;
  /** A row change is being saved: Make waits for it, so the new date is the one made. */
  saving: boolean;
  onRowChange: (rowId: ID, patch: ProposalRowPatch) => void;
  onChoose: (optionId: 'make' | 'dismissed') => void;
}) {
  if (choice.resolved) {
    const line = choice.resolved === 'made' ? `Made ${pieces(choice.made ?? choice.rows.filter((r) => r.ticked).length)}.` : choice.made === 0 ? 'Nothing was made.' : 'Not now.';
    return <Text variant="small" tone="muted">{line}</Text>;
  }
  const ticked = choice.rows.filter((r) => r.ticked);
  const hours = ticked.reduce((s, r) => s + r.hoursThisWeek, 0);
  const committed = weeklyHours - choice.available;
  const change = (row: ProposalRow, patch: ProposalRowPatch) => onRowChange(row.id, patch);

  return (
    <div className="flex flex-col gap-4 rounded-card bg-surface p-4 shadow-card">
      <div className="flex flex-col gap-1">
        <Text variant="small">Week of <Text as="span" variant="small" mono>{fmtDay(choice.weekStart, true)}</Text></Text>
        {choice.notes.map((n) => <Text key={n} variant="caption" tone="muted">{n}</Text>)}
      </div>
      <ul className="flex flex-col gap-4">
        {choice.rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2">
            <Checkbox label={<Text as="span" variant="small" tone={r.ticked ? 'default' : 'muted'}>{r.title}</Text>} checked={r.ticked} disabled={busy} onChange={() => change(r, { ticked: !r.ticked })} />
            <div className="flex items-center gap-2 pl-6">
              <div className="w-32 shrink-0">
                <Select aria-label={`Format for ${r.title}`} value={r.format} disabled={busy} onChange={(e) => change(r, { format: e.target.value as Format })}>
                  {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
                </Select>
              </div>
              <div className="min-w-0 flex-1">
                <DateField label={`Publish date for ${r.title}`} value={r.publishDate} min={addDays(today, 1)} disabled={busy} onCommit={(publishDate) => change(r, { publishDate })} />
              </div>
            </div>
            <div className="pl-6">
              <Text variant="caption" tone="muted">
                <Text as="span" variant="caption" tone="muted" mono>{r.hoursThisWeek} h</Text> · {r.platforms.map((p) => PLATFORM_NAMES[p]).join(', ')}
                {r.dayOff && <> · <Text as="span" variant="caption" tone="muted" mono>{fmtDay(r.publishDate)}</Text> is a day off</>}
              </Text>
            </div>
          </li>
        ))}
      </ul>
      <CapacityMeter planned={committed + hours} available={weeklyHours} preview />
      <div className="flex gap-2">
        <Button variant="primary" disabled={busy || saving || ticked.length === 0} onClick={() => onChoose('make')}>{saving ? 'Saving…' : `Make ${ticked.length}`}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => onChoose('dismissed')}>Not now</Button>
      </div>
    </div>
  );
}
