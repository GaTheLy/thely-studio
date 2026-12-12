import { isHeading } from '../../domain/script';
import type { ScriptBlock } from '../../domain/types';
import { Button, Text, TrackedChange } from '../../ui';

function Column({ title, blocks, other, kind }: { title: string; blocks: ScriptBlock[]; other: Set<string>; kind: 'insert' | 'delete' }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Text variant="caption" tone="muted" mono>{title}</Text>
      {blocks.map((b) =>
        isHeading(b) ? (
          <Text key={b.id} variant="card">{b.section}</Text>
        ) : (
          <Text key={b.id} variant="reading">{other.has(b.audio) ? b.audio : <TrackedChange kind={kind}>{b.audio}</TrackedChange>}</Text>
        ),
      )}
    </div>
  );
}

/** Two versions side by side. Lines only in the older one are struck; lines only in the newer one are underlined. */
export function ScriptCompare({ older, newer, onClose }: { older: { title: string; blocks: ScriptBlock[] }; newer: { title: string; blocks: ScriptBlock[] }; onClose: () => void }) {
  const text = (bs: ScriptBlock[]) => new Set(bs.filter((b) => !isHeading(b)).map((b) => b.audio));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Text variant="small" tone="muted">Comparing {older.title} with {newer.title}. Nothing changes here.</Text>
        <Button size="sm" onClick={onClose}>Close compare</Button>
      </div>
      <div className="grid grid-cols-2 gap-8">
        <Column title={older.title} blocks={older.blocks} other={text(newer.blocks)} kind="delete" />
        <Column title={newer.title} blocks={newer.blocks} other={text(older.blocks)} kind="insert" />
      </div>
    </div>
  );
}
