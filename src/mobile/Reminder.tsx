import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { PLATFORM_NAMES } from '../domain/board';
import { datePart, fmtDay, fromMinutes, timePart, toMinutes } from '../domain/dates';
import { POST_APP, postVideo } from '../domain/phone';
import type { Db, Output } from '../domain/types';
import { useMarkPosted } from '../hooks/useDb';
import { Button, Card, CopyButton, ExternalButton, Text } from '../ui';

/**
 * A post reminder: the caption ready to copy. CDE doesn't post for you (rule 8):
 * you open the app, paste, post, then tap "I posted it".
 */
export function Reminder({ db, output: o }: { db: Db; output: Output }) {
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
          ? <Text variant="small" tone="secondary">{video ? <>Video saved: <span className="break-all"><Text as="span" variant="small" tone="secondary" mono>{video}</Text></span></> : "The video isn't exported yet."}</Text>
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
