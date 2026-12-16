import { Lock, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useBase } from '../../hooks/useBase';
import { useSendMessage, useSocialKeyStatus } from '../../hooks/useDb';
import { getActiveSessionThread } from '../../shell/agent/activeSession';
import { Button, Input, PlatformIcon, Text, Textarea } from '../../ui';

/** Builds a clean, human-readable ATM (Amati → Tiru → Modifikasi) remix message; full agent instructions live in context.ts Rule 10. */
export function buildRemixPrompt(url: string, opts?: { title?: string; notes?: string }): string {
  const cleanUrl = url.trim();
  const header = opts?.title ? `Remix "${opts.title}" in my voice: ${cleanUrl}` : `Remix this video in my voice: ${cleanUrl}`;
  return opts?.notes?.trim() ? `${header}\n\nNotes: ${opts.notes.trim()}` : header;
}

function detectVideoPlatform(raw: string): 'youtube' | 'tiktok' | 'instagram' | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    if (host === 'youtube.com' || host === 'youtu.be') return 'youtube';
    if (host === 'tiktok.com' || host === 'vm.tiktok.com' || host === 'vt.tiktok.com') return 'tiktok';
    if (host === 'instagram.com') return 'instagram';
    return null;
  } catch {
    return null;
  }
}

/**
 * Compact docked card inside the Agent chat sidebar: paste a YouTube, TikTok, or Instagram
 * video/Reel link to break down why it worked and pitch 3 fresh angles in your voice.
 * TikTok & Instagram are gated until a ScrapeCreators API key is connected in Settings › Setup.
 */
export function RemixVideoDock({ thread, onClose }: { thread?: string; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const send = useSendMessage();
  const socialStatus = useSocialKeyStatus();
  const hasSocialKey = Boolean(socialStatus.data?.hasKey);
  const base = useBase();
  const navigate = useNavigate();

  const trimmed = url.trim();
  const detected = detectVideoPlatform(trimmed);
  const blockedByGate = (detected === 'tiktok' || detected === 'instagram') && !hasSocialKey;
  const validUrl = detected !== null && !blockedByGate;
  const unsupportedTyped = trimmed.length > 0 && /^https?:\/\//i.test(trimmed) && detected === null;

  const submit = () => {
    if (!validUrl) return;
    const targetThread = thread ?? getActiveSessionThread('ideas');
    send.mutate({
      thread: targetThread,
      text: buildRemixPrompt(url, { notes }),
    });
    onClose();
    if (base === '/m') navigate(`/m/agent/${encodeURIComponent(targetThread)}`);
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
          Remix video
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Remix video"
          className="cursor-pointer rounded-control p-1 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={14} aria-hidden />
        </button>
      </div>

      <Text variant="caption" tone="muted">
        {hasSocialKey
          ? 'Breaks down why a hit YouTube, TikTok, or Instagram video worked (hook, pacing, format) and pitches 3 fresh angles in your voice.'
          : 'Breaks down why a hit YouTube video or Short worked (hook, pacing, format) and pitches 3 fresh angles in your voice.'}
      </Text>

      <div className="flex flex-wrap items-center gap-1.5 text-caption">
        <span className="inline-flex items-center gap-1.5 rounded-chip bg-raised px-2 py-0.5 text-ink-2 shadow-ring">
          <PlatformIcon platform="youtube" size={12} />
          <span>YouTube &amp; Shorts</span>
        </span>
        {hasSocialKey ? (
          <span className="inline-flex items-center gap-1.5 rounded-chip bg-raised px-2 py-0.5 text-ink-2 shadow-ring">
            <PlatformIcon platform="tiktok" size={11} />
            <PlatformIcon platform="instagram" size={11} />
            <span>TikTok &amp; Reels</span>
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
          aria-label="Video link"
          placeholder={
            hasSocialKey
              ? 'Paste YouTube, TikTok, or Instagram Reel link…'
              : 'Paste YouTube or Shorts link…'
          }
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && validUrl) submit();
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
              ? 'Paste a YouTube, TikTok, or Instagram video/Reel link.'
              : 'Paste a YouTube or Shorts link.'}
          </Text>
        )}
      </div>

      <Textarea
        aria-label="Optional spin or notes"
        rows={2}
        placeholder="Optional spin or notes (e.g. adapt for Indonesian audience)…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      <div className="flex items-center justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" icon={Sparkles} disabled={!validUrl || send.isPending} onClick={submit}>
          Analyze &amp; pitch 3 angles
        </Button>
      </div>
    </div>
  );
}
