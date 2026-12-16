import { Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { NavLink } from 'react-router';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  /** Set for tabs that are pages (piece tabs, workspace tabs). */
  to?: string;
  /** A page tab that isn't open yet; the reason shows on hover and to screen readers. */
  locked?: string;
}

const INDICATOR_SPRING = { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.6 };

const tabClass = (current: boolean) =>
  `relative -mb-px flex h-10 items-center justify-center gap-1.5 text-body transition-colors duration-150 touch:min-h-touch touch:min-w-touch touch:px-2 touch:shrink-0 touch:whitespace-nowrap ${
    current ? 'text-ink' : 'text-ink-2 hover:text-ink'
  }`;

function Label({ item }: { item: TabItem }) {
  return (
    <>
      {item.label}
      {item.count !== undefined && <span className="font-mono text-caption text-ink-3">{item.count}</span>}
    </>
  );
}

/**
 * Underline tabs with a sliding spring active indicator.
 * With `to` on every item they are links (nav, one Tab stop each).
 * Otherwise they are an ARIA tablist: one Tab stop, arrows move between tabs.
 */
export function Tabs({
  label,
  items,
  value,
  onChange,
  panel,
}: {
  label: string;
  items: TabItem[];
  value?: string;
  onChange?: (id: string) => void;
  /** The id of the `TabPanel` these tabs switch, so screen readers can tie them together. */
  panel?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // Stable across route swaps that share the same tab bar (e.g. /ideas <-> /ideas/finds).
  const indicatorId = `tab-underline-${label}`;

  if (items.every((i) => i.to)) {
    return (
      <nav aria-label={label} className="flex gap-6 border-b border-line touch:w-max touch:min-w-full">
        {items.map((item) =>
          item.locked ? (
            <span
              key={item.id}
              aria-disabled="true"
              title={item.locked}
              className="relative -mb-px flex h-10 touch:min-h-touch touch:shrink-0 touch:whitespace-nowrap cursor-not-allowed items-center gap-1.5 text-body text-ink-4"
            >
              <Lock size={12} strokeWidth={2} aria-hidden />
              {item.label}
              <span className="sr-only">, {item.locked}</span>
            </span>
          ) : (
            <NavLink key={item.id} to={item.to ?? ''} end className={({ isActive }) => tabClass(isActive)}>
              {({ isActive }) => (
                <>
                  <Label item={item} />
                  {isActive && (
                    <motion.span
                      layoutId={indicatorId}
                      transition={INDICATOR_SPRING}
                      className="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 bg-ink"
                      aria-hidden="true"
                    />
                  )}
                </>
              )}
            </NavLink>
          ),
        )}
      </nav>
    );
  }

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    let next: number | undefined;
    if (step) next = (index + step + items.length) % items.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = items.length - 1;
    const item = next === undefined ? undefined : items[next];
    if (next === undefined || !item) return;
    e.preventDefault();
    refs.current[next]?.focus();
    onChange?.(item.id);
  };

  return (
    <div role="tablist" aria-label={label} className="flex gap-6 border-b border-line touch:w-max touch:min-w-full">
      {items.map((item, i) => {
        const current = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={panel ? `${panel}-tab-${item.id}` : undefined}
            aria-controls={panel}
            aria-selected={current}
            tabIndex={current ? 0 : -1}
            onClick={() => onChange?.(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={tabClass(current)}
          >
            <Label item={item} />
            {current && (
              <motion.span
                layoutId={indicatorId}
                transition={INDICATOR_SPRING}
                className="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 bg-ink"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The area a row of button `Tabs` switches: give both the same `id` / `panel`. */
export function TabPanel({ id, value, children }: { id: string; value: string; children: ReactNode }) {
  return <div role="tabpanel" id={id} aria-labelledby={`${id}-tab-${value}`} className="flex min-h-0 flex-col gap-6">{children}</div>;
}
