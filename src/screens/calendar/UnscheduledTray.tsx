import { PLATFORM_NAMES } from '../../domain/board';
import { unscheduledOutputs } from '../../domain/calendar';
import { addDays } from '../../domain/dates';
import { familyOf } from '../../domain/format';
import type { Db, ISODate } from '../../domain/types';
import { FormatTint, Kbd, Panel, startDrag, Text } from '../../ui';

/** Outputs with no date yet. Drag one onto a day, or focus it and press Alt with ↓ to put it on tomorrow. */
export function UnscheduledTray({ db, today, onSchedule }: { db: Db; today: ISODate; onSchedule: (outputId: string, date: ISODate) => void }) {
  const items = unscheduledOutputs(db).filter((o) => db.pieces[o.pieceId]?.stage !== 'published');
  return (
    <Panel>
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <Text as="h2" variant="card">Not scheduled yet <Text as="span" variant="caption" tone="muted" mono>{items.length}</Text></Text>
          <Text variant="caption" tone="muted">Drag onto a day, or press <Kbd>Alt</Kbd> <Kbd>↓</Kbd> for tomorrow.</Text>
        </div>
        {items.length === 0 ? (
          <Text variant="small" tone="muted">Every post has a date.</Text>
        ) : (
          <div className="flex flex-wrap gap-2">
            {items.map((o) => {
              const piece = db.pieces[o.pieceId];
              if (!piece) return null;
              return (
                <div key={o.id} className="w-60">
                  <FormatTint
                    family={familyOf(piece.format)}
                    role="button"
                    tabIndex={0}
                    draggable
                    aria-label={`${o.label} for ${piece.title}, not scheduled`}
                    onDragStart={(e) => startDrag(e, { kind: 'output', id: o.id })}
                    onKeyDown={(e) => {
                      if (e.altKey && e.key === 'ArrowDown') {
                        e.preventDefault();
                        onSchedule(o.id, addDays(today, 1));
                      }
                    }}
                  >
                    <span className="block truncate font-mono">{o.label.includes(PLATFORM_NAMES[o.platform]) ? o.label : `${o.label} · ${PLATFORM_NAMES[o.platform]}`}</span>
                    <span className="block truncate">{piece.title}</span>
                  </FormatTint>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Panel>
  );
}
