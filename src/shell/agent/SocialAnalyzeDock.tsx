import { AlertCircle, CheckCircle2, Search, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import type { SocialIngestionResult } from '../../domain/social';
import { useIngestSocialUrl, useSendMessage } from '../../hooks/useDb';
import { Button, Input, PlatformIcon, Text } from '../../ui';

function fmtCount(n?: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

const STATUS_LABELS: Record<SocialIngestionResult['status'], string> = {
  success: 'Success',
  partial_success: 'Partial data',
  unsupported: 'Unsupported URL',
  requires_authorization: 'Setup required',
  rate_limited: 'Rate limited',
  not_found: 'Not found',
  private_or_unavailable: 'Private or unavailable',
  provider_error: 'Provider error',
};

/**
 * Inline URL-to-Data analyzer for TikTok & Instagram profile and post/Reel URLs.
 * Persists normalized entities + provenance to SQLite and displays structured results
 * with honest missing-field reasons. Zero file picker or manual MP4 upload fallback.
 */
export function SocialAnalyzeDock({ thread, onClose }: { thread: string; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<SocialIngestionResult | null>(null);
  const ingest = useIngestSocialUrl();
  const send = useSendMessage();

  const canSubmit = /^https?:\/\/.+/i.test(url.trim()) && !ingest.isPending;

  const analyze = () => {
    if (!canSubmit) return;
    setResult(null);
    ingest.mutate(
      { url: url.trim(), requestedData: ['profile', 'posts', 'metrics', 'captions'] },
      {
        onSuccess: (res) => setResult(res),
      },
    );
  };

  const sendToAgent = () => {
    if (!result?.normalizedUrl) return;
    const summary =
      result.urlType === 'profile'
        ? `Analyze this ${result.platform} profile (${result.normalizedUrl}) using the ingested data (Bedah Akun) and suggest 3 follow-up video angles in my voice.`
        : `Break down this ${result.platform} post (${result.normalizedUrl}) using the ingested data and pitch 3 fresh angles in my voice.`;
    send.mutate({ thread, text: summary });
    onClose();
  };

  const okStatus = result?.status === 'success' || result?.status === 'partial_success';

  return (
    <div className="flex max-h-96 flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface p-3 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-small font-medium text-ink">
          <PlatformIcon platform="tiktok" size={14} />
          <PlatformIcon platform="instagram" size={14} />
          Analyze TikTok / Instagram URL
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Analyze URL"
          className="cursor-pointer rounded-control p-1 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={14} aria-hidden />
        </button>
      </div>

      <Text variant="caption" tone="muted">
        Paste a TikTok or Instagram profile, post, or Reel URL to fetch normalized metadata, metrics, and provenance directly into SQLite.
      </Text>

      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <Input
            type="url"
            autoFocus
            aria-label="TikTok or Instagram URL"
            placeholder="https://www.tiktok.com/@user or https://www.instagram.com/reel/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canSubmit) analyze();
              if (e.key === 'Escape') onClose();
            }}
          />
        </div>
        <Button size="sm" variant="primary" icon={Search} loading={ingest.isPending} disabled={!canSubmit} onClick={analyze}>
          Analyze URL
        </Button>
      </div>

      {result && (
        <div className="flex flex-col gap-2.5 rounded-control border border-line bg-raised p-3 text-caption">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {result.platform && (
                <span className="inline-flex items-center gap-1 rounded-chip bg-surface px-2 py-0.5 font-medium text-ink shadow-ring">
                  <PlatformIcon platform={result.platform} size={12} />
                  {result.platform === 'tiktok' ? 'TikTok' : 'Instagram'}
                </span>
              )}
              {result.urlType && (
                <span className="rounded-chip bg-surface px-2 py-0.5 font-mono text-ink-2 shadow-ring">
                  {result.urlType}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 font-medium ${
                  okStatus ? 'bg-cta-soft text-cta' : 'bg-surface text-ink-2 shadow-ring'
                }`}
              >
                {okStatus ? <CheckCircle2 size={11} aria-hidden /> : <AlertCircle size={11} aria-hidden />}
                {STATUS_LABELS[result.status]}
              </span>
            </div>
            {result.provider && (
              <span className="font-mono text-ink-3">
                {result.provider} · {result.accessMethod}
              </span>
            )}
          </div>

          <Text variant="caption" tone="secondary">{result.message}</Text>

          {result.profile && (
            <div className="flex flex-col gap-1 rounded-control bg-surface p-2 shadow-ring">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  @{result.profile.username}
                  {result.profile.displayName ? ` (${result.profile.displayName})` : ''}
                </span>
                <span className="font-mono text-ink-3">
                  {result.profile.followerCount !== undefined ? `${fmtCount(result.profile.followerCount)} followers` : 'followers n/a'}
                  {result.profile.postCount !== undefined ? ` · ${fmtCount(result.profile.postCount)} posts` : ''}
                </span>
              </div>
              {result.profile.bio && <Text variant="caption" tone="muted">{result.profile.bio}</Text>}
            </div>
          )}

          {result.post && (
            <div className="flex flex-col gap-1 rounded-control bg-surface p-2 shadow-ring">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {result.post.username ? `@${result.post.username}` : result.post.platformPostId}
                </span>
                <span className="font-mono text-ink-3">
                  {result.post.mediaType ?? 'unknown'}
                  {result.post.metrics.views !== undefined ? ` · ${fmtCount(result.post.metrics.views)} views` : ''}
                  {result.post.metrics.likes !== undefined ? ` · ${fmtCount(result.post.metrics.likes)} likes` : ''}
                  {result.post.metrics.comments !== undefined ? ` · ${fmtCount(result.post.metrics.comments)} comments` : ''}
                </span>
              </div>
              {(result.post.caption || result.post.title) && (
                <Text variant="caption" tone="secondary">
                  {(result.post.caption ?? result.post.title ?? '').slice(0, 220)}
                </Text>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-ink-3">
            <span>Posts retrieved: {result.postsRetrieved}</span>
            <span>Available fields: {result.availableFields.length}</span>
          </div>

          {result.unavailableFields.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-line pt-2">
              <span className="font-medium text-ink-2">Missing / unavailable fields:</span>
              <ul className="flex flex-col gap-0.5 text-ink-3">
                {result.unavailableFields.slice(0, 5).map((u, idx) => (
                  <li key={`${u.field}-${idx}`}>
                    <span className="font-mono text-ink-2">{u.field}</span>: {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {okStatus && (
            <div className="flex items-center justify-end gap-1.5 pt-1">
              <Button size="sm" variant="primary" icon={Sparkles} onClick={sendToAgent}>
                Ask agent to analyze
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
