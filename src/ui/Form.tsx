import { ChevronDown } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

const CONTROL =
  'w-full rounded-control bg-surface text-body text-ink shadow-ring-strong transition-shadow placeholder:text-ink-4 focus:outline-none focus:ring-1 focus:ring-ink-3 disabled:bg-raised disabled:text-ink-4';

/** A label wrapping its control (implicit association), with an optional hint. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-small font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-caption text-ink-3">{hint}</span>}
    </label>
  );
}

type NoClass<T> = Omit<T, 'className'>;

export function Input(props: NoClass<InputHTMLAttributes<HTMLInputElement>>) {
  return <input type="text" className={`h-9 px-3 touch:min-h-touch ${CONTROL}`} {...props} />;
}

export function Textarea(props: NoClass<TextareaHTMLAttributes<HTMLTextAreaElement>>) {
  return <textarea rows={4} className={`resize-y px-3 py-2 ${CONTROL}`} {...props} />;
}

export function Select({ children, ...props }: NoClass<SelectHTMLAttributes<HTMLSelectElement>>) {
  return (
    <span className="relative flex">
      <select className={`h-9 appearance-none pr-8 pl-3 touch:min-h-touch ${CONTROL}`} {...props}>
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute top-2.5 right-3 text-ink-3 touch:top-1/2 touch:-translate-y-1/2" aria-hidden />
    </span>
  );
}

type CheckProps = NoClass<Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>> & { label: ReactNode };

export function Checkbox({ label, ...props }: CheckProps) {
  return (
    <label className="inline-flex items-center gap-2 text-body text-ink has-disabled:text-ink-4 touch:min-h-touch touch:min-w-touch">
      <input type="checkbox" className="size-4 accent-ink" {...props} />
      {label}
    </label>
  );
}

export function Radio({ label, ...props }: CheckProps) {
  return (
    <label className="inline-flex items-center gap-2 text-body text-ink has-disabled:text-ink-4 touch:min-h-touch touch:min-w-touch">
      <input type="radio" className="size-4 accent-ink" {...props} />
      {label}
    </label>
  );
}

/** A switch. Native checkbox underneath, so Space toggles it. */
export function Toggle({ label, ...props }: CheckProps) {
  return (
    <label className="inline-flex items-center gap-2 text-body text-ink has-disabled:text-ink-4 touch:min-h-touch touch:min-w-touch">
      <span className="relative inline-flex">
        <input type="checkbox" role="switch" className="peer sr-only" {...props} />
        <span className="h-5 w-8 rounded-full bg-hover shadow-ring-strong transition-colors peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:opacity-50" />
        <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-surface shadow-ring transition-transform peer-checked:translate-x-3" />
      </span>
      {label}
    </label>
  );
}
