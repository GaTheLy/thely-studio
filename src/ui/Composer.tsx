import { ArrowUp, Square } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { listeningLabel, MicButton, type Voice } from './MicButton';

const MAX_COMPOSER_HEIGHT_PX = 160;

/** Chat input in one box: full-width context strip on top, auto-growing textarea (up to a cap), and bottom controls. */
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.min(el.scrollHeight, MAX_COMPOSER_HEIGHT_PX);
    el.style.height = `${next}px`;
  }, [text]);

  const send = () => {
    if (!text.trim() || disabled || working) return;
    onSend(text.trim());
    setText('');
  };

  const statusLine =
    voice && voice.listening !== null
      ? `${listeningLabel(voice.listening)} Let go when you're done.`
      : context;

  return (
    <div className="flex flex-col gap-2 rounded-card bg-surface p-3 shadow-ring-strong transition-shadow focus-within:ring-1 focus-within:ring-ink-3">
      {/* Full-width context strip so it never gets crushed by the model picker on narrow sidebars */}
      <div
        title={statusLine}
        className="truncate border-b border-line pb-1.5 font-mono text-micro text-ink-3"
      >
        {statusLine}
      </div>
      <textarea
        ref={textareaRef}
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
        className="max-h-40 resize-none overflow-y-auto bg-transparent text-body text-ink placeholder:text-ink-4 focus-visible:outline-none"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">{footerRight}</div>
        <div className="flex shrink-0 items-center gap-1">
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
