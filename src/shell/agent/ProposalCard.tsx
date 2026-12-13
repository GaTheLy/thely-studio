import type { ProposalRowPatch } from '../../api/types';
import { PLATFORM_NAMES } from '../../domain/board';
import { addDays, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { hoursByWeek, weekLoads } from '../../domain/placement';
import type { ChatChoice, Db, ID, ISODate, ProposalRow, WeekLoad } from '../../domain/types';
import { useToday } from '../../hooks/useDb';
import { useUpdateProposalRow } from '../../hooks/useIdeas';
import { Button, Card, Checkbox, DateField, Select, Text } from '../../ui';
import { WeekMeters } from './WeekMeters';

type Proposal = Extract<ChatChoice, { kind: 'proposal' }>;
const FORMATS = Object.keys(FORMAT_NAMES) as Format[];
const pieces = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

/**
 * The proposal card wired to the mock: row changes are the user's own writes. The loads are
 * worked out again from the rows as they are now, so a changed date shows every week it lands in.
 */
export function ProposalCard({ thread, messageId, db, ...props }: { thread: string; messageId: ID; db: Db } & Omit<Parameters<typeof ProposalCardView>[0], 'onRowChange' | 'saving' | 'today' | 'weeks' | 'hours'>) {
  const update = useUpdateProposalRow(thread);
  const rows = props.choice.rows;
  const hours = Object.fromEntries(rows.map((r) => [r.id, [...hoursByWeek(r, db).values()].reduce((a, b) => a + b, 0)]));
  return (
    <ProposalCardView
      {...props}
      weeks={weekLoads(rows.filter((r) => r.ticked), db)}
      hours={hours}
      today={useToday()}
      saving={update.isPending}
      onRowChange={(rowId, patch) => update.mutate({ messageId, rowId, patch })}
    />
  );
}

/**
 * The agent's suggestion of pieces to make: the user unticks, changes a date or a format, then
 * makes them. Nothing changes until Make. A meter for each week the ticked rows put hours in,
 * counting that week's existing work too.
 */
export function ProposalCardView({ choice, weeks, hours, today, busy, saving, onRowChange, onChoose }: {
  choice: Proposal;
  weeks: WeekLoad[];
  /** Each row's hours, by row id. */
  hours: Record<ID, number>;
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
  const change = (row: ProposalRow, patch: ProposalRowPatch) => onRowChange(row.id, patch);

  return (
    <Card>
      <div className="flex flex-col gap-4">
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
                  <Text as="span" variant="caption" tone="muted" mono>{hours[r.id] ?? r.hoursThisWeek} h</Text> · {r.platforms.map((p) => PLATFORM_NAMES[p]).join(', ')}
                  {r.dayOff && <> · <Text as="span" variant="caption" tone="muted" mono>{fmtDay(r.publishDate)}</Text> is a day off</>}
                  {r.tooSoon && <> · not enough days before it for all the work</>}
                </Text>
              </div>
            </li>
          ))}
        </ul>
        <WeekMeters weeks={weeks} />
        <div className="flex gap-2">
          <Button variant="primary" disabled={busy || saving || ticked.length === 0} onClick={() => onChoose('make')}>{saving ? 'Saving…' : `Make ${ticked.length}`}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => onChoose('dismissed')}>Not now</Button>
        </div>
      </div>
    </Card>
  );
}
