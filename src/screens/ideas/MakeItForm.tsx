import { PLATFORM_NAMES, STAGE_NAMES } from '../../domain/board';
import { addDays, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { defaultPlatforms, FORMAT_PLATFORMS } from '../../domain/ideas';
import type { Db, ISODate, Piece } from '../../domain/types';
import { Button, Checkbox, DateField, FormatIcon, Text } from '../../ui';
import type { MakeItPick, MakeItRow } from './useMakeItDraft';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/**
 * The fields of Make it: which formats, where each goes, and when. Dates come from the planner
 * and can be changed; each week touched shows its load, and a full week or a date too soon for
 * the work says so and offers the next date that fits or a short.
 */
export function MakeItForm({ db, made, value, rows, today, onChange }: {
  db: Db;
  /** Pieces already made from this idea, shown against their format. */
  made: Piece[];
  value: MakeItPick[];
  rows: MakeItRow[];
  today: ISODate;
  onChange: (v: MakeItPick[]) => void;
}) {
  const set = (format: Format, patch: Partial<MakeItPick> | null) =>
    onChange(patch === null ? value.filter((p) => p.format !== format) : value.map((p) => (p.format === format ? { ...p, ...patch } : p)));
  const tick = (format: Format) =>
    value.some((p) => p.format === format) ? set(format, null) : onChange([...value, { format, platforms: defaultPlatforms(db, format) }]);

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="pb-2"><Text as="span" variant="small">What to make</Text></legend>
      {FORMATS.map((format) => {
        const row = rows.find((r) => r.format === format);
        const already = made.filter((p) => p.format === format);
        return (
          <div key={format} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Checkbox label={<span className="inline-flex items-center gap-2"><FormatIcon format={format} /><Text as="span" variant="small">{FORMAT_NAMES[format]}</Text></span>} checked={Boolean(row)} onChange={() => tick(format)} />
              {already.length > 0 && <Text as="span" variant="caption" tone="muted">Made · {already.map((p) => STAGE_NAMES[p.stage]).join(', ')}</Text>}
            </div>
            {row && <FormatRow db={db} row={row} today={today} canBeShort={!value.some((p) => p.format === 'short')} onChange={(patch) => set(format, patch)} />}
          </div>
        );
      })}
    </fieldset>
  );
}

function FormatRow({ db, row, today, canBeShort, onChange }: { db: Db; row: MakeItRow; today: ISODate; canBeShort: boolean; onChange: (patch: Partial<MakeItPick>) => void }) {
  const { placement, check } = row;
  return (
    <div className="flex flex-col gap-3 pl-6">
      <div className="flex flex-wrap gap-x-4 gap-y-2" role="group" aria-label={`Where the ${FORMAT_NAMES[row.format].toLowerCase()} goes`}>
        {FORMAT_PLATFORMS[row.format].map((p) => (
          <Checkbox key={p} label={PLATFORM_NAMES[p]} checked={row.platforms.includes(p)} onChange={() => onChange({ platforms: row.platforms.includes(p) ? row.platforms.filter((x) => x !== p) : [...row.platforms, p] })} />
        ))}
      </div>
      {row.platforms.length === 0 && <Text variant="caption" tone="muted">Pick at least one place for it to go.</Text>}
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-44">
          <DateField label={`Publish date for the ${FORMAT_NAMES[row.format].toLowerCase()}`} value={placement.publishDate} min={addDays(today, 1)} onCommit={(publishDate) => onChange({ publishDate })} />
        </div>
        {/* One line for each week its work or post lands in. */}
        <div className="flex flex-col gap-1">
          {check.weeks.map((w) => (
            <Text key={w.weekStart} variant="caption" tone="muted">
              Week of <Text as="span" variant="caption" tone="muted" mono>{fmtDay(w.weekStart, true)}</Text>: <Text as="span" variant="caption" tone="muted" mono>{w.load} h of your {w.weekly} h</Text> with this
            </Text>
          ))}
        </div>
      </div>
      {placement.dayOff && <Text variant="caption" tone="muted"><Text as="span" variant="caption" tone="muted" mono>{fmtDay(placement.publishDate)}</Text> is a day off.</Text>}
      {!check.ok && (
        <div className="flex flex-col gap-2">
          {check.noTime && <Text variant="small">{check.noTime}</Text>}
          {check.weeks.filter((w) => w.load > w.weekly).map((w) => (
            <Text key={w.weekStart} variant="small">The week of <Text as="span" variant="small" mono>{fmtDay(w.weekStart, true)}</Text> runs <Text as="span" variant="small" mono>{w.load - w.weekly} h</Text> over.</Text>
          ))}
          <div className="flex flex-wrap gap-2">
            {check.options.filter((o) => o.id === 'date' || (o.id === 'smaller' && canBeShort)).map((o) => (
              <Button key={o.id} size="sm" onClick={() => onChange(o.id === 'smaller' ? { format: 'short', platforms: defaultPlatforms(db, 'short'), publishDate: o.placement.publishDate } : { publishDate: o.placement.publishDate })}>
                {o.title}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
