import type { ReactNode } from 'react';

/** One chat message. The user's sit in a `raised` bubble; the agent's are plain text, with receipts under them. */
export function Message({ role, children, after }: { role: 'user' | 'agent'; children: ReactNode; after?: ReactNode }) {
  if (role === 'user') {
    return <div className="ml-8 self-end rounded-card bg-raised px-3 py-2 text-body whitespace-pre-wrap text-ink">{children}</div>;
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body whitespace-pre-wrap text-ink">{children}</p>
      {after}
    </div>
  );
}
