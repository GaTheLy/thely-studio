import { Mic, Square } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Button } from './Button';

/** Talking instead of typing: seconds listened so far (null when not), and stop, which gives back the words heard. */
export interface Voice {
  listening: number | null;
  start: () => void;
  stop: () => string | undefined;
}

export const listeningLabel = (s: number) => `Listening… 0:${String(s).padStart(2, '0')}`;

/**
 * Hold to talk: press and hold, let go when done, and the words go to `onHeard` to fix before sending.
 * For keyboards, Enter or Space starts and a second press stops. `compact` is icon only (the composer's).
 */
export function MicButton({ voice, onHeard, compact = false }: { voice: Voice; onHeard: (text: string) => void; compact?: boolean }) {
  const on = voice.listening !== null;
  const finish = () => {
    const text = voice.stop();
    if (text !== undefined) onHeard(text);
  };
  const events = {
    onPointerDown: () => !on && voice.start(),
    onPointerUp: finish,
    onClick: (e: MouseEvent) => {
      // A pointer's press is handled above; a click from the keyboard has no detail.
      if (e.detail !== 0) return;
      if (on) finish();
      else voice.start();
    },
  };
  if (compact) return <Button size="sm" variant="ghost" icon={on ? Square : Mic} aria-pressed={on} aria-label="Hold to talk" {...events} />;
  return (
    <Button size="lg" icon={on ? Square : Mic} aria-pressed={on} {...events}>
      {voice.listening === null ? 'Hold to talk' : listeningLabel(voice.listening)}
    </Button>
  );
}
