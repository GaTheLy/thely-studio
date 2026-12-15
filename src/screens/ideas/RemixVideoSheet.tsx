import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useBase } from '../../hooks/useBase';
import { useSendMessage } from '../../hooks/useDb';
import { Button, Field, Input, PlatformIcon, Sheet, Text, Textarea } from '../../ui';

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
 * 1-click ATM (Amati, Tiru, Modifikasi) sheet: paste a YouTube video or Shorts link
 * (plus optional notes) to break down why it worked and pitch 3 fresh angles in your voice.
 */
export function RemixVideoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Remix a YouTube video">
      {open && <RemixVideoBody onDone={onClose} />}
    </Sheet>
  );
}

function RemixVideoBody({ onDone }: { onDone: () => void }) {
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
    onDone();
    if (base === '/m') navigate('/m/agent/ideas');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-card border border-line bg-raised p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-chip bg-surface px-2 py-0.5 text-caption font-medium text-ink shadow-ring">
            <PlatformIcon platform="youtube" size={14} />
            YouTube &amp; Shorts
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-chip bg-surface px-2 py-0.5 text-caption text-ink-3 opacity-70 shadow-ring">
            <PlatformIcon platform="tiktok" size={13} />
            <PlatformIcon platform="instagram" size={13} />
            TikTok &amp; Instagram — coming via local video upload
          </span>
        </div>
        <Text variant="caption" tone="muted">
          Paste any YouTube video or Shorts link. TheLy reads its hook, pacing, and captions, then pitches 3 fresh angles in your voice. TikTok &amp; Instagram block automated link reads, so support via local <span className="font-mono">.mp4</span> upload is coming later.
        </Text>
      </div>

      <Field
        label="YouTube link"
        hint={
          nonYouTubeTyped
            ? 'Only YouTube links (youtube.com or youtu.be) are supported right now — TikTok and Instagram block automated link reads.'
            : 'Works with regular videos, Shorts, and youtu.be links'
        }
      >
        <Input
          type="url"
          placeholder="https://www.youtube.com/watch?v=..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && validUrl) submit();
          }}
        />
      </Field>

      <Field label="Your spin or notes (optional)" hint="Tell TheLy if you want to focus on a specific angle or audience">
        <Textarea
          rows={3}
          placeholder="Optional: e.g., adapt this for Indonesian solopreneurs or focus on the editing pacing…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button variant="primary" icon={Sparkles} disabled={!validUrl || send.isPending} onClick={submit}>
          Analyze &amp; pitch 3 angles
        </Button>
      </div>
    </div>
  );
}
