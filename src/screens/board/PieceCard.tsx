import type { KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { cardMeta, defaultTab } from '../../domain/board';
import { siblings } from '../../domain/ideas';
import { FORMAT_NAMES } from '../../domain/format';
import type { Db, ISODate, Piece } from '../../domain/types';
import { useToggleTask } from '../../hooks/useDb';
import { AgentCaret, Card, Checkbox, Chip, FormatIcon, startDrag, Text } from '../../ui';

/**
 * A piece on the board. Click anywhere to open it on the tab for its stage.
 * Drag it to another column, or focus its title and press Alt with ← or →.
 */
export function PieceCard({ piece, db, today, changeId, onSelectChange, onStep }: {
  piece: Piece;
  db: Db;
  today: ISODate;
  changeId?: string;
  onSelectChange: (id: string) => void;
  onStep: (piece: Piece, step: -1 | 1) => void;
}) {
  const navigate = useNavigate();
  const toggle = useToggleTask();
  const to = `/pieces/${piece.id}/${defaultTab(piece)}`;
  const family = siblings(db, piece);
  const labels = [...new Set(Object.values(db.outputs).filter((o) => o.pieceId === piece.id).map((o) => o.label))];
  const due = piece.stage === 'published' ? Object.values(db.tasks).filter((t) => t.pieceId === piece.id && !t.done && t.due && t.due <= `${today}T23:59`) : [];

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    onStep(piece, e.key === 'ArrowLeft' ? -1 : 1);
  };

  return (
    <Card compact draggable onDragStart={(e) => startDrag(e, { kind: 'piece', id: piece.id })} onClick={() => navigate(to)}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <FormatIcon format={piece.format} />
          <Text variant="caption" tone="muted">{FORMAT_NAMES[piece.format]}</Text>
          <span className="flex-1" />
          {changeId && (
            <span onClick={(e) => e.stopPropagation()}>
              <AgentCaret onClick={() => onSelectChange(changeId)} />
            </span>
          )}
        </div>
        <Link id={`card-${piece.id}`} to={to} onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown} className="rounded-tag break-words hyphens-auto">
          <Text as="span" variant="card">{piece.title}</Text>
        </Link>
        {labels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {labels.map((l) => <span key={l} title={l} className="max-w-full"><Chip>{l}</Chip></span>)}
          </div>
        )}
        <Text variant="caption" tone="muted" mono>{cardMeta(piece, db)}</Text>
        {family.count > 1 && family.idea && <Text variant="caption" tone="muted">{family.index} of {family.count} from {family.idea.title === piece.title ? 'this idea' : family.idea.title}</Text>}
        {due.length > 0 && (
          <div className="flex flex-col gap-1 border-t border-line pt-2" onClick={(e) => e.stopPropagation()}>
            <Text variant="caption" tone="muted">Due after posting</Text>
            {due.map((t) => <Checkbox key={t.id} label={<Text as="span" variant="small">{t.title}</Text>} checked={t.done} onChange={() => toggle.mutate(t.id)} />)}
          </div>
        )}
      </div>
    </Card>
  );
}
