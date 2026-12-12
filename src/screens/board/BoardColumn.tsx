import { STAGE_NAMES } from '../../domain/board';
import type { Db, ISODate, Piece, Stage } from '../../domain/types';
import { DropZone, Text, type DragItem } from '../../ui';
import { PieceCard } from './PieceCard';

const HINTS: Partial<Record<Stage, string>> = {
  queued: 'Approved plans. Open one to start writing',
  scheduled: 'Ready. Reminders set on your phone',
};

export function BoardColumn(props: {
  stage: Stage;
  pieces: Piece[];
  db: Db;
  today: ISODate;
  marks: Map<string, string>;
  onDropItem: (item: DragItem) => void;
  onSelectChange: (id: string) => void;
  onStep: (piece: Piece, step: -1 | 1) => void;
}) {
  const { stage, pieces } = props;
  return (
    <section aria-label={STAGE_NAMES[stage]} className="flex w-64 shrink-0 flex-col gap-3">
      <div className="flex flex-col gap-0.5 px-1">
        <div className="flex items-baseline gap-2">
          <Text as="h2" variant="card">{STAGE_NAMES[stage]}</Text>
          <Text as="span" variant="caption" tone="muted" mono>{pieces.length}</Text>
        </div>
        {HINTS[stage] && <Text variant="caption" tone="muted">{HINTS[stage]}</Text>}
      </div>
      <DropZone label={`Drop here to move to ${STAGE_NAMES[stage]}`} onDropItem={props.onDropItem}>
        <div className="flex min-h-24 flex-col gap-2 p-1">
          {pieces.length === 0 && <div className="px-2 py-4"><Text variant="caption" tone="faint">Nothing here yet.</Text></div>}
          {pieces.map((p) => (
            <PieceCard key={p.id} piece={p} db={props.db} today={props.today} changeId={props.marks.get(p.id)} onSelectChange={props.onSelectChange} onStep={props.onStep} />
          ))}
        </div>
      </DropZone>
    </section>
  );
}
