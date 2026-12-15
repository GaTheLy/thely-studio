import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useBase } from '../../hooks/useBase';
import { useSendMessage } from '../../hooks/useDb';
import { Button, Field, Input, Sheet, Text, Textarea } from '../../ui';

/** Builds a clean, human-readable ATM (Amati → Tiru → Modifikasi) remix message; full agent instructions live in context.ts Rule 10. */
export function buildRemixPrompt(url: string, opts?: { title?: string; notes?: string }): string {
  const cleanUrl = url.trim();
  const header = opts?.title ? `Remix "${opts.title}" in my voice: ${cleanUrl}` : `Remix this video in my voice: ${cleanUrl}`;
  return opts?.notes?.trim() ? `${header}\n\nNotes: ${opts.notes.trim()}` : header;
}

/**
 * 1-click ATM (Amati, Tiru, Modifikasi) sheet: paste any YouTube, Shorts, TikTok, or Reels link
 * (plus optional notes/transcript) to break down why it worked and pitch 3 fresh angles in your voice.
 */
export function RemixVideoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Remix a video">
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

  const validUrl = /^https?:\/\/.+/i.test(url.trim());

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
      <Text variant="caption" tone="muted">
        Paste a hit video link. TheLy will inspect its hook, pacing, and format, then pitch 3 fresh angles in your voice — zero copy-pasting.
      </Text>
      <Field label="Video link" hint="YouTube, Shorts, youtu.be, TikTok, or Instagram Reels">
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
      <Field label="Notes or pasted transcript (optional)" hint="Helpful for TikTok/Reels or if you want a specific spin">
        <Textarea
          rows={4}
          placeholder="Optional: paste a transcript, or tell TheLy what angle you want to focus on…"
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
