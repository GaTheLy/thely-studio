import { Clapperboard } from 'lucide-react';
import { fmtDay } from '../domain/dates';
import { FORMAT_NAMES } from '../domain/format';
import { nextShoot, shootGroups } from '../domain/phone';
import { useDb, useToday } from '../hooks/useDb';
import { Card, EmptyState, FormatIcon, LinkButton, Skeleton, Text } from '../ui';

/** Today's shoot, or the next one, with how much of it is filmed. */
export function ShootIndexScreen() {
  const db = useDb();
  const today = useToday();
  if (!db.data) return <Skeleton rows={4} label="Loading" />;
  const data = db.data;
  const block = nextShoot(data, today);
  const piece = block ? data.pieces[block.pieceId] : undefined;

  return (
    <div className="flex flex-col gap-5">
      <Text as="h1" variant="section">Shoot</Text>
      {!block || !piece ? (
        <EmptyState>Nothing to film. Shoot days come from the pieces you make, and show up here on the day.</EmptyState>
      ) : (() => {
        const { camera, screen } = shootGroups(data, piece.id);
        const shots = [...camera, ...screen];
        const filmed = shots.filter((s) => s.takes.length > 0).length;
        return (
          <Card>
            <div className="flex flex-col gap-3">
              <Text variant="caption" tone="muted" mono>{block.date === today ? 'Today' : fmtDay(block.date, true)}{block.time ? ` · ${block.time}` : ''}</Text>
              <span className="flex items-center gap-2"><FormatIcon format={piece.format} /><Text variant="card">{piece.title}</Text></span>
              <Text variant="small" tone="secondary">{FORMAT_NAMES[piece.format]} · <Text as="span" variant="small" tone="secondary" mono>{filmed} of {shots.length}</Text> shots filmed</Text>
              {shots.length === 0
                ? <Text variant="small" tone="muted">This piece has no shot list yet. Make one on your Mac, from its script.</Text>
                : <LinkButton size="lg" variant="primary" icon={Clapperboard} to={`/m/shoot/${piece.id}`}>{filmed ? 'Carry on filming' : 'Start filming'}</LinkButton>}
            </div>
          </Card>
        );
      })()}
    </div>
  );
}
