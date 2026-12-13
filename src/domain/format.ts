// ponytail: just the format types the UI kit needs; the full model lands in types.ts in M2.
export type Format = 'long-video' | 'short' | 'article' | 'carousel' | 'photo';
export type FormatFamily = 'video' | 'article' | 'photo';

const FAMILY: Record<Format, FormatFamily> = {
  'long-video': 'video',
  short: 'video',
  article: 'article',
  carousel: 'photo',
  photo: 'photo',
};

export const familyOf = (format: Format): FormatFamily => FAMILY[format];

export const FORMAT_NAMES: Record<Format, string> = {
  'long-video': 'Long video',
  short: 'Short',
  article: 'Article',
  carousel: 'Carousel',
  photo: 'Photo',
};

/** "a short", "an article". */
export const aFormat = (format: Format) => `${format === 'article' ? 'an' : 'a'} ${FORMAT_NAMES[format].toLowerCase()}`;
