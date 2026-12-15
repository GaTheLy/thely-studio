import { Film, Image as ImageIcon } from 'lucide-react';
import { fmtDuration } from '../../../domain/edit';
import { Button, Card, EmptyState, Text } from '../../../ui';

export interface PreviewItem {
  id: string;
  label: string;
  name: string;
  path?: string;
  kind: 'video' | 'photo';
  durationSec?: number;
  width?: number;
  height?: number;
}

const PHOTO_EXT = /\.(jpe?g|png|webp|gif|heic)$/i;

export function guessMediaKind(nameOrPath: string): 'video' | 'photo' {
  return PHOTO_EXT.test(nameOrPath) ? 'photo' : 'video';
}

export function mediaUrlFor(filePath: string | undefined): string | undefined {
  if (!filePath || typeof window === 'undefined' || !window.cde) return undefined;
  if (!filePath.startsWith('/')) return undefined;
  return `cde-media://file?path=${encodeURIComponent(filePath)}`;
}

/**
 * Sticky right-side video/photo viewer on Edit so creators can watch the final export
 * (or any linked take) right inside CDE before publishing.
 */
export function MediaPreview({
  items,
  selectedId,
  onSelect,
}: {
  items: PreviewItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const active = items.find((i) => i.id === selectedId) ?? items[0];
  const src = mediaUrlFor(active?.path);
  const inMacApp = typeof window !== 'undefined' && Boolean(window.cde);

  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Text variant="section">Preview</Text>
          {active && (
            <Text variant="caption" tone="muted" mono>
              {active.durationSec ? fmtDuration(active.durationSec) : ''}
              {active.width && active.height ? `${active.durationSec ? ' · ' : ''}${active.width}×${active.height}` : ''}
            </Text>
          )}
        </div>

        {items.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {items.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={active?.id === item.id ? 'primary' : 'ghost'}
                onClick={() => onSelect(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        )}

        {!active ? (
          <EmptyState>
            Drop a finished export (or link a footage folder) to watch your video or inspect photos right here.
          </EmptyState>
        ) : !inMacApp ? (
          <EmptyState>
            Live playback for <Text as="span" variant="caption" mono>{active.name}</Text> runs in the Mac app.
          </EmptyState>
        ) : !src ? (
          <EmptyState>
            Drop the local file for <Text as="span" variant="caption" mono>{active.label}</Text> to preview it here.
          </EmptyState>
        ) : active.kind === 'photo' ? (
          <div className="overflow-hidden rounded-card border border-line bg-raised">
            <img src={src} alt={active.label} className="max-h-96 w-full object-contain" />
          </div>
        ) : (
          <div className="overflow-hidden rounded-card border border-line bg-ink">
            <video key={src} src={src} controls playsInline preload="metadata" className="max-h-96 w-full" />
          </div>
        )}

        {active && (
          <div className="flex items-center gap-2 text-ink-3">
            {active.kind === 'photo' ? <ImageIcon className="size-3.5 shrink-0" aria-hidden /> : <Film className="size-3.5 shrink-0" aria-hidden />}
            <Text variant="caption" tone="muted" mono>
              {active.name}
            </Text>
          </div>
        )}
      </div>
    </Card>
  );
}
