import { describe, expect, it } from 'vitest';
import { extractChannelIdFromHtml, parseYouTubeAtomFeed, parseYouTubeChannelUrl } from './youtubeChannel';

describe('youtubeChannel', () => {
  it('parses @handle, /videos, and /channel/UC URLs while rejecting watch URLs', () => {
    expect(parseYouTubeChannelUrl('https://www.youtube.com/@mkbhd/videos')).toEqual({
      kind: 'handle',
      value: 'mkbhd',
      canonicalUrl: 'https://www.youtube.com/@mkbhd',
    });
    expect(parseYouTubeChannelUrl('https://youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ')).toEqual({
      kind: 'channel-id',
      value: 'UCBJycsmduvYEL83R_U4JriQ',
      canonicalUrl: 'https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ',
    });
    expect(parseYouTubeChannelUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('extracts channel ID from YouTube HTML', () => {
    const html = `<html><head><link rel="canonical" href="https://www.youtube.com/channel/UC1234567890abcdef"></head></html>`;
    expect(extractChannelIdFromHtml(html)).toBe('UC1234567890abcdef');
  });

  it('parses YouTube Atom XML entries with views, dates, and Shorts detection', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
      <title>Test Studio</title>
      <author><name>Test Studio</name></author>
      <entry>
        <yt:videoId>vid001</yt:videoId>
        <title>Why 4-Day Weeks Work &amp; Scale</title>
        <link rel="alternate" href="https://www.youtube.com/watch?v=vid001"/>
        <published>2026-12-10T12:00:00+00:00</published>
        <media:group>
          <media:description>Deep dive into 4-day workweeks.</media:description>
          <media:community>
            <media:starRating count="1200"/>
            <media:statistics views="48500"/>
          </media:community>
        </media:group>
      </entry>
      <entry>
        <yt:videoId>vid002</yt:videoId>
        <title>One shortcut #shorts</title>
        <link rel="alternate" href="https://www.youtube.com/shorts/vid002"/>
        <published>2026-12-14T08:00:00+00:00</published>
        <media:group>
          <media:community>
            <media:statistics views="12000"/>
          </media:community>
        </media:group>
      </entry>
    </feed>`;

    const parsed = parseYouTubeAtomFeed(xml);
    expect(parsed.channelName).toBe('Test Studio');
    expect(parsed.videos).toHaveLength(2);
    expect(parsed.videos[0]).toMatchObject({
      videoId: 'vid001',
      title: 'Why 4-Day Weeks Work & Scale',
      views: 48500,
      likes: 1200,
      isShort: false,
    });
    expect(parsed.videos[1]).toMatchObject({
      videoId: 'vid002',
      views: 12000,
      isShort: true,
    });
  });
});
