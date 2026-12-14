import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { PLATFORM_NAMES } from '../domain/board';
import { datePart, fmtDay, fromMinutes, timePart, toMinutes } from '../domain/dates';
import { POST_APP, postVideo, reminders } from '../domain/phone';
import type { Db, Output } from '../domain/types';
import { useDb, useMarkPosted, useToday } from '../hooks/useDb';
import { Button, Card, CopyButton, EmptyState, ExternalButton, Section, Skeleton, Text } from '../ui';

/**
 * Today: post reminders, each with the caption ready to copy. CDE doesn't post for you (rule 8):
 * you open the app, paste, post, then tap "I posted it".
 */
export function TodayScreen() {
  const db = useDb();
  const today = useToday();
  if (!db.data) return <Skeleton rows={5} label="Loading" />;
  const r = reminders(db.data, today);
  const none = r.today.length === 0 && r.upcoming.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <Text as="h1" variant="section">Today</Text>
      {none && <EmptyState>No reminders this week. They're set from a piece's Publish kit on your Mac.</EmptyState>}
      {r.today.length > 0 && (
        <Section title="Today">
          {r.today.map((o) => <Reminder key={o.id} db={db.data} output={o} />)}
        </Section>
      )}
      {r.upcoming.length > 0 && (
        <Section title="Coming up">
          {r.upcoming.map((o) => <Reminder key={o.id} db={db.data} output={o} />)}
        </Section>
      )}
      {r.unset > 0 && <Text variant="caption" tone="muted">{r.unset} more {r.unset === 1 ? 'post this week has' : 'posts this week have'} no reminder yet. Set them from the piece's Publish kit on your Mac.</Text>}
    </div>
  );
}

function Reminder({ db, output: o }: { db: Db; output: Output }) {
  const posted = useMarkPosted();
  const [snoozed, setSnoozed] = useState<string>();
  const piece = db.pieces[o.pieceId];
  if (!piece || !o.scheduledAt) return null;
  const app = POST_APP[o.platform];
  const video = postVideo(piece, o.platform);
  const text = [o.title, o.caption, o.hashtags?.join(' ')].filter(Boolean).join('\n\n');

  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <Text variant="caption" tone="muted"><Text as="span" variant="caption" tone="muted" mono>{fmtDay(datePart(o.scheduledAt))} · {timePart(o.scheduledAt)}</Text> · {o.label === PLATFORM_NAMES[o.platform] ? o.label : `${o.label} · ${PLATFORM_NAMES[o.platform]}`}</Text>
          <Text variant="card">{piece.title}</Text>
        </div>
        {video !== undefined || piece.format === 'long-video' || piece.format === 'short'
          ? <Text variant="small" tone="secondary">{video ? <>Video saved: <Text as="span" variant="small" tone="secondary" mono>{video}</Text></> : "The video isn't exported yet."}</Text>
          : null}
        <div className="flex flex-col gap-1.5">
          <Text variant="caption" tone="muted">Caption</Text>
          <Text variant="small">{text || 'No caption yet. Write it on your Mac, in the Publish kit.'}</Text>
          {text && <div><CopyButton text={text} label="Copy caption" /></div>}
        </div>
        {o.coverText && (
          <div className="flex flex-col gap-1.5">
            <Text variant="caption" tone="muted">Cover text</Text>
            <Text variant="small">{o.coverText}</Text>
            <div><CopyButton text={o.coverText} label="Copy cover text" /></div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <ExternalButton href={app.url} size="lg" icon={ExternalLink}>Open {app.name}</ExternalButton>
          <Button size="lg" variant="primary" disabled={posted.isPending} onClick={() => posted.mutate(o.id)}>I posted it</Button>
        </div>
        {snoozed
          ? <Text variant="caption" tone="muted">I'll remind you again at <Text as="span" variant="caption" tone="muted" mono>{snoozed}</Text>.</Text>
          : <div><Button size="lg" variant="ghost" onClick={() => setSnoozed(fromMinutes(toMinutes(timePart(o.scheduledAt ?? '')) + 30))}>Remind me in 30 minutes</Button></div>}
      </div>
    </Card>
  );
}
