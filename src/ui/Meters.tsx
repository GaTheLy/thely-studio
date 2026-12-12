import { capacityLabel } from '../domain/capacity';

const pct = (value: number, max: number) => `${Math.min(100, max > 0 ? (value / max) * 100 : 100)}%`;

/** "11 h planned · 12 h available". The bar turns accent only when over. */
export function CapacityMeter({ planned, available }: { planned: number; available: number }) {
  const { label, over } = capacityLabel(planned, available);
  return (
    <div className="flex items-center gap-2">
      <div
        role="meter"
        aria-label="Weekly capacity"
        aria-valuemin={0}
        aria-valuemax={available}
        aria-valuenow={planned}
        aria-valuetext={label}
        className="h-1 w-20 overflow-hidden rounded-full bg-hover"
      >
        <div className={`h-full rounded-full ${over ? 'bg-accent' : 'bg-ink'}`} style={{ width: pct(planned, available) }} />
      </div>
      <span className="font-mono text-caption text-ink-2">{label}</span>
    </div>
  );
}

/** A 4 px bar. `value` is 0 to 1. */
export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className="h-1 w-full overflow-hidden rounded-full bg-hover"
    >
      <div className="h-full rounded-full bg-ink" style={{ width: pct(value, 1) }} />
    </div>
  );
}
