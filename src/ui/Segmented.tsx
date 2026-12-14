export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

/** A small set of mutually exclusive views, e.g. script style. `size="lg"` is the phone's 44 px tap target. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
}: {
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'md' | 'lg';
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
            className={`${size === 'lg' ? 'h-11 shrink-0' : 'h-7'} rounded-chip px-3 text-small ${pressed ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink'}`}
          >
            {o.label}
            {o.count !== undefined && <span className="ml-1.5 font-mono text-micro text-ink-3">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
