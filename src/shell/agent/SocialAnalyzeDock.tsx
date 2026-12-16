import { BarChart3, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSendMessage, useSocialKeyStatus } from '../../hooks/useDb';
import { Button, Input, PlatformIcon, Text, Textarea } from '../../ui';

function detectProfilePlatform(raw: string): 'youtube' | 'tiktok' | 'instagram' | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    if (host === 'youtube.com') return 'youtube';
    if (host === 'tiktok.com') return 'tiktok';
    if (host === 'instagram.com') return 'instagram';
    return null;
  } catch {
    return null;
  }
}

export function buildAuditProfilePrompt(url: string, notes?: string): string {
  const cleanUrl = url.trim();
  const base = `Audit this profile (Bedah Channel) using real data and give me a grounded teardown plus actionable next steps: ${cleanUrl}`;
  return notes?.trim() ? `${base}\n\nFocus: ${notes.trim()}` : base;
}

/**
 * Inline "Audit Profile" (Bedah Channel) dock inside the Agent chat sidebar.
 * YouTube is always ready (free via public RSS); TikTok & Instagram are gated
 * until a ScrapeCreators API key is connected in Settings › Setup.
 */
export function SocialAnalyzeDock({ thread, onClose }: { thread: string; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const send = useSendMessage();
  const socialStatus = useSocialKeyStatus();
  const hasSocialKey = Boolean(socialStatus.data?.hasKey);

  const trimmed = url.trim();
  const detected = detectProfilePlatform(trimmed);
  const blockedByGate = (detected === 'tiktok' || detected === 'instagram') && !hasSocialKey;
  const canSubmit = detected !== null && !blockedByGate && !send.isPending;
  const unsupportedTyped = trimmed.length > 0 && /^https?:\/\//i.test(trimmed) && detected === null;

  const submit = () => {
    if (!canSubmit) return;
    send.mutate({
      thread,
      text: buildAuditProfilePrompt(trimmed, notes),
    });
    onClose();
  };

  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-small font-medium text-ink">
          <PlatformIcon platform="youtube" size={14} />
          {hasSocialKey && (
            <>
              <PlatformIcon platform="tiktok" size={13} />
              <PlatformIcon platform="instagram" size={13} />
            </>
          )}
          Audit Profile
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Audit Profile"
          className="cursor-pointer rounded-control p-1 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={14} aria-hidden />
        </button>
      </div>

      <Text variant="caption" tone="muted">
        {hasSocialKey
          ? 'Paste any YouTube, TikTok, or Instagram profile link. TheLy pulls recent posts, calculates real median and outlier stats, and suggests concrete next steps.'
          : 'Paste any YouTube channel link for a free audit (median views, top outliers, cadence, and next steps).'}
      </Text>

      <div className="flex flex-wrap items-center gap-1.5 text-caption">
        <span className="inline-flex items-center gap-1.5 rounded-chip bg-raised px-2 py-0.5 text-ink-2 shadow-ring">
          <PlatformIcon platform="youtube" size={12} />
          <span>YouTube</span>
        </span>
        {hasSocialKey ? (
          <span className="inline-flex items-center gap-1.5 rounded-chip bg-raised px-2 py-0.5 text-ink-2 shadow-ring">
            <PlatformIcon platform="tiktok" size={11} />
            <PlatformIcon platform="instagram" size={11} />
            <span>TikTok &amp; Instagram</span>
          </span>
        ) : (
          <Link
            to="/workspace/setup"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-chip bg-raised px-2 py-0.5 text-ink-3 opacity-80 shadow-ring transition-colors hover:bg-hover hover:text-ink"
          >
            <Lock size={11} aria-hidden />
            <PlatformIcon platform="tiktok" size={11} />
            <PlatformIcon platform="instagram" size={11} />
            <span>Connect in Settings</span>
          </Link>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Input
          type="url"
          autoFocus
          aria-label="Profile URL"
          placeholder={
            hasSocialKey
              ? 'https://youtube.com/@handle, tiktok.com/@user, or instagram.com/user/'
              : 'https://youtube.com/@handle or youtube.com/channel/UC...'
          }
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canSubmit) submit();
            if (e.key === 'Escape') onClose();
          }}
        />
        {blockedByGate && (
          <div className="flex items-center justify-between gap-2 rounded-control border border-line bg-raised px-2.5 py-2">
            <span className="inline-flex items-center gap-1.5 text-caption text-ink-2">
              <Lock size={12} className="shrink-0 text-ink-3" aria-hidden />
              <span>
                {detected === 'tiktok' ? 'TikTok' : 'Instagram'} requires ScrapeCreators in Settings › Setup.
              </span>
            </span>
            <Link
              to="/workspace/setup"
              onClick={onClose}
              className="shrink-0 rounded-chip bg-surface px-2 py-1 text-caption font-medium text-ink shadow-ring hover:bg-hover"
            >
              Open Setup
            </Link>
          </div>
        )}
        {unsupportedTyped && (
          <Text variant="caption" tone="muted">
            {hasSocialKey
              ? 'Paste a YouTube, TikTok, or Instagram profile link.'
              : 'Paste a YouTube channel link (e.g. youtube.com/@handle).'}
          </Text>
        )}
      </div>

      <Textarea
        aria-label="Optional focus or question"
        rows={2}
        placeholder="Optional focus (e.g. compare Shorts vs long-form, or spot my best hook topics)…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      <div className="flex items-center justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" icon={BarChart3} loading={send.isPending} disabled={!canSubmit} onClick={submit}>
          Audit Profile
        </Button>
      </div>
    </div>
  );
}
