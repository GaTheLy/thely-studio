import type { KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { cardMeta, defaultTab, PLATFORM_NAMES } from '../../domain/board';
import { FORMAT_NAMES } from '../../domain/format';
import { siblings } from '../../domain/ideas';
import type { Db, ISODate, Piece, Platform } from '../../domain/types';
import { useToggleTask } from '../../hooks/useDb';
import { AgentCaret, Card, Checkbox, FormatIcon, PlatformIcon, startDrag, Text } from '../../ui';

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
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const platforms: Platform[] = [...new Set(outputs.map((o) => o.platform))];
  const due = piece.stage === 'published' ? Object.values(db.tasks).filter((t) => t.pieceId === piece.id && !t.done && t.due && t.due <= `${today}T23:59`) : [];

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    onStep(piece, e.key === 'ArrowLeft' ? -1 : 1);
  };

  return (
    <Card compact draggable onDragStart={(e) => startDrag(e, { kind: 'piece', id: piece.id })} onClick={() => navigate(to)}>
      <div className="flex flex-col gap-2.5">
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

        <Link id={`card-${piece.id}`} to={to} onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown} className="rounded-tag break-words">
          <Text as="span" variant="card">{piece.title}</Text>
        </Link>

        {platforms.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {platforms.map((platform) => (
              <span
                key={platform}
                title={PLATFORM_NAMES[platform]}
                aria-label={PLATFORM_NAMES[platform]}
                className="inline-flex size-6 items-center justify-center rounded-chip bg-raised shadow-ring"
              >
                <PlatformIcon platform={platform} size={13} />
              </span>
            ))}
            {outputs.length > platforms.length && (
              <span className="font-mono text-micro tabular-nums text-ink-3">
                +{outputs.length - platforms.length}
              </span>
            )}
          </div>
        )}

        <Text variant="caption" tone="muted" mono>{cardMeta(piece, db)}</Text>

        {family.count > 1 && family.idea && (
          <Text variant="caption" tone="muted">
            {family.index} of {family.count} from {family.idea.title === piece.title ? 'this idea' : family.idea.title}
          </Text>
        )}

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
