import { RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { fmtDay } from '../../domain/dates';
import type { Db } from '../../domain/types';
import { useBase } from '../../hooks/useBase';
import { useCheckResearch, useClearUnusedFinds, useDeleteFind, useSendMessage } from '../../hooks/useDb';
import { getActiveSessionThread } from '../../shell/agent/activeSession';
import { useToast } from '../../shell/Toasts';
import { Button, EmptyState, LinkButton, ListGroup, Text } from '../../ui';
import { NewIdeaSheet, type NewIdeaInitial } from './NewIdeaSheet';
import { buildRemixPrompt } from './RemixVideoSheet';

/**
 * Every find and research brief. "Make it an idea" opens New idea with the find filled in; "Talk about this" asks the agent.
 * On the phone each row stacks, and Talk about this opens the conversation.
 */
export function FindsList({ db }: { db: Db }) {
  const phone = useBase() === '/m';
  const send = useSendMessage();
  const check = useCheckResearch();
  const deleteFind = useDeleteFind();
  const clearUnused = useClearUnusedFinds();
  const toast = useToast();
  const navigate = useNavigate();
  const [from, setFrom] = useState<NewIdeaInitial>();
  const used = new Set([
    ...Object.values(db.ideas).flatMap((i) => i.findIds),
    ...Object.values(db.pieces).flatMap((p) => p.findIds),
  ]);
  const finds = Object.values(db.finds)
    .filter((f) => !used.has(f.id))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const unusedCount = finds.filter((f) => f.kind === 'find').length;
  const topicCount = Object.keys(db.topics).length;

  const runCheck = () =>
    check.mutate(undefined, {
      onSuccess: (res) => {
        if (res.added === 0 && res.errors.length > 0) {
          toast({ text: `Couldn't reach ${res.errors.length} ${res.errors.length === 1 ? 'source' : 'sources'}. Try again when you're online.` });
          return;
        }
        const added = res.added === 0 ? 'nothing new yet' : `${res.added} new ${res.added === 1 ? 'find' : 'finds'}`;
        toast({ text: `Checked ${res.checkedTopics} ${res.checkedTopics === 1 ? 'topic' : 'topics'} · ${added}.` });
      },
    });

  return (
    <>
      {(topicCount > 0 || unusedCount > 0) && !phone && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Text variant="caption" tone="muted">
            {db.meta.lastResearchCheck
              ? `Last checked ${fmtDay(db.meta.lastResearchCheck.slice(0, 10))}, ${db.meta.lastResearchCheck.slice(11, 16)}.`
              : topicCount > 0
                ? 'Topics are checked once each morning.'
                : 'Unused finds clear automatically after 7 days.'}
          </Text>
          <div className="flex items-center gap-2">
            {unusedCount > 0 && (
              <Button
                size="sm"
                variant="ghost"
                icon={Trash2}
                disabled={clearUnused.isPending}
                onClick={() =>
                  clearUnused.mutate(undefined, {
                    onSuccess: (n) => toast({ text: `Cleared ${n} unused ${n === 1 ? 'find' : 'finds'}.` }),
                  })
                }
              >
                Clear unused ({unusedCount})
              </Button>
            )}
            {topicCount > 0 && (
              <Button size="sm" icon={RefreshCw} disabled={check.isPending} onClick={runCheck}>
                {check.isPending ? 'Checking…' : 'Check now'}
              </Button>
            )}
          </div>
        </div>
      )}
      {finds.length === 0 ? (
        <EmptyState
          action={
            phone ? undefined : topicCount > 0 ? (
              <Button size="sm" icon={RefreshCw} disabled={check.isPending} onClick={runCheck}>
                {check.isPending ? 'Checking…' : 'Check sources now'}
              </Button>
            ) : (
              <LinkButton size="sm" to="/workspace/content">Add a research topic</LinkButton>
            )
          }
        >
          No finds yet. Finds from your research topics arrive each morning, and briefs you ask for show up here too.
        </EmptyState>
      ) : (
        <ListGroup>
          {finds.map((f) => (
            <div key={f.id} className={phone ? 'flex flex-col gap-2' : 'flex items-start gap-3'}>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Text variant="caption" tone="muted" mono>{f.kind === 'brief' ? `Brief · ${f.sourceCount} sources` : f.source} · {fmtDay(f.savedAt.slice(0, 10))}</Text>
                {f.url && /^https?:\/\//i.test(f.url) ? (
                  <a href={f.url} target="_blank" rel="noreferrer" className="text-small text-ink underline decoration-line underline-offset-2 hover:decoration-ink">
                    {f.title}
                  </a>
                ) : (
                  <Text variant="small">{f.title}</Text>
                )}
                <Text variant="caption" tone="muted">{f.why}</Text>
              </div>
              {/* On the Mac the buttons sit in the row itself; on the phone they wrap below the text. */}
              <div className={phone ? 'flex flex-wrap items-center gap-2' : 'contents'}>
                {f.kind === 'find' && (
                  <Button size="sm" onClick={() => setFrom({ title: f.title, fromFindId: f.id })}>
                    Make it an idea
                  </Button>
                )}
                {f.url && /(?:youtube\.com|youtu\.be)/i.test(f.url) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Sparkles}
                    onClick={() => {
                      if (!f.url) return;
                      const target = getActiveSessionThread('ideas');
                      send.mutate({ thread: target, text: buildRemixPrompt(f.url, { title: f.title }) });
                      if (phone) navigate(`/m/agent/${encodeURIComponent(target)}`);
                    }}
                  >
                    Remix in my voice
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const target = getActiveSessionThread('ideas');
                    send.mutate({ thread: target, text: `Tell me about "${f.title}"` });
                    // The phone has no agent panel beside the list, so it opens the conversation.
                    if (phone) navigate(`/m/agent/${encodeURIComponent(target)}`);
                  }}
                >
                  Talk about this
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={X}
                  aria-label={`Dismiss "${f.title}"`}
                  onClick={() => deleteFind.mutate(f.id)}
                />
              </div>
            </div>
          ))}
        </ListGroup>
      )}
      <NewIdeaSheet db={db} open={Boolean(from)} initial={from} onClose={() => setFrom(undefined)} />
    </>
  );
}
