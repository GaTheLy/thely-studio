import { GripVertical } from 'lucide-react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { cardMeta, defaultTab, PLATFORM_NAMES } from '../../domain/board';
import { FORMAT_NAMES } from '../../domain/format';
import { siblings } from '../../domain/ideas';
import type { Db, ISODate, Piece, Platform } from '../../domain/types';
import { useToggleTask } from '../../hooks/useDb';
import { AgentCaret, Checkbox, FormatIcon, PlatformIcon, Text } from '../../ui';

/**
 * A piece on the board. Click anywhere to open it on the tab for its stage.
 * Drag up/down to reorder or left/right to move stages, or focus its title
 * and press Alt with ← → ↑ ↓.
 */
export function PieceCard({
  piece,
  db,
  today,
  changeId,
  onSelectChange,
  onStep,
  onReorder,
  onPointerDown,
  shouldSuppressClick,
  isOverlay = false,
}: {
  piece: Piece;
  db: Db;
  today: ISODate;
  changeId?: string;
  onSelectChange: (id: string) => void;
  onStep: (piece: Piece, step: -1 | 1) => void;
  onReorder?: (piece: Piece, dir: -1 | 1) => void;
  onPointerDown?: (piece: Piece, e: ReactPointerEvent<HTMLDivElement>) => void;
  shouldSuppressClick?: () => boolean;
  isOverlay?: boolean;
}) {
  const navigate = useNavigate();
  const toggle = useToggleTask();
  const to = `/pieces/${piece.id}/${defaultTab(piece)}`;
  const family = siblings(db, piece);
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const platforms: Platform[] = [...new Set(outputs.map((o) => o.platform))];
  const due =
    piece.stage === 'published'
      ? Object.values(db.tasks).filter((t) => t.pieceId === piece.id && !t.done && t.due && t.due <= `${today}T23:59`)
      : [];

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      onStep(piece, e.key === 'ArrowLeft' ? -1 : 1);
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && onReorder) {
      e.preventDefault();
      onReorder(piece, e.key === 'ArrowUp' ? -1 : 1);
    }
  };

  const handleCardClick = () => {
    if (isOverlay || shouldSuppressClick?.()) return;
    navigate(to);
  };

  return (
    <div
      data-board-card={isOverlay ? undefined : piece.id}
      onPointerDown={isOverlay ? undefined : (e) => onPointerDown?.(piece, e)}
      onClick={handleCardClick}
      className={`group min-w-0 rounded-card bg-surface p-3 transition-colors duration-150 ${
        isOverlay
          ? 'pointer-events-none select-none shadow-elevated ring-1 ring-cta'
          : 'cursor-grab shadow-card hover:bg-bg active:cursor-grabbing'
      }`}
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-1.5">
          <FormatIcon format={piece.format} />
          <Text variant="caption" tone="muted">{FORMAT_NAMES[piece.format]}</Text>
          <span className="flex-1" />
          {changeId && !isOverlay && (
            <span data-no-drag onClick={(e) => e.stopPropagation()}>
              <AgentCaret onClick={() => onSelectChange(changeId)} />
            </span>
          )}
          <GripVertical
            className={`size-3.5 shrink-0 text-ink-4 transition-opacity duration-150 ${
              isOverlay ? 'opacity-80' : 'opacity-0 group-hover:opacity-70'
            }`}
            aria-hidden="true"
          />
        </div>

        {isOverlay ? (
          <span className="rounded-tag break-words">
            <Text as="span" variant="card">{piece.title}</Text>
          </span>
        ) : (
          <Link
            id={`card-${piece.id}`}
            to={to}
            draggable={false}
            onClick={(e) => {
              e.stopPropagation();
              if (shouldSuppressClick?.()) e.preventDefault();
            }}
            onKeyDown={onKeyDown}
            className="rounded-tag break-words"
          >
            <Text as="span" variant="card">{piece.title}</Text>
          </Link>
        )}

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
          <div data-no-drag className="flex flex-col gap-1 border-t border-line pt-2" onClick={(e) => e.stopPropagation()}>
            <Text variant="caption" tone="muted">Due after posting</Text>
            {due.map((t) => (
              <Checkbox
                key={t.id}
                label={<Text as="span" variant="small">{t.title}</Text>}
                checked={t.done}
                onChange={() => toggle.mutate(t.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
