import type { ReactNode } from 'react';

/** One plain sentence about what will appear and when. No illustration. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-card p-6 shadow-ring">
      <p className="text-body text-ink-2">{children}</p>
      {action}
    </div>
  );
}
