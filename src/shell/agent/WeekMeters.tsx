import { fmtDay } from '../../domain/dates';
import type { WeekLoad } from '../../domain/types';
import { CapacityMeter, Text } from '../../ui';

/** A meter for each week the agent's suggestion puts hours in: the week's whole load against the weekly hours. */
export function WeekMeters({ weeks }: { weeks: WeekLoad[] }) {
  return (
    <div className="flex flex-col gap-2">
      {weeks.map((w) => (
        <div key={w.weekStart} className="flex flex-col gap-1">
          <Text variant="caption" tone="muted">Week of <Text as="span" variant="caption" tone="muted" mono>{fmtDay(w.weekStart, true)}</Text></Text>
          <CapacityMeter planned={w.load} available={w.weekly} preview />
        </div>
      ))}
    </div>
  );
}
