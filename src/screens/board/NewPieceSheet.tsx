import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { PLATFORM_NAMES } from '../../domain/board';
import type { Platform } from '../../domain/types';
import { useCreatePiece, useSettings } from '../../hooks/useDb';
import { Button, Checkbox, Field, Input, Select, Sheet, Text } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/** The user's own new piece. It starts in Queued with the format's template. */
export function NewPieceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<Format>('short');
  const create = useCreatePiece();
  const templates = useSettings().data?.templates;
  // Platforms start from the format's template; untick the ones this piece won't go to.
  const [platforms, setPlatforms] = useState<Platform[] | null>(null);
  const picked = platforms ?? templates?.[format].platforms ?? [];
  const navigate = useNavigate();

  return (
    <Sheet open={open} onClose={onClose} title="New piece">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ title, format, platforms: picked }, {
            onSuccess: (id) => {
              onClose();
              setTitle('');
              setPlatforms(null);
              navigate(`/pieces/${id}`);
            },
          });
        }}
      >
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What's it called?" required /></Field>
        <Field label="Format">
          <Select value={format} onChange={(e) => {
            setFormat(e.target.value as Format);
            setPlatforms(null);
          }}>
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
          </Select>
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2"><Text as="span" variant="small">Where it goes</Text></legend>
          {(Object.keys(PLATFORM_NAMES) as Platform[]).map((p) => (
            <Checkbox key={p} label={PLATFORM_NAMES[p]} checked={picked.includes(p)} onChange={() => setPlatforms(picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p])} />
          ))}
        </fieldset>
        <Text variant="small" tone="muted">It goes into Queued with your template for this format. A vertical cut, a teaser or a cross-post can be added from the piece's Posts.</Text>
        <div><Button type="submit" variant="primary" disabled={create.isPending || !title.trim() || picked.length === 0}>Create piece</Button></div>
      </form>
    </Sheet>
  );
}
