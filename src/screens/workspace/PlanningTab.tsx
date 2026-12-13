import { fmtDay } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import { useUpdateSettings } from '../../hooks/useDb';
import { Field, Input, Section, Text } from '../../ui';
import { DurationsTable } from './DurationsTable';
import { TagEditor } from './TagEditor';

/** What the planner works with: weekly hours, days off, how long things take, reading speed. */
export function PlanningTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  return (
    <div className="flex max-w-ideas flex-col gap-10">
      <Section title="Your week">
        <div className="w-40">
          <Field label="Hours a week" hint="The planner never fills more than this unless you say so.">
            <Input key={settings.weeklyHours} inputMode="numeric" defaultValue={settings.weeklyHours} onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n !== settings.weeklyHours) update.mutate({ weeklyHours: n }); }} />
          </Field>
        </div>
        <div className="flex flex-col gap-2">
          <Text variant="small">Days off</Text>
          <TagEditor type="date" items={settings.daysOff} label="Add a day off" addLabel="Add days off" show={(d) => fmtDay(d, true)} onChange={(daysOff) => update.mutate({ daysOff })} />
        </div>
      </Section>

      <Section title="How long things take">
        <Text variant="small" tone="muted">The planner uses these to place shoot and edit days. Times based on your pieces adjust as you make more.</Text>
        <DurationsTable durations={settings.durations} onChange={(durations) => update.mutate({ durations })} />
      </Section>

      <Section title="Reading speed">
        <div className="w-40">
          <Field label="Words per second" hint="Estimated script times use this.">
            <Input key={settings.readingWordsPerSecond} inputMode="decimal" defaultValue={settings.readingWordsPerSecond} onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n !== settings.readingWordsPerSecond) update.mutate({ readingWordsPerSecond: n }); }} />
          </Field>
        </div>
      </Section>
    </div>
  );
}
