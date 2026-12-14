import type { ElementType, ReactNode } from 'react';

const VARIANT = {
  page: 'text-page',
  section: 'text-section',
  card: 'text-card',
  body: 'text-body',
  reading: 'text-reading',
  'reading-lg': 'text-reading-lg',
  small: 'text-small',
  caption: 'text-caption',
  micro: 'text-micro',
} as const;

const TONE = { default: 'text-ink', secondary: 'text-ink-2', muted: 'text-ink-3', faint: 'text-ink-4' } as const;

export interface TextProps {
  variant?: keyof typeof VARIANT;
  tone?: keyof typeof TONE;
  /** Geist Mono with tabular numbers: times, dates, counts, tool names. */
  mono?: boolean;
  as?: ElementType;
  children: ReactNode;
}

/** All text in screens goes through this, so type and colour stay on the scale. */
export function Text({ variant = 'body', tone = 'default', mono, as: As = 'p', children }: TextProps) {
  return <As className={`${VARIANT[variant]} ${TONE[tone]} ${mono ? 'font-mono' : ''}`}>{children}</As>;
}

/** Page title, with an optional mono count beside it ("15 pieces · 30 posts"), a subtitle under it, and actions on the right. */
export function PageHeader({ title, meta, subtitle, actions, back }: { title: ReactNode; meta?: string; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        {back}
        <div className="flex items-baseline gap-3">
          <Text as="h1" variant="page">{title}</Text>
          {meta && <span className="font-mono text-body whitespace-nowrap text-ink-3">{meta}</span>}
        </div>
        {subtitle && <Text variant="small" tone="muted">{subtitle}</Text>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <Text as="h2" variant="section">{title}</Text>
      {children}
    </section>
  );
}
