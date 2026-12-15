import { Check, Copy, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast as sonnerToast } from 'sonner';
import { Button } from './Button';

/** Copies text to the clipboard; says "Copied" for a moment and confirms with a sonner toast. */
export function CopyButton({ text, label = 'Copy', toastText = 'Copied to clipboard.' }: { text: string; label?: string; toastText?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      icon={done ? Check : Copy}
      disabled={!text}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          sonnerToast(toastText);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? 'Copied' : label}
    </Button>
  );
}

/** A thumbnail concept as a sketch: a 16:9 frame, a face placeholder and the cover words. */
export function ThumbnailSketch({ text }: { text: string }) {
  return (
    <div className="relative flex aspect-video w-full items-center overflow-hidden rounded-control bg-raised shadow-ring" aria-label={`Thumbnail sketch: ${text}`} role="img">
      <span className="absolute right-6 bottom-0 h-3/4 w-1/4 rounded-t-full bg-hover" aria-hidden />
      <span className="relative max-w-3/5 pl-3 text-card leading-tight font-semibold text-ink">{text}</span>
    </div>
  );
}

/** "What people see in the feed": the name, the text up to the cut, "…see more", and a cover. */
export function FeedPreview({ name, text, more, cover }: { name: string; text: string; more: boolean; cover?: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="size-8 rounded-full bg-hover" aria-hidden />
        <span className="text-small font-medium text-ink">{name}</span>
      </div>
      <p className="text-small whitespace-pre-wrap text-ink">
        {text}
        {more && <span className="text-ink-3">…see more</span>}
      </p>
      {cover && <div className="flex aspect-video items-center justify-center rounded-control bg-raised text-small text-ink-3">{cover}</div>}
    </div>
  );
}

/** A slot you drop a file on (only its name is kept in phase 1), or type a link into. */
export function FileDrop({ label, value, hint = 'Drop a file, or link one', onFile, children }: { label: string; value?: string; hint?: string; onFile: (name: string) => void; children?: ReactNode }) {
  const [over, setOver] = useState(false);
  return (
    <div
      role="group"
      aria-label={label}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(window.cde?.pathForFile(file) || file.name);
      }}
      className={`flex flex-col gap-2 rounded-card border border-dashed border-line-strong p-3 ${over ? 'shadow-selected' : ''}`}
    >
      <div className="flex items-center gap-2">
        <Upload size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
        <span className="text-small font-medium text-ink">{label}</span>
        {value ? <span className="min-w-0 flex-1 truncate text-right font-mono text-caption text-ink-2">{value}</span> : <span className="min-w-0 flex-1 text-right text-caption text-ink-3">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
