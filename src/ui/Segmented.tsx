export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** A small set of mutually exclusive views, e.g. script style. 44 px tall on the phone. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-control bg-sunken p-0.5">
      {options.map((o) => {
        const pressed = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(o.value)}
            className={`h-7 rounded-chip px-3 text-small transition-colors touch:min-h-touch touch:min-w-touch touch:shrink-0 ${pressed ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink'}`}
          >
            {o.label}
            {o.count !== undefined && <span className="ml-1.5 font-mono text-micro text-ink-3">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
