import type { ReactNode } from 'react';
import { Markdown } from './markdown';

/** One chat message. The user's sit in a `raised` bubble on the right; the agent's are formatted text, with receipts under them. */
export function Message({ role, children, after }: { role: 'user' | 'agent'; children: ReactNode; after?: ReactNode }) {
  if (role === 'user') {
    return <div className="ml-10 self-end rounded-card bg-raised px-4 py-3 text-body whitespace-pre-wrap text-ink">{children}</div>;
  }
  return (
    <div className="flex flex-col gap-3">
      {typeof children === 'string' ? <Markdown text={children} /> : <p className="text-body whitespace-pre-wrap text-ink">{children}</p>}
      {after}
    </div>
  );
}

/** "Today, 16:42" above a run of messages. */
export function MessageTime({ children }: { children: string }) {
  return <p className="text-center font-mono text-caption text-ink-3">{children}</p>;
}
