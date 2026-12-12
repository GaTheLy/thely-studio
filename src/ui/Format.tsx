import type { LucideIcon } from 'lucide-react';
import { FileText, GalleryHorizontal, Image, Smartphone, SquarePlay } from 'lucide-react';
import type { HTMLAttributes, ReactNode } from 'react';
import { familyOf, FORMAT_NAMES, type Format, type FormatFamily } from '../domain/format';

// Full class strings so Tailwind can see them.
const DOT: Record<FormatFamily, string> = { video: 'bg-video', article: 'bg-article', photo: 'bg-photo' };
const ICON_COLOUR: Record<FormatFamily, string> = { video: 'text-video', article: 'text-article', photo: 'text-photo' };
const TINT: Record<FormatFamily, string> = {
  video: 'bg-video-tint text-video',
  article: 'bg-article-tint text-article-text',
  photo: 'bg-photo-tint text-photo-text',
};
const OUTLINE: Record<FormatFamily, string> = {
  video: 'bg-surface text-video ring-1 ring-video ring-inset',
  article: 'bg-surface text-article-text ring-1 ring-article ring-inset',
  photo: 'bg-surface text-photo-text ring-1 ring-photo ring-inset',
};
const ICONS: Record<Format, LucideIcon> = {
  'long-video': SquarePlay,
  short: Smartphone,
  article: FileText,
  carousel: GalleryHorizontal,
  photo: Image,
};

export function FormatDot({ family }: { family: FormatFamily }) {
  return <span className={`inline-block size-2 shrink-0 rounded-full ${DOT[family]}`} aria-hidden />;
}

/** Neutral by default (the format name sits next to it); `coloured` tints it by family. Decorative unless `label` is set. */
export function FormatIcon({ format, label = false, coloured = false }: { format: Format; label?: boolean; coloured?: boolean }) {
  const Icon = ICONS[format];
  return (
    <Icon
      size={16}
      strokeWidth={1.75}
      className={coloured ? ICON_COLOUR[familyOf(format)] : 'text-ink-3'}
      aria-hidden={!label}
      aria-label={label ? FORMAT_NAMES[format] : undefined}
    />
  );
}

/**
 * A container in the family's colour. Filled (tint) means a post;
 * `outlined` means a work block or target. `neutral` outlines are for work with no format.
 */
export function FormatTint({
  family,
  outlined,
  dense,
  fill,
  children,
  ...rest
}: {
  family: FormatFamily | 'neutral';
  outlined?: boolean;
  /** Short items: calendar lines, the Next 7 days strip, week grid cards. */
  dense?: boolean;
  /** Fill the parent's height (week grid cards). */
  fill?: boolean;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'className'>) {
  const colour =
    family === 'neutral'
      ? 'bg-surface text-ink-3 shadow-ring-strong'
      : outlined
        ? OUTLINE[family]
        : TINT[family];
  const interactive = rest.onClick || rest.draggable ? 'cursor-pointer hover:brightness-95' : '';
  return (
    <div className={`min-w-0 overflow-hidden rounded-control px-2 text-caption ${dense ? 'py-0.5' : 'py-2'} ${fill ? 'h-full' : ''} ${colour} ${interactive}`} {...rest}>
      {children}
    </div>
  );
}

const MARKER_FILL: Record<FormatFamily | 'neutral', string> = { video: 'bg-video', article: 'bg-article', photo: 'bg-photo', neutral: 'bg-ink-3' };
const MARKER_RING: Record<FormatFamily | 'neutral', string> = { video: 'ring-video', article: 'ring-article', photo: 'ring-photo', neutral: 'ring-ink-3' };

/** The small mark at the start of a calendar item: filled for a post, hollow for work. */
export function FormatMarker({ family, hollow }: { family: FormatFamily | 'neutral'; hollow?: boolean }) {
  return <span className={`inline-block size-1.5 shrink-0 rounded-full ${hollow ? `ring-1 ring-inset ${MARKER_RING[family]}` : MARKER_FILL[family]}`} aria-hidden />;
}

/** What the colours and outlines mean. `note` adds the filled vs outline explanation. */
export function FormatLegend({ note }: { note?: string }) {
  const item = (family: FormatFamily, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <FormatDot family={family} />
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-2">
      {item('video', 'Video')}
      {item('article', 'Article')}
      {item('photo', 'Photo')}
      {note && (
        <span className="inline-flex items-center gap-1.5">
          <FormatMarker family="neutral" hollow />
          {note}
        </span>
      )}
    </div>
  );
}
