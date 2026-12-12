import { ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';

/** Chat input in one box: the text, then the context line and Send. Enter sends, Shift+Enter adds a line. */
export function Composer({ onSend, context, placeholder = 'Message the agent', disabled }: { onSend: (text: string) => void; context: string; placeholder?: string; disabled?: boolean }) {
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim() || disabled) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <div className="flex flex-col gap-2 rounded-card bg-surface p-3 shadow-ring-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
      <textarea
        aria-label="Message the agent"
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
        <span className="truncate font-mono text-caption text-ink-3">{context}</span>
        <Button variant="primary" size="sm" icon={ArrowUp} aria-label="Send" onClick={send} disabled={disabled || !text.trim()} />
      </div>
    </div>
  );
}
