import { describe, expect, it, vi } from 'vitest';
import {
  extractPlayerResponseFromHtml,
  extractYouTubeVideoId,
  fetchVideoReference,
  formatViewCount,
  parseCaptionXml,
} from './videoRef';

describe('videoRef (YouTube reference metadata & captions)', () => {
  it('extracts YouTube video IDs from watch, shorts, youtu.be, and embed URLs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=abc')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/AbCdEf12345')).toBe('AbCdEf12345');
    expect(extractYouTubeVideoId('https://www.tiktok.com/@creator/video/123456')).toBeNull();
  });

  it('extracts ytInitialPlayerResponse and parses timedtext XML cleanly', () => {
    const html = `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"abc12345678","title":"Why I Quit Notion","author":"Tech ID","lengthSeconds":"612","viewCount":"420500","shortDescription":"Full breakdown."},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=abc12345678&lang=id","languageCode":"id"}]}}};</script></html>`;
    const parsed = extractPlayerResponseFromHtml(html);
    expect(parsed?.videoDetails?.title).toBe('Why I Quit Notion');
    expect(parsed?.captions?.playerCaptionsTracklistRenderer?.captionTracks).toHaveLength(1);

    const xml = `<transcript><text start="0.0">Halo semuanya &amp; selamat datang.</text><text start="2.5">Ini alasan aku pindah.</text></transcript>`;
    expect(parseCaptionXml(xml)).toBe('Halo semuanya & selamat datang. Ini alasan aku pindah.');
    expect(formatViewCount(420500)).toBe('421k views');
    expect(formatViewCount(42500)).toBe('42.5k views');
    expect(formatViewCount(1_520_000)).toBe('1.5M views');
  });

  it('fetches YouTube metadata and captions, and rejects private/local URLs (SSRF)', async () => {
    const html = `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"abc12345678","title":"AI Note Takers Tested","author":"Gadget Lab","lengthSeconds":"480","viewCount":"150000","shortDescription":"Tested 4 apps."},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=abc12345678&lang=en","languageCode":"en"}]}}};</script></html>`;
    const xml = `<transcript><text start="0">I paid for four AI note-takers.</text></transcript>`;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(html, { status: 200 }))
      .mockResolvedValueOnce(new Response(xml, { status: 200 }));

    const ref = await fetchVideoReference('https://youtu.be/abc12345678', fetchMock);
    expect(ref.title).toBe('AI Note Takers Tested');
    expect(ref.author).toBe('Gadget Lab');
    expect(ref.viewCountLabel).toBe('150k views');
    expect(ref.transcriptStatus).toBe('ok');
    expect(ref.transcript).toContain('I paid for four AI note-takers.');

    const tiktokMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          title: 'Kenapa kreator sering burnout #kontenkreator #tips',
          author_name: 'Sembilan Belas Clips',
          author_unique_id: 'sembilanbelasclips',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const tiktok = await fetchVideoReference('https://www.tiktok.com/@sembilanbelasclips/video/999', tiktokMock);
    expect(tiktok.platform).toBe('tiktok');
    expect(tiktok.title).toContain('Kenapa kreator sering burnout');
    expect(tiktok.author).toBe('@sembilanbelasclips');
    expect(tiktok.transcriptStatus).toBe('unavailable');

    const insta = await fetchVideoReference('https://www.instagram.com/reel/abc123/', fetchMock);
    expect(insta.platform).toBe('instagram');
    expect(insta.transcriptStatus).toBe('unsupported');

    await expect(fetchVideoReference('http://127.0.0.1:8080/secret', fetchMock)).rejects.toThrow();
  });
});
