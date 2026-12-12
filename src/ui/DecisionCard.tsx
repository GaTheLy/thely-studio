import type { ReactNode } from 'react';

/** A set of DecisionCards: one choice, arrow keys move between them. */
export function DecisionGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-small font-medium text-ink">{legend}</legend>
      {children}
    </fieldset>
  );
}

/** A radio card: what happens, and what it costs. */
export function DecisionCard({
  name,
  value,
  checked,
  onChange,
  title,
  consequence,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: string;
  consequence: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-card bg-surface p-4 shadow-card has-checked:shadow-selected has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="mt-0.5 size-4 accent-ink focus-visible:outline-none"
      />
      <span className="flex flex-col gap-0.5">
        <span className="text-card text-ink">{title}</span>
        <span className="text-small text-ink-2">{consequence}</span>
      </span>
    </label>
  );
}
