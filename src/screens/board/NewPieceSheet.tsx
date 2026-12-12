import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { useCreatePiece } from '../../hooks/useDb';
import { Button, Field, Input, Select, Sheet, Text } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/** The user's own new piece. It starts in Queued with the format's template. */
export function NewPieceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<Format>('short');
  const create = useCreatePiece();
  const navigate = useNavigate();

  return (
    <Sheet open={open} onClose={onClose} title="New piece">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ title, format }, {
            onSuccess: (id) => {
              onClose();
              setTitle('');
              navigate(`/pieces/${id}`);
            },
          });
        }}
      >
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What's it called?" required /></Field>
        <Field label="Format">
          <Select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
          </Select>
        </Field>
        <Text variant="small" tone="muted">It goes into Queued with your template for this format. You can change the script style and platforms later.</Text>
        <div><Button type="submit" variant="primary" disabled={create.isPending || !title.trim()}>Create piece</Button></div>
      </form>
    </Sheet>
  );
}
