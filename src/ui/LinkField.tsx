import { ExternalLink, Link2, Pencil } from 'lucide-react';
import { useState } from 'react';
import { linkLabel, toLink } from '../domain/urls';
import { Button } from './Button';

/**
 * An optional link on a line. With one: the site, short, opening in a new tab, and a pencil to
 * change it. Without: "Add link". Editing is a small box: Enter saves, Escape cancels, an empty
 * box removes the link, and text that isn't a link is left as it was.
 */
export function LinkField({ url, label, onCommit }: { url?: string; label: string; onCommit: (url: string | undefined) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const save = () => {
    if (draft === null) return;
    const t = draft.trim();
    if (!t) {
      if (url) onCommit(undefined);
      setDraft(null);
      return;
    }
    const link = toLink(t);
    if (!link) return setBad(true);
    if (link !== url) onCommit(link);
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <span className="inline-flex flex-col gap-0.5">
        <input
          // Focus moves into the box the user just opened with "Add link".
          autoFocus
          aria-label={`Link for ${label}`}
          aria-invalid={bad}
          value={draft}
          placeholder="Paste a link"
          onChange={(e) => { setDraft(e.target.value); setBad(false); }}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); save(); }
            if (e.key === 'Escape') { setDraft(null); setBad(false); }
          }}
          className="h-7 w-56 rounded-control bg-surface px-2 text-caption text-ink shadow-ring-strong placeholder:text-ink-4 touch:min-h-touch"
        />
        {bad && <span className="text-caption text-ink-2">That isn't a link. Paste the full address.</span>}
      </span>
    );
  }
  if (!url) return <Button size="sm" variant="ghost" icon={Link2} onClick={() => setDraft('')}>Add link</Button>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <OutLink url={url} />
      <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Change the link for ${label}`} onClick={() => setDraft(url)} />
    </span>
  );
}

/** A link out of CDE: the site, short, in mono, opening in a new tab. */
export function OutLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit min-w-0 items-center gap-1 rounded-tag font-mono touch:min-h-touch text-caption text-ink-2 hover:text-ink hover:underline">
      <ExternalLink size={12} strokeWidth={1.75} aria-hidden className="shrink-0" />
      <span className="max-w-48 truncate">{linkLabel(url)}</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
