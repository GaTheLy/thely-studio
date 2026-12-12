import type { ReactNode } from 'react';
import { Text } from '../../ui';

/** One labelled row of examples on the kit page. */
export function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Text variant="caption" tone="muted" mono>{label}</Text>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
