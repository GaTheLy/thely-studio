import { Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useBase } from '../../hooks/useBase';
import { useSendMessage } from '../../hooks/useDb';
import { Button, Input, PlatformIcon, Text, Textarea } from '../../ui';

/** Builds a clean, human-readable ATM (Amati → Tiru → Modifikasi) remix message; full agent instructions live in context.ts Rule 10. */
export function buildRemixPrompt(url: string, opts?: { title?: string; notes?: string }): string {
  const cleanUrl = url.trim();
  const header = opts?.title ? `Remix "${opts.title}" in my voice: ${cleanUrl}` : `Remix this video in my voice: ${cleanUrl}`;
  return opts?.notes?.trim() ? `${header}\n\nNotes: ${opts.notes.trim()}` : header;
}

function isYouTubeUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    return host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be';
  } catch {
    return false;
  }
}

/**
 * Compact docked card inside the Agent chat sidebar: paste a YouTube video or Shorts link
 * (plus optional spin/notes) to break down why it worked and pitch 3 fresh angles in your voice.
 */
export function RemixVideoDock({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const send = useSendMessage();
  const base = useBase();
  const navigate = useNavigate();

  const trimmed = url.trim();
  const validUrl = isYouTubeUrl(trimmed);
  const nonYouTubeTyped = trimmed.length > 0 && /^https?:\/\//i.test(trimmed) && !validUrl;

  const submit = () => {
    if (!validUrl) return;
    send.mutate({
      thread: 'ideas',
      text: buildRemixPrompt(url, { notes }),
    });
    onClose();
    if (base === '/m') navigate('/m/agent/ideas');
  };

  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-small font-medium text-ink">
          <PlatformIcon platform="youtube" size={15} />
          Remix YouTube video
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Remix YouTube"
          className="cursor-pointer rounded-control p-1 text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={14} aria-hidden />
        </button>
      </div>

      <Text variant="caption" tone="muted">
        Breaks down why a hit video worked (hook, pacing, format) and pitches 3 fresh angles in your voice — zero copy-pasting.
      </Text>

      <div className="flex flex-wrap items-center gap-1.5 text-caption text-ink-3">
        <span className="inline-flex items-center gap-1 rounded-chip bg-raised px-2 py-0.5 text-ink-2 shadow-ring">
          <PlatformIcon platform="youtube" size={12} />
          Videos &amp; Shorts
        </span>
        <span className="inline-flex items-center gap-1 rounded-chip bg-raised px-2 py-0.5 opacity-75 shadow-ring">
          <PlatformIcon platform="tiktok" size={11} />
          <PlatformIcon platform="instagram" size={11} />
          Local .mp4 coming soon
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <Input
          type="url"
          autoFocus
          aria-label="YouTube link"
          placeholder="Paste YouTube or Shorts link…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && validUrl) submit();
            if (e.key === 'Escape') onClose();
          }}
        />
        {nonYouTubeTyped && (
          <Text variant="caption" tone="muted">
            Only YouTube links work right now — TikTok &amp; Instagram block automated link reads.
          </Text>
        )}
      </div>

      <Textarea
        rows={2}
        aria-label="Your spin or notes (optional)"
        placeholder="Optional spin or notes (e.g. adapt for Indonesian audience)…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      />

      <div className="flex items-center justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="primary" icon={Sparkles} disabled={!validUrl || send.isPending} onClick={submit}>
          Analyze &amp; pitch 3 angles
        </Button>
      </div>
    </div>
  );
}
