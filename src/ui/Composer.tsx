import { ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';

/** Chat input. Enter sends, Shift+Enter adds a line. The context line says what the agent can see. */
export function Composer({ onSend, context, placeholder, disabled }: { onSend: (text: string) => void; context: string; placeholder: string; disabled?: boolean }) {
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim() || disabled) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2 rounded-control bg-surface p-1.5 shadow-ring-strong">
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
          className="flex-1 resize-none bg-transparent px-1.5 py-1 text-body text-ink placeholder:text-ink-4 focus-visible:outline-none"
        />
        <Button variant="primary" size="sm" icon={ArrowUp} aria-label="Send" onClick={send} disabled={disabled || !text.trim()} />
      </div>
      <span className="px-1 font-mono text-micro text-ink-3">{context}</span>
    </div>
  );
}
