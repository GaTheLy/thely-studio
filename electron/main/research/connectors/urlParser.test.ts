import { describe, expect, it, vi } from 'vitest';
import { parseSocialUrl, resolveShortSocialUrl } from './urlParser';

describe('social urlParser (TikTok & Instagram)', () => {
  it('parses TikTok profile and post URLs and strips tracking params', () => {
    const prof = parseSocialUrl('https://www.tiktok.com/@creator.id?lang=id&is_from_webapp=1');
    expect(prof).toMatchObject({
      platform: 'tiktok',
      urlType: 'profile',
      username: 'creator.id',
      normalizedUrl: 'https://www.tiktok.com/@creator.id',
    });

    const post = parseSocialUrl('https://www.tiktok.com/@creator.id/video/7499229683859426602?is_from_webapp=1&sender_device=pc');
    expect(post).toMatchObject({
      platform: 'tiktok',
      urlType: 'post',
      username: 'creator.id',
      postId: '7499229683859426602',
      normalizedUrl: 'https://www.tiktok.com/@creator.id/video/7499229683859426602',
    });
  });

  it('parses Instagram profile, post, and Reel URLs and strips tracking params', () => {
    const prof = parseSocialUrl('https://www.instagram.com/sycacademy/?hl=en&igshid=abc123');
    expect(prof).toMatchObject({
      platform: 'instagram',
      urlType: 'profile',
      username: 'sycacademy',
      normalizedUrl: 'https://www.instagram.com/sycacademy/',
    });

    const post = parseSocialUrl('https://www.instagram.com/p/DOq6eV6iIgD/?igsh=xyz');
    expect(post).toMatchObject({
      platform: 'instagram',
      urlType: 'post',
      postId: 'DOq6eV6iIgD',
      normalizedUrl: 'https://www.instagram.com/p/DOq6eV6iIgD/',
    });

    const reel = parseSocialUrl('https://www.instagram.com/reel/DOq6eV6iIgD/?utm_source=ig_web');
    expect(reel).toMatchObject({
      platform: 'instagram',
      urlType: 'post',
      postId: 'DOq6eV6iIgD',
      normalizedUrl: 'https://www.instagram.com/reel/DOq6eV6iIgD/',
    });

    const userReel = parseSocialUrl('https://www.instagram.com/sycacademy/reels/DOq6eV6iIgD/');
    expect(userReel).toMatchObject({
      platform: 'instagram',
      urlType: 'post',
      username: 'sycacademy',
      postId: 'DOq6eV6iIgD',
      normalizedUrl: 'https://www.instagram.com/reel/DOq6eV6iIgD/',
    });
  });

  it('handles TikTok short URLs and resolves redirects cleanly', async () => {
    const short = parseSocialUrl('https://vm.tiktok.com/ZM8abc123/');
    expect(short).toMatchObject({
      platform: 'tiktok',
      urlType: 'post',
      isShortLink: true,
      normalizedUrl: 'https://vm.tiktok.com/ZM8abc123',
    });

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'https://www.tiktok.com/@creator.id/video/7499229683859426602?si=xyz' },
      }),
    );

    expect(short).not.toBeNull();
    if (!short) return;
    const resolved = await resolveShortSocialUrl(short, fetchMock);
    expect(resolved.normalizedUrl).toBe('https://www.tiktok.com/@creator.id/video/7499229683859426602');
    expect(resolved.username).toBe('creator.id');
    expect(resolved.postId).toBe('7499229683859426602');
    expect(resolved.originalUrl).toBe('https://vm.tiktok.com/ZM8abc123/');
  });

  it('rejects invalid, unrelated, reserved, and private/SSRF URLs', () => {
    expect(parseSocialUrl('not a url')).toBeNull();
    expect(parseSocialUrl('https://www.youtube.com/watch?v=abc12345678')).toBeNull();
    expect(parseSocialUrl('https://www.instagram.com/explore/')).toBeNull();
    expect(parseSocialUrl('https://www.instagram.com/accounts/login/')).toBeNull();
    expect(parseSocialUrl('http://127.0.0.1:8080/@user')).toBeNull();
    expect(parseSocialUrl('http://localhost/reel/DOq6eV6iIgD/')).toBeNull();
  });
});
