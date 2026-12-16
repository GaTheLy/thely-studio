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
 * video/Reel link (plus optional spin/notes) to break down why it worked and pitch 3 fresh angles in your voice.
 */
export function RemixVideoDock({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const send = useSendMessage();
  const base = useBase();
  const navigate = useNavigate();

  const trimmed = url.trim();
  const detected = detectVideoPlatform(trimmed);
  const validUrl = detected !== null;
  const unsupportedTyped = trimmed.length > 0 && /^https?:\/\//i.test(trimmed) && !validUrl;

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
          <PlatformIcon platform="youtube" size={14} />
          <PlatformIcon platform="tiktok" size={13} />
          <PlatformIcon platform="instagram" size={13} />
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
        Breaks down why a hit YouTube, TikTok, or Instagram video worked (hook, pacing, format) and pitches 3 fresh angles in your voice.
      </Text>

      <div className="flex flex-col gap-1.5">
        <Input
          type="url"
          autoFocus
          aria-label="Video link"
          placeholder="Paste YouTube, TikTok, or Instagram Reel link…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && validUrl) submit();
            if (e.key === 'Escape') onClose();
          }}
        />
        {unsupportedTyped && (
          <Text variant="caption" tone="muted">
            Paste a YouTube, TikTok, or Instagram video/Reel link.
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
