import { Check, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';

export interface Step { id: string; label: string; to?: string }

/**
 * A piece's stages, like a waterfall: done steps ticked, the current one dark, the rest
 * grey. A done step is a button when the piece can go back to it; a step with `to` is a link.
 */
export function StageSteps({ steps, current, onBack, label = 'Stages' }: { steps: Step[]; current: string; onBack?: (id: string) => void; label?: string }) {
  const at = steps.findIndex((s) => s.id === current);
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-1">
      {steps.map((s, i) => {
        const done = i < at;
        const now = i === at;
        const inner = (
          <span className={`inline-flex h-7 items-center gap-1.5 rounded-chip px-2 text-small ${now ? 'bg-raised font-medium text-ink' : done ? 'text-ink-2' : 'text-ink-4'}`}>
            {done ? <Check size={12} strokeWidth={2.25} aria-hidden /> : <span className={`size-1.5 rounded-full ${now ? 'bg-ink' : 'bg-ink-4'}`} aria-hidden />}
            {s.label}
            <span className="sr-only">{done ? ', done' : now ? ', current stage' : ', not yet'}</span>
          </span>
        );
        return (
          <li key={s.id} className="flex items-center gap-1" aria-current={now ? 'step' : undefined}>
            {s.to ? (
              <Link to={s.to} className="rounded-chip hover:bg-hover">{inner}</Link>
            ) : done && onBack ? (
              <button type="button" title={`Back to ${s.label}`} onClick={() => onBack(s.id)} className="rounded-chip hover:bg-hover">{inner}</button>
            ) : inner}
            {i < steps.length - 1 && <ChevronRight size={12} className="text-ink-4" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
