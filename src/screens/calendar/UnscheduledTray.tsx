import { PLATFORM_NAMES } from '../../domain/board';
import { unscheduledOutputs } from '../../domain/calendar';
import { addDays } from '../../domain/dates';
import { familyOf } from '../../domain/format';
import type { Db, ISODate } from '../../domain/types';
import { startDrag, Text, TrayChip } from '../../ui';

/** Outputs with no date yet, in one row. Drag one onto a day, or focus it and press Alt with ↓ to put it on tomorrow. */
export function UnscheduledTray({ db, today, onSchedule }: { db: Db; today: ISODate; onSchedule: (outputId: string, date: ISODate) => void }) {
  const items = unscheduledOutputs(db).filter((o) => db.pieces[o.pieceId]?.stage !== 'published');
  return (
    <section aria-label="Unscheduled" className="flex flex-wrap items-center gap-2">
      <Text as="h2" tone="secondary">Unscheduled <Text as="span" tone="muted" mono>{items.length}</Text></Text>
      {items.length === 0 && <Text variant="small" tone="muted">Every post has a date.</Text>}
      {items.map((o) => {
        const piece = db.pieces[o.pieceId];
        if (!piece) return null;
        const repeated = items.filter((x) => x.pieceId === o.pieceId).length > 1;
        return (
          <TrayChip
            key={o.id}
            family={familyOf(piece.format)}
            title={`${o.label} · ${PLATFORM_NAMES[o.platform]}`}
            aria-label={`${piece.title}, ${o.label}, not scheduled. Drag onto a day, or press Alt and Down arrow for tomorrow.`}
            onDragStart={(e) => startDrag(e, { kind: 'output', id: o.id })}
            onKeyDown={(e) => {
              if (e.altKey && e.key === 'ArrowDown') {
                e.preventDefault();
                onSchedule(o.id, addDays(today, 1));
              }
            }}
          >
            {repeated ? `${piece.title} · ${o.label}` : piece.title}
          </TrayChip>
        );
      })}
      {items.length > 0 && <Text as="span" variant="small" tone="muted">Drag onto a day</Text>}
    </section>
  );
}
