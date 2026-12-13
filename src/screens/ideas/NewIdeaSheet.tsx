import { useState } from 'react';
import { useNavigate } from 'react-router';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import type { Db } from '../../domain/types';
import { useCreateIdea } from '../../hooks/useDb';
import { Button, Field, Input, Select, Sheet, Text } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/** The user's own idea. It goes into the bank as New. */
export function NewIdeaSheet({ db, open, onClose }: { db: Db; open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<Format>('short');
  const [pillarId, setPillarId] = useState('');
  const create = useCreateIdea();
  const navigate = useNavigate();
  return (
    <Sheet open={open} onClose={onClose} title="New idea">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate({ title, format, pillarId: pillarId || undefined }, {
            onSuccess: (id) => {
              onClose();
              setTitle('');
              navigate(`/ideas/${id}`);
            },
          });
        }}
      >
        <Field label="Working title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What's the idea?" required /></Field>
        <Field label="Format">
          <Select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
          </Select>
        </Field>
        <Field label="Pillar">
          <Select value={pillarId} onChange={(e) => setPillarId(e.target.value)}>
            <option value="">No pillar</option>
            {db.settings.strategy.pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Text variant="small" tone="muted">It goes into your idea bank. Open it to research it with the agent. The script is written once it's a piece on the board.</Text>
        <div><Button type="submit" variant="primary" disabled={create.isPending || !title.trim()}>Add idea</Button></div>
      </form>
    </Sheet>
  );
}
