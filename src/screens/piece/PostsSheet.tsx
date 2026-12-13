import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PLATFORM_NAMES } from '../../domain/board';
import { addableKinds, cantRemove, KIND_NAMES, platformsFor, type AddKind } from '../../domain/outputs';
import type { Db, Output, Piece, Platform } from '../../domain/types';
import { useAddOutput, useMoveOutput, useRemoveOutput } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, Chip, Field, Input, ListGroup, Section, Select, Sheet, Text } from '../../ui';

const STATUS: Record<Output['status'], string> = { draft: 'Draft', ready: 'Ready', 'reminder-set': 'Reminder set', posted: 'Posted' };

/**
 * A piece's posts: one piece, many posts. Change when each goes out, remove one, or add
 * another platform, a vertical cut, a teaser or a cross-post. Every post shows on the calendar.
 */
export function PostsSheet({ db, piece, open, onClose }: { db: Db; piece: Piece; open: boolean; onClose: () => void }) {
  const add = useAddOutput();
  const remove = useRemoveOutput();
  const move = useMoveOutput();
  const toast = useToast();
  const kinds = addableKinds(piece);
  const [kind, setKind] = useState<AddKind>(kinds[0] ?? 'main');
  const platforms = platformsFor(db, piece, kind);
  const [platform, setPlatform] = useState<Platform | ''>('');
  const chosen = platform && platforms.includes(platform) ? platform : platforms[0];
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id).sort((a, b) => (a.scheduledAt ?? 'z').localeCompare(b.scheduledAt ?? 'z'));

  const drop = (o: Output) =>
    remove.mutate(o.id, {
      onSuccess: () => toast({ text: `${o.label} removed.`, undo: () => add.mutate({ pieceId: piece.id, output: o }) }),
      onError: (e) => toast({ text: e.message }),
    });

  return (
    <Sheet open={open} onClose={onClose} title="Posts">
      <div className="flex flex-col gap-8">
        <Text variant="small" tone="muted">One piece, many posts. Each one shows on the calendar and gets its own card in the Publish kit.</Text>
        <ListGroup>
          {outputs.map((o) => {
            const why = cantRemove(db, o);
            return (
              <div key={o.id} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Text as="span" variant="small">{o.label}</Text>
                  {o.label !== PLATFORM_NAMES[o.platform] && <Text as="span" variant="caption" tone="muted">{PLATFORM_NAMES[o.platform]}</Text>}
                  <Chip>{STATUS[o.status]}</Chip>
                  <span className="flex-1" />
                  <Button size="sm" variant="ghost" icon={Trash2} aria-label={why ? `Can't remove ${o.label}: ${why}` : `Remove ${o.label}`} title={why} disabled={!!why} onClick={() => drop(o)} />
                </div>
                <Input type="datetime-local" aria-label={`When ${o.label} goes out`} value={o.scheduledAt ?? ''} disabled={o.status === 'posted'} onChange={(e) => move.mutate({ id: o.id, to: e.target.value || null })} />
                {o.linksTo && db.outputs[o.linksTo] && <Text variant="caption" tone="muted">Links to the {db.outputs[o.linksTo]?.label} post.</Text>}
              </div>
            );
          })}
        </ListGroup>

        <Section title="Add a post">
          <div className="grid grid-cols-2 gap-3">
            <Field label="What">
              <Select value={kind} onChange={(e) => setKind(e.target.value as AddKind)}>
                {kinds.map((k) => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}
              </Select>
            </Field>
            <Field label="Where">
              <Select value={chosen ?? ''} disabled={!platforms.length} onChange={(e) => setPlatform(e.target.value as Platform)}>
                {platforms.length ? platforms.map((p) => <option key={p} value={p}>{PLATFORM_NAMES[p]}</option>) : <option value="">Already added everywhere</option>}
              </Select>
            </Field>
          </div>
          <Text variant="caption" tone="muted">
            {kind === 'teaser' ? 'A teaser goes out the day before and links to the main post. Until that post is live, the Publish kit words it as "out on Friday".'
              : kind === 'vertical-cut' ? 'A vertical cut goes out the day after the main post. Set the cut range in the Publish kit.'
              : kind === 'crosspost' ? 'A cross-post goes out two days after and links back to the original.'
              : 'It goes out on the same day as the main post, at the platform’s usual time. You can change it above.'}
          </Text>
          <div><Button icon={Plus} disabled={!chosen || add.isPending} onClick={() => chosen && add.mutate({ pieceId: piece.id, output: { kind, platform: chosen } })}>Add post</Button></div>
        </Section>
      </div>
    </Sheet>
  );
}
