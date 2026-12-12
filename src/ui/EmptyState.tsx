import type { ReactNode } from 'react';

/** One plain sentence about what will appear and when. No illustration. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-card p-6 shadow-ring">
      <p className="text-body text-ink-2">{children}</p>
    </div>
  );
}
