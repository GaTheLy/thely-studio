import { describe, expect, it } from 'vitest';
import {
  discoverFeedUrl,
  parseHnJson,
  parseRedditJson,
  parseRssOrAtom,
  resolveSourceTarget,
  safeHttpUrl,
} from './feeds';

describe('P4a.1 Research source resolver and safe feed parser', () => {
  it('resolves Reddit, Hacker News, Google News, direct URLs, and plain names', () => {
    expect(resolveSourceTarget('r/Breadit')).toEqual({
      kind: 'reddit',
      url: 'https://www.reddit.com/r/Breadit/hot.json?limit=10',
      label: 'r/Breadit',
    });
    expect(resolveSourceTarget('Hacker News', 'desks')).toEqual({
      kind: 'hn',
      url: 'https://hn.algolia.com/api/v1/search_by_date?query=desks&tags=story&hitsPerPage=10',
      label: 'Hacker News',
    });
    expect(resolveSourceTarget('Google News: sourdough')?.url).toContain('news.google.com/rss/search?q=sourdough');
    expect(resolveSourceTarget('https://example.substack.com/feed')).toEqual({
      kind: 'feed',
      url: 'https://example.substack.com/feed',
      label: 'example.substack.com',
      discoverable: true,
    });
    expect(resolveSourceTarget('The Verge', 'desks')?.url).toContain('The%20Verge%20desks');
  });

  it('discovers RSS/Atom alternate links from HTML pages', () => {
    const html = `<html><head><link rel="alternate" type="application/rss+xml" href="/feed.xml" /></head></html>`;
    expect(discoverFeedUrl(html, 'https://blog.example.com/posts')).toBe('https://blog.example.com/feed.xml');
  });

  it('parses RSS 2.0 and strips HTML while rejecting javascript: URLs', () => {
    const xml = `
      <rss version="2.0"><channel>
        <item>
          <title><![CDATA[<b>Best</b> sourdough starter tips]]></title>
          <link>https://baking.example.com/sourdough</link>
          <description><![CDATA[<script>alert(1)</script><p>Simple 1:1:1 ratio.</p>]]></description>
        </item>
        <item>
          <title>Malicious link item</title>
          <link>javascript:alert(1)</link>
          <description>Should drop bad url</description>
        </item>
        <item>
          <title>Google News item</title>
          <link>https://news.google.com/rss/articles/abc</link>
          <description>&lt;a href="https://example.com"&gt;Looped Models&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font&gt;alphaXiv&lt;/font&gt;</description>
        </item>
      </channel></rss>
    `;
    const items = parseRssOrAtom(xml, 'Baking Blog');
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      title: 'Best sourdough starter tips',
      url: 'https://baking.example.com/sourdough',
      source: 'Baking Blog',
      why: 'Simple 1:1:1 ratio.',
    });
    expect(items[1]?.url).toBeUndefined();
    expect(items[2]?.why).toBe('Looped Models alphaXiv');
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeHttpUrl('http://127.0.0.1:8080/tools/reschedule')).toBeUndefined();
    expect(safeHttpUrl('http://localhost:5173/')).toBeUndefined();
    expect(safeHttpUrl('http://169.254.169.254/latest/meta-data')).toBeUndefined();
  });

  it('parses Atom feeds', () => {
    const xml = `
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <title>Minimal desk lighting</title>
          <link href="https://desks.example.com/lighting" />
          <summary>Two lamps beat one overhead bulb.</summary>
        </entry>
      </feed>
    `;
    const items = parseRssOrAtom(xml, 'Desks');
    expect(items).toEqual([
      {
        title: 'Minimal desk lighting',
        url: 'https://desks.example.com/lighting',
        source: 'Desks',
        why: 'Two lamps beat one overhead bulb.',
      },
    ]);
  });

  it('parses Reddit JSON and HN JSON with real public counts and skips stickied posts', () => {
    const reddit = {
      data: {
        children: [
          { data: { title: 'Pinned rules', stickied: true, ups: 999, num_comments: 10, permalink: '/r/Breadit/1' } },
          { data: { title: 'Overnight focaccia', stickied: false, ups: 412, num_comments: 68, permalink: '/r/Breadit/2' } },
        ],
      },
    };
    expect(parseRedditJson(reddit, 'r/Breadit')).toEqual([
      {
        title: 'Overnight focaccia',
        url: 'https://www.reddit.com/r/Breadit/2',
        source: 'r/Breadit',
        why: '412 upvotes, 68 comments on r/Breadit',
      },
    ]);

    const hn = {
      hits: [{ title: 'Show HN: Local SQLite', url: 'https://sqlite.example.com', points: 250, num_comments: 94, objectID: '123' }],
    };
    expect(parseHnJson(hn)).toEqual([
      {
        title: 'Show HN: Local SQLite',
        url: 'https://sqlite.example.com/',
        source: 'Hacker News',
        why: '250 points, 94 comments on Hacker News',
      },
    ]);
  });
});
