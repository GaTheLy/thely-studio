import type { LucideIcon } from 'lucide-react';
import { FileText, GalleryHorizontal, Image, Smartphone, Video } from 'lucide-react';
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
  video: 'text-video ring-1 ring-video ring-inset',
  article: 'text-article-text ring-1 ring-article ring-inset',
  photo: 'text-photo-text ring-1 ring-photo ring-inset',
};
const ICONS: Record<Format, LucideIcon> = {
  'long-video': Video,
  short: Smartphone,
  article: FileText,
  carousel: GalleryHorizontal,
  photo: Image,
};

export function FormatDot({ family }: { family: FormatFamily }) {
  return <span className={`inline-block size-2 shrink-0 rounded-full ${DOT[family]}`} aria-hidden />;
}

/** The icon is decorative unless `label` is set; pair it with visible text otherwise. */
export function FormatIcon({ format, label = false }: { format: Format; label?: boolean }) {
  const Icon = ICONS[format];
  return (
    <Icon
      size={16}
      strokeWidth={1.75}
      className={ICON_COLOUR[familyOf(format)]}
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
  children,
  ...rest
}: {
  family: FormatFamily | 'neutral';
  outlined?: boolean;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'className'>) {
  const colour =
    family === 'neutral'
      ? 'text-ink-2 shadow-ring-strong'
      : outlined
        ? OUTLINE[family]
        : TINT[family];
  const interactive = rest.onClick || rest.draggable ? 'cursor-pointer hover:brightness-95' : '';
  return (
    <div className={`min-w-0 rounded-chip px-2 py-1 text-caption ${colour} ${interactive}`} {...rest}>
      {children}
    </div>
  );
}
