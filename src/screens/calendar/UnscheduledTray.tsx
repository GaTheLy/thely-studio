import { useNavigate } from 'react-router';
import { PLATFORM_NAMES } from '../../domain/board';
import { unscheduledOutputs } from '../../domain/calendar';
import { addDays } from '../../domain/dates';
import { familyOf } from '../../domain/format';
import type { Db, ISODate } from '../../domain/types';
import { PlatformIcon, startDrag, Text, TrayChip } from '../../ui';

/**
 * Posts with no date yet, in one row of fixed height that scrolls sideways, so the
 * calendar never moves however many there are. Drag one onto a day or a time, or focus
 * it and press Alt with ↓ to put it on tomorrow.
 */
export function UnscheduledTray({ db, today, onSchedule }: { db: Db; today: ISODate; onSchedule: (outputId: string, date: ISODate) => void }) {
  const navigate = useNavigate();
  const items = unscheduledOutputs(db).filter((o) => db.pieces[o.pieceId]?.stage !== 'published');
  return (
    <section aria-label="Unscheduled" className="flex h-11 shrink-0 items-center gap-3">
      <Text as="h2" tone="secondary">
        <span className="whitespace-nowrap">Unscheduled <Text as="span" tone="muted" mono>{items.length}</Text></span>
      </Text>
      {items.length === 0 ? (
        <Text as="span" variant="small" tone="muted">{Object.keys(db.outputs).length ? 'Every post has a date.' : 'No posts yet.'}</Text>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1">
            {items.map((o) => {
              const piece = db.pieces[o.pieceId];
              if (!piece) return null;
              const repeated = items.filter((x) => x.pieceId === o.pieceId).length > 1;
              return (
                <div key={o.id} className="max-w-64 shrink-0">
                  <TrayChip
                    family={familyOf(piece.format)}
                    title={`${piece.title} · ${o.label} · ${PLATFORM_NAMES[o.platform]}`}
                    aria-label={`${piece.title}, ${o.label}, not scheduled. Drag onto a day, press Alt and Down arrow for tomorrow, or Enter to pick a date for it.`}
                    onDragStart={(e) => startDrag(e, { kind: 'output', id: o.id })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/pieces/${piece.id}?posts=1`);
                      }
                      if (e.altKey && e.key === 'ArrowDown') {
                        e.preventDefault();
                        onSchedule(o.id, addDays(today, 1));
                      }
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PlatformIcon platform={o.platform} size={12} />
                      <span className="truncate">{repeated ? `${piece.title} · ${o.label}` : piece.title}</span>
                    </span>
                  </TrayChip>
                </div>
              );
            })}
          </div>
          <Text as="span" variant="small" tone="muted"><span className="whitespace-nowrap">Drag onto a day</span></Text>
        </>
      )}
    </section>
  );
}
