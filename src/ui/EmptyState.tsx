import { Button } from './Button';
import type { ReactNode } from 'react';

/** One plain sentence about what will appear and when. No illustration. */
export function EmptyState({ children, action, size = 'md' }: { children: ReactNode; action?: ReactNode; size?: 'md' | 'sm' }) {
  return (
    <div className={`flex flex-col items-start gap-3 rounded-card shadow-ring ${size === 'sm' ? 'px-4 py-3' : 'p-6'}`}>
      <p className={size === 'sm' ? 'text-small text-ink-3' : 'text-body text-ink-2'}>{children}</p>
      {action}
    </div>
  );
}

/** A screen whose data didn't load: says so, with Reload. */
export function LoadError() {
  return (
    <EmptyState action={<Button variant="primary" onClick={() => location.reload()}>Reload</Button>}>
      Couldn't load this. Reload to try again.
    </EmptyState>
  );
}
