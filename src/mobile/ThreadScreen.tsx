import { ChevronLeft } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation, useParams } from 'react-router';
import { threadContext, threadTitle } from '../domain/phone';
import { useDb, useThread } from '../hooks/useDb';
import { useSimulatedVoice } from '../hooks/useSimulatedVoice';
import { ThreadView } from '../shell/agent/ThreadView';
import { LinkButton, LoadError, Skeleton, Text } from '../ui';

/** One thread at full screen: the Mac's agent panel, with a link to the idea or piece it's about. */
export function ThreadScreen() {
  const thread = useParams().thread ?? 'board';
  const { hash } = useLocation();
  const db = useDb();
  const messages = useThread(thread);
  const voice = useSimulatedVoice('chat');
  const ready = !!db.data && !!messages.data;

  // `#<messageId>` (from Today or Waiting on you) scrolls to that message once it's shown. This runs after
  // ThreadView's own scroll to the end, since a parent's effects run after its children's.
  useEffect(() => {
    if (ready && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }, [ready, hash]);

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={5} label="Loading" />;
  const [kind, id] = thread.split(':');
  const open = kind === 'idea' && id && db.data.ideas[id] ? { to: `/m/ideas/${id}`, label: 'Open idea' }
    : kind === 'piece' && id && db.data.pieces[id] ? { to: `/m/pieces/${id}`, label: 'Open piece' } : undefined;

  return (
    <div className="flex h-full flex-col gap-2">
      <div><LinkButton to="/m/agent" variant="ghost" size="lg" icon={ChevronLeft}>Agent</LinkButton></div>
      <div className="flex items-center justify-between gap-2">
        <Text as="h1" variant="section">{threadTitle(db.data, thread)}</Text>
        {open && <LinkButton to={open.to} size="lg">{open.label}</LinkButton>}
      </div>
      {/* Bleeds to the shell's edges, so the conversation scrolls on its own and the composer sits at the bottom. */}
      <div className="-mx-4 -mb-4 flex min-h-0 flex-1 flex-col">
        <ThreadView thread={thread} context={threadContext(db.data, thread)} voice={voice} />
      </div>
    </div>
  );
}
