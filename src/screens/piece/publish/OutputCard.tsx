import { CheckCircle2 } from 'lucide-react';
import { PLATFORM_NAMES } from '../../../domain/board';
import { datePart, fmtDay, timePart } from '../../../domain/dates';
import { chapters, feedPreview, mediumHtml } from '../../../domain/publish';
import type { Db, Output, Piece } from '../../../domain/types';
import { useMarkPosted, useUpdateOutput } from '../../../hooks/useDb';
import { AgentCaret, Button, Card, Chip, CopyButton, FeedPreview, Radio, Text, ThumbnailSketch } from '../../../ui';
import { ListField, PostField } from './PostField';

const STATUS: Record<Output['status'], string> = { draft: 'Draft', ready: 'Ready', 'reminder-set': 'Reminder set', posted: 'Posted' };

/** What goes on the clipboard for a post: its title (if any), caption and hashtags. */
const clipText = (o: Output) => [o.title, o.caption, o.hashtags?.join(' ')].filter(Boolean).join('\n\n');

/**
 * One post: when it goes out, what to paste, and "I posted it". Fields depend on the
 * platform: YouTube has titles, thumbnails, a description with chapters and tags; vertical
 * posts have a caption, cover text and hashtags; LinkedIn shows the feed preview; Medium
 * copies as HTML.
 */
export function OutputCard({ db, piece, output: o, changed }: { db: Db; piece: Piece; output: Output; changed: boolean }) {
  const posted = useMarkPosted();
  const update = useUpdateOutput();
  const original = o.linksTo ? db.outputs[o.linksTo] : undefined;
  const wps = db.settings.readingWordsPerSecond;
  const body = (db.scripts[piece.id]?.blocks ?? []).filter((b) => !b.section && b.change?.kind !== 'delete').map((b) => b.audio).join('\n\n');
  const preview = feedPreview(o.caption ?? '');

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Text as="span" variant="card">{o.label}</Text>
          {o.label !== PLATFORM_NAMES[o.platform] && <Text as="span" variant="small" tone="muted">{PLATFORM_NAMES[o.platform]}</Text>}
          {changed && <AgentCaret />}
          <Chip>{STATUS[o.status]}</Chip>
          <span className="flex-1" />
          <Text as="span" variant="caption" tone="muted" mono>{o.scheduledAt ? `${fmtDay(datePart(o.scheduledAt))}, ${timePart(o.scheduledAt)}` : 'No date yet'}{o.cut ? ` · cut ${o.cut.from} to ${o.cut.to}` : ''}</Text>
        </div>

        {o.platform === 'youtube' && (
          <>
            {o.titleOptions && o.titleOptions.length > 0 && (
              <fieldset className="flex flex-col gap-1.5">
                <legend className="pb-1"><Text as="span" variant="caption" tone="muted">Title options</Text></legend>
                {o.titleOptions.map((t) => (
                  <Radio key={t} name={`title-${o.id}`} checked={o.title === t} onChange={() => update.mutate({ id: o.id, patch: { title: t } })} label={<Text as="span" variant="small">{t} <Text as="span" variant="caption" tone="faint" mono>{t.length}</Text></Text>} />
                ))}
              </fieldset>
            )}
            <PostField output={o} field="title" label="Title" limit={100} />
            {o.thumbnails && o.thumbnails.length > 0 && (
              <div className="flex flex-col gap-2">
                <Text as="span" variant="caption" tone="muted">Thumbnail concepts</Text>
                <div className="grid grid-cols-3 gap-3">
                  {o.thumbnails.map((t) => (
                    <div key={t.id} className="flex flex-col gap-1.5">
                      <ThumbnailSketch text={t.text} />
                      <Text variant="caption" tone="muted">{t.why}</Text>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <PostField output={o} field="description" label="Description" limit={5000} multiline />
            <div className="flex flex-col gap-1">
              <Text as="span" variant="caption" tone="muted">Chapters, from the script's headings and times</Text>
              {(chapters(db.scripts[piece.id]?.blocks ?? [], wps) || 'Add headings to the script to get chapters.').split('\n').map((line) => <Text key={line} variant="caption" mono>{line}</Text>)}
            </div>
            <ListField output={o} field="tags" label="Tags" />
          </>
        )}

        {(['tiktok', 'reels', 'shorts', 'instagram'] as const).some((p) => p === o.platform) && (
          <>
            {o.platform === 'shorts' && <PostField output={o} field="title" label="Title" limit={100} />}
            <PostField output={o} field="caption" label="Caption" limit={2200} multiline />
            {o.platform !== 'instagram' && <PostField output={o} field="coverText" label="Cover text" placeholder="A few words on the cover" />}
            <ListField output={o} field="hashtags" label="Hashtags" />
          </>
        )}

        {o.platform === 'linkedin' && (
          <>
            {o.titleOptions && o.titleOptions.length > 0 && (
              <fieldset className="flex flex-col gap-1.5">
                <legend className="pb-1"><Text as="span" variant="caption" tone="muted">Headline options</Text></legend>
                {o.titleOptions.map((t) => <Radio key={t} name={`title-${o.id}`} checked={o.title === t} onChange={() => update.mutate({ id: o.id, patch: { title: t } })} label={<Text as="span" variant="small">{t}</Text>} />)}
              </fieldset>
            )}
            <PostField output={o} field="caption" label="Post" limit={3000} multiline />
            <div className="flex flex-col gap-2">
              <Text as="span" variant="caption" tone="muted">What people see in the feed</Text>
              <FeedPreview name={db.settings.studioName} text={preview.shown || 'Your post shows here.'} more={preview.more} cover={o.coverText || (piece.format === 'carousel' ? 'Carousel, first slide' : undefined)} />
              <Text variant="caption" tone="muted">Paste it as plain text; LinkedIn keeps the line breaks. {preview.more ? `The first ${preview.shown.length} characters show before "see more".` : 'All of it shows without "see more".'}</Text>
            </div>
          </>
        )}

        {o.platform === 'medium' && (
          <>
            <PostField output={o} field="title" label="Title" limit={100} placeholder={piece.title} />
            <PostField output={o} field="subtitle" label="Subtitle" limit={140} placeholder="One line under the title" />
            <ListField output={o} field="tags" label="Tags" max={5} />
            {original && <Text variant="caption" tone="muted">Links back to the {original.label} post, so readers can find where it first went out.</Text>}
          </>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {o.platform === 'medium' ? (
            <CopyButton label="Copy as HTML" text={mediumHtml(o.title || piece.title, o.subtitle ?? '', body, original && PLATFORM_NAMES[original.platform])} />
          ) : (
            <CopyButton text={clipText(o)} />
          )}
          <span className="flex-1" />
          {o.status === 'posted' ? (
            <Text as="span" variant="caption" tone="muted">Posted{o.postedAt ? ` ${fmtDay(datePart(o.postedAt))}, ${timePart(o.postedAt)}` : ''}</Text>
          ) : (
            <Button size="sm" icon={CheckCircle2} onClick={() => posted.mutate(o.id)}>I posted it</Button>
          )}
        </div>
      </div>
    </Card>
  );
}
