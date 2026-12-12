import type { ReactNode } from 'react';
import type { FormatFamily } from '../domain/format';
import { FormatDot } from './Format';

/** Platform or output label. */
export function Chip({ children, family }: { children: ReactNode; family?: FormatFamily }) {
  return (
    <span className="inline-flex h-5 items-center gap-1.5 rounded-chip bg-raised px-2 text-caption text-ink-2">
      {family && <FormatDot family={family} />}
      {children}
    </span>
  );
}
