import { fmtDay } from '../../domain/dates';
import type { Settings } from '../../domain/types';
import { useUpdateSettings } from '../../hooks/useDb';
import { Field, Input, Section, Text } from '../../ui';
import { FormatsTable } from './FormatsTable';
import { TagEditor } from './TagEditor';

/** How you work: the week the planner fills, and each format (its time, where it goes, how it starts). */
export function PlanningTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  return (
    <div className="flex flex-col gap-10">
      <Section title="Your week">
        <div className="flex flex-wrap items-start gap-6">
          <div className="w-40">
            <Field label="Hours a week" hint="The planner never fills more than this unless you say so.">
              <Input key={settings.weeklyHours} inputMode="numeric" defaultValue={settings.weeklyHours} onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n !== settings.weeklyHours) update.mutate({ weeklyHours: n }); }} />
            </Field>
          </div>
          <div className="w-40">
            <Field label="Reading speed" hint="Words a second, for script times.">
              <Input key={settings.readingWordsPerSecond} inputMode="decimal" defaultValue={settings.readingWordsPerSecond} onBlur={(e) => { const n = Number(e.target.value); if (n > 0 && n !== settings.readingWordsPerSecond) update.mutate({ readingWordsPerSecond: n }); }} />
            </Field>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Text variant="small">Days off</Text>
          <TagEditor type="date" items={settings.daysOff} label="Add a day off" addLabel="Add days off" show={(d) => fmtDay(d, true)} onChange={(daysOff) => update.mutate({ daysOff })} />
        </div>
      </Section>

      <Section title="Formats">
        <Text variant="small" tone="muted">How long each takes you, so the planner can place shoot and edit days, and what a new piece of it starts with. Any piece can still change these.</Text>
        <FormatsTable settings={settings} onChange={(patch) => update.mutate(patch)} />
      </Section>
    </div>
  );
}
