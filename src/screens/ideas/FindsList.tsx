import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { fmtDay } from '../../domain/dates';
import type { Db } from '../../domain/types';
import { useBase } from '../../hooks/useBase';
import { useCheckResearch, useSendMessage } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, Chip, EmptyState, LinkButton, ListGroup, Text } from '../../ui';
import { NewIdeaSheet, type NewIdeaInitial } from './NewIdeaSheet';

/**
 * Every find and research brief. "Make it an idea" opens New idea with the find filled in; "Talk about this" asks the agent.
 * On the phone each row stacks, and Talk about this opens the conversation.
 */
export function FindsList({ db }: { db: Db }) {
  const phone = useBase() === '/m';
  const send = useSendMessage();
  const check = useCheckResearch();
  const toast = useToast();
  const navigate = useNavigate();
  const [from, setFrom] = useState<NewIdeaInitial>();
  const used = new Set(Object.values(db.ideas).flatMap((i) => i.findIds));
  const finds = Object.values(db.finds).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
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
      {topicCount > 0 && !phone && (
        <div className="flex items-center justify-between gap-3">
          <Text variant="caption" tone="muted">
            {db.meta.lastResearchCheck
              ? `Last checked ${fmtDay(db.meta.lastResearchCheck.slice(0, 10))}, ${db.meta.lastResearchCheck.slice(11, 16)}.`
              : 'Topics are checked once each morning.'}
          </Text>
          <Button size="sm" icon={RefreshCw} disabled={check.isPending} onClick={runCheck}>
            {check.isPending ? 'Checking…' : 'Check now'}
          </Button>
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
                <Text variant="small">{f.title}</Text>
                <Text variant="caption" tone="muted">{f.why}</Text>
              </div>
              {/* On the Mac the buttons sit in the row itself; on the phone they wrap below the text. */}
              <div className={phone ? 'flex flex-wrap items-center gap-2' : 'contents'}>
                {used.has(f.id) ? (
                  <Chip>Already an idea</Chip>
                ) : (
                  f.kind === 'find' && (
                    <Button size="sm" onClick={() => setFrom({ title: f.title, fromFindId: f.id })}>
                      Make it an idea
                    </Button>
                  )
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    send.mutate({ thread: 'ideas', text: `Tell me about "${f.title}"` });
                    // The phone has no agent panel beside the list, so it opens the conversation.
                    if (phone) navigate('/m/agent/ideas');
                  }}
                >
                  Talk about this
                </Button>
              </div>
            </div>
          ))}
        </ListGroup>
      )}
      <NewIdeaSheet db={db} open={Boolean(from)} initial={from} onClose={() => setFrom(undefined)} />
    </>
  );
}
