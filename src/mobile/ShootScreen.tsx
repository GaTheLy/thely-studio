import { ArrowRight, Video } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { nextShot, shootGroups } from '../domain/phone';
import type { Shot } from '../domain/types';
import { useDb, useKeepTake } from '../hooks/useDb';
import { useRecordTake } from '../hooks/usePhone';
import { Button, Card, Chip, EmptyState, ListGroup, Section, Skeleton, Text } from '../ui';

const num = (s: Shot) => String(s.order).padStart(2, '0');
/** "Take 2 of 3", the same words the Mac's shot list and Edit tab use. */
const keptLabel = (s: Shot) => {
  const k = s.takes.findIndex((t) => t.kept);
  return s.takes.length === 0 ? 'Not filmed' : k >= 0 ? `Take ${k + 1} of ${s.takes.length}` : `${s.takes.length} takes`;
};

/**
 * Filming one piece: the shot you're on, where new clips go, its takes with Keep, then every shot
 * grouped by camera and screen recordings. Tap any shot to film it next.
 */
export function ShootScreen() {
  const { pieceId = '' } = useParams();
  const db = useDb();
  const record = useRecordTake();
  const keep = useKeepTake();
  const [current, setCurrent] = useState<string>();
  if (!db.data) return <Skeleton rows={6} label="Loading the shoot" />;
  const data = db.data;
  const piece = data.pieces[pieceId];
  if (!piece) return <EmptyState>This piece isn't here any more. <Link to="/m/shoot" className="underline">Back to Shoot</Link></EmptyState>;
  const { camera, screen } = shootGroups(data, pieceId);
  const order = [...camera, ...screen];
  // The shot you're on stays put while you film it; with none picked, it's the next one not filmed yet.
  const shot = (current && data.shots[current]) || nextShot(data, pieceId) || order[0];
  const filmed = order.filter((s) => s.takes.length > 0).length;
  const after = shot ? order[order.indexOf(order.find((s) => s.id === shot.id) ?? shot) + 1] : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-0.5">
        <Text variant="small"><Link to="/m/shoot" className="rounded-tag text-ink-3 hover:text-ink">Shoot</Link></Text>
        <Text as="h1" variant="section">{piece.title}</Text>
        <Text variant="caption" tone="muted" mono>{filmed} of {order.length} filmed</Text>
      </div>

      {shot ? (
        <Card>
          <div className="flex flex-col gap-3">
            <Text variant="caption" tone="muted">Filming now · <Text as="span" variant="caption" mono>{num(shot)}</Text> · new clips go to this shot</Text>
            <Text variant="card">{shot.line || shot.description || 'No line yet'}</Text>
            {shot.description && shot.line && <Text variant="small" tone="secondary">{shot.description}</Text>}
            {shot.location && <Text variant="caption" tone="muted">{shot.location}</Text>}
            {shot.takes.length > 0 && (
              <ListGroup>
                {shot.takes.map((t, i) => (
                  <div key={t.id} className="flex items-center gap-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Text as="span" variant="small">Take {i + 1}</Text>
                      <Text as="span" variant="caption" tone="muted" mono>{t.clip} · {t.durationSec}s</Text>
                    </span>
                    {t.kept ? <Chip>Kept</Chip> : <Button size="lg" variant="ghost" disabled={keep.isPending} onClick={() => keep.mutate({ shotId: shot.id, takeId: t.id })}>Keep</Button>}
                  </div>
                ))}
              </ListGroup>
            )}
            <div className="flex gap-2">
              <Button size="lg" variant="primary" icon={Video} disabled={record.isPending} onClick={() => { setCurrent(shot.id); record.mutate(shot.id); }}>{shot.takes.length ? 'Another take' : 'Film a take'}</Button>
              {after && <Button size="lg" icon={ArrowRight} onClick={() => setCurrent(after.id)}>Next shot</Button>}
            </div>
            <Text variant="caption" tone="muted">In this demo a take is simulated; its clip goes into the piece's footage folder, named so your Mac matches it to this shot.</Text>
          </div>
        </Card>
      ) : <EmptyState>This piece has no shot list yet. Make one on your Mac, from its script.</EmptyState>}

      {([['Camera', camera], ['Screen recordings', screen]] as const).map(([title, shots]) => shots.length > 0 && (
        <Section key={title} title={title}>
          <ul className="flex flex-col">
            {shots.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setCurrent(s.id)} aria-current={s.id === shot?.id ? 'step' : undefined} className={`flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-left hover:bg-hover ${s.id === shot?.id ? 'bg-raised' : ''}`}>
                  <Text as="span" variant="caption" tone="muted" mono>{num(s)}</Text>
                  <span className="min-w-0 flex-1 truncate"><Text as="span" variant="small">{s.line || s.description}</Text></span>
                  <Text as="span" variant="caption" tone={s.takes.length ? 'secondary' : 'muted'}>{keptLabel(s)}</Text>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}
