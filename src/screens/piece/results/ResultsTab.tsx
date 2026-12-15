import { useBase } from '../../../hooks/useBase';
import { ImageUp, Plus } from 'lucide-react';
import { useState } from 'react';
import { datePart, fmtDay } from '../../../domain/dates';
import { insights, INSIGHTS_MIN_RESULTS } from '../../../domain/insights';
import { PLATFORM_NAMES } from '../../../domain/board';
import type { Db, Piece, Result } from '../../../domain/types';
import { useEnterResult, useReadScreenshot, useToday } from '../../../hooks/useDb';
import { Button, EmptyState, FileDrop, Input, LinkButton, Section, Table, Td, Text, Th, Tr } from '../../../ui';
import { InsightList } from '../../shared/InsightList';
import { NewIdeaSheet } from '../../ideas/NewIdeaSheet';

const FIELDS = ['views', 'likes', 'saves', 'comments', 'follows'] as const;
const LABELS: Record<(typeof FIELDS)[number], string> = { views: 'Views', likes: 'Likes', saves: 'Saves', comments: 'Comments', follows: 'Follows' };

/** 48-hour numbers per post, typed in or read from a screenshot, then what's working across the last 30 days. */
export function ResultsTab({ db, piece }: { db: Db; piece: Piece }) {
  const base = useBase();
  const today = useToday();
  const enter = useEnterResult();
  const read = useReadScreenshot();
  const [error, setError] = useState<string>();
  const [following, setFollowing] = useState(false);
  const idea = db.ideas[piece.ideaId];
  const followUp = `${piece.title}, part 2`;
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const list = insights(db, today);
  const onRead = (filePath?: string) => {
    setError(undefined);
    read.mutate({ pieceId: piece.id, filePath }, { onError: (e) => setError(e.message) });
  };

  const save = (outputId: string, field: (typeof FIELDS)[number], raw: string) => {
    const prev = db.results[outputId];
    const n = raw.trim() === '' ? undefined : Number(raw);
    if (n !== undefined && (!Number.isFinite(n) || n < 0)) return;
    if (prev?.[field] === n) return;
    // The backend stamps the real time it was entered.
    const next: Result = { ...(prev ?? { outputId }), outputId, enteredAt: today, [field]: n };
    enter.mutate(next);
  };

  return (
    <div className="flex flex-col gap-10">
      <Section title="48-hour numbers">
        {outputs.length === 0 ? <EmptyState action={<LinkButton size="sm" to={`${base}/pieces/${piece.id}${base ? '?tab=publish' : '/publish'}`}>Open the Publish kit</LinkButton>}>{`Numbers go here once a post is out. ${base ? 'Tap' : 'Press'} "I posted it" in the Publish kit first.`}</EmptyState> : (
          <>
            <Table label="48-hour numbers" head={<><Th>Post</Th>{FIELDS.map((f) => <Th key={f}>{LABELS[f]}</Th>)}</>}>
              {outputs.map((o) => {
                const r = db.results[o.id];
                return (
                  <Tr key={o.id}>
                    <Td>
                      <Text variant="small">{o.label}{o.label !== PLATFORM_NAMES[o.platform] ? ` · ${PLATFORM_NAMES[o.platform]}` : ''}</Text>
                      <Text variant="caption" tone="muted" mono>{o.postedAt ? `Posted ${fmtDay(datePart(o.postedAt))}` : o.scheduledAt ? `Scheduled ${fmtDay(datePart(o.scheduledAt))}` : 'Draft'}</Text>
                    </Td>
                    {FIELDS.map((f) => (
                      <Td key={f}>
                        <div className="w-18">
                          <Input key={`${o.id}-${f}-${r?.[f] ?? ''}`} inputMode="numeric" aria-label={`${LABELS[f]}, ${o.label}`} defaultValue={r?.[f] ?? ''} onBlur={(e) => save(o.id, f, e.target.value)} />
                        </div>
                      </Td>
                    ))}
                  </Tr>
                );
              })}
            </Table>
            <FileDrop label="Paste a screenshot" hint="Drop it here. The agent reads the numbers for posts that have none yet." onFile={(p) => onRead(p)}>
              <div><Button size="sm" icon={ImageUp} disabled={read.isPending} onClick={() => onRead()}>Use a screenshot</Button></div>
            </FileDrop>
            {error && <Text variant="small" tone="secondary">{error}</Text>}
          </>
        )}
      </Section>

      <Section title="Follow it up">
        <Text variant="small" tone="muted">A new idea that builds on this one, with its finds linked. It goes into your ideas, or straight onto the board with Make it now.</Text>
        <div><Button icon={Plus} onClick={() => setFollowing(true)}>Make a follow-up</Button></div>
      </Section>

      <Section title="What's working">
        <Text variant="small" tone="muted">From the numbers you typed in over the last 30 days. I can only see those, so these are patterns, not reasons.</Text>
        {list.length === 0 ? <EmptyState>{`Patterns show once at least ${INSIGHTS_MIN_RESULTS} posts from the last 30 days have numbers.`}</EmptyState> : <InsightList list={list} />}
      </Section>
      <NewIdeaSheet db={db} open={following} initial={{ title: followUp, pillarId: idea?.pillarId, findIds: piece.findIds }} onClose={() => setFollowing(false)} />
    </div>
  );
}
