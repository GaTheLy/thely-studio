import { useState } from 'react';
import { linkLabel, toLink } from '../domain/urls';
import { useDb } from '../hooks/useDb';
import { useSaveFind } from '../hooks/usePhone';
import { Button, Card, Field, Input, OutLink, Text, Textarea } from '../ui';

/**
 * The share sheet (simulated): a link from another app, a note, and Save to Finds. In the real app
 * the link arrives from the share sheet; here you paste it.
 */
export function ShareForm() {
  const save = useSaveFind();
  const asleep = useDb((db) => !!db.meta.macAsleep).data;
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState<string>();
  const link = toLink(url);

  return (
    <div className="flex flex-col gap-5">
      <Field label="Link"><Input data-autofocus value={url} inputMode="url" placeholder="Paste or share a link" onChange={(e) => { setUrl(e.target.value); setSaved(undefined); }} /></Field>
      {url.trim() && !link && <Text variant="caption" tone="secondary">That isn't a link yet. Paste the full address.</Text>}
      {link && (
        <Card>
          <div className="flex flex-col gap-1">
            <Text variant="small">{note.trim() || linkLabel(link)}</Text>
            <OutLink url={link} />
          </div>
        </Card>
      )}
      <Field label="Note (optional)" hint="Why it caught your eye. It becomes the find's title."><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <Button size="lg" variant="primary" disabled={!link || save.isPending} onClick={() => link && save.mutate({ url: link, note }, { onSuccess: () => { setSaved(note.trim() || linkLabel(link)); setUrl(''); setNote(''); } })}>Save to Finds</Button>
      {saved && <Text variant="small" tone="secondary">"{saved}" is in Finds, in Ideas on your Mac.</Text>}
      {asleep && <Text variant="caption" tone="muted">Your Mac is asleep. Links you save are kept here and show in Finds on your Mac when it wakes.</Text>}
    </div>
  );
}
