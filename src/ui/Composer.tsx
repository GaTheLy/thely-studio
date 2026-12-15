import { ArrowUp, Square } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { listeningLabel, MicButton, type Voice } from './MicButton';

/** Chat input in one box: the text, then the context line and Send (or Stop while working). Enter sends, Shift+Enter adds a line. */
/** `initialText` starts it filled (e.g. "Research: ") and focused; remount with a new key to set it again. */
/** `voice` (the phone's) adds a mic beside Send: what's heard is added to the box, to fix before sending. */
export function Composer({
  onSend,
  onStop,
  working = false,
  stopping = false,
  context,
  placeholder = 'Message the agent',
  disabled,
  initialText = '',
  voice,
  footerRight,
}: {
  onSend: (text: string) => void;
  onStop?: () => void;
  working?: boolean;
  stopping?: boolean;
  context: string;
  placeholder?: string;
  disabled?: boolean;
  initialText?: string;
  voice?: Voice;
  footerRight?: ReactNode;
}) {
  const [text, setText] = useState(initialText);
  const send = () => {
    if (!text.trim() || disabled || working) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <div className="flex flex-col gap-2 rounded-card bg-surface p-3 shadow-ring-strong transition-shadow has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cta">
      <textarea
        aria-label="Message the agent"
        autoFocus={initialText !== ''}
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        className="resize-none bg-transparent text-body text-ink placeholder:text-ink-4 focus-visible:outline-none"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-caption text-ink-3">{voice && voice.listening !== null ? `${listeningLabel(voice.listening)} Let go when you're done.` : context}</span>
        <div className="flex shrink-0 items-center gap-1">
          {footerRight}
          {voice && <MicButton compact voice={voice} onHeard={(heard) => setText((t) => (t.trim() ? `${t.trimEnd()} ${heard}` : heard))} />}
          {working && onStop ? (
            <Button variant="destructive-ghost" size="sm" icon={Square} loading={stopping} aria-label="Stop agent" onClick={onStop} />
          ) : (
            <Button variant="primary" size="sm" icon={ArrowUp} aria-label="Send" onClick={send} disabled={disabled || !text.trim()} />
          )}
        </div>
      </div>
    </div>
  );
}
