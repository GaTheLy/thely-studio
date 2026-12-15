import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useBase } from '../../hooks/useBase';
import { useSendMessage } from '../../hooks/useDb';
import { Button, Field, Input, Sheet, Text, Textarea } from '../../ui';

/** Builds the structured ATM (Amati → Tiru → Modifikasi) remix prompt for the Ideas agent. */
export function buildRemixPrompt(url: string, opts?: { title?: string; notes?: string }): string {
  const cleanUrl = url.trim();
  const lines = [
    `Remix this reference video into fresh angles in my voice (ATM — Amati, Tiru, Modifikasi):`,
    `URL: ${cleanUrl}`,
    ...(opts?.title ? [`Title: ${opts.title}`] : []),
    ...(opts?.notes?.trim() ? [`My notes / pasted transcript:\n${opts.notes.trim()}`] : []),
    '',
    'First call `fetch_video_reference` on this URL (if it is a YouTube link) so your breakdown is grounded in real metadata and captions. Then:',
    '1. Give a concise Pattern Breakdown: Hook mechanic (first 3–15s), Storytelling/pacing structure, Visual/format pattern, and Why audiences clicked or stayed.',
    '2. Call `suggest_ideas` with 3 fresh, non-plagiarized angles adapted to my pillars and voice — attaching `referenceUrl`, `referenceSource`, and real `referenceMetric` (if observed) on each pitch.',
  ];
  return lines.join('\n');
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
