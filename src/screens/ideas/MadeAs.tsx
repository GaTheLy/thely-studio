import { Link } from 'react-router';
import { PLATFORM_NAMES, STAGE_NAMES } from '../../domain/board';
import { FORMAT_NAMES } from '../../domain/format';
import type { Db, Piece } from '../../domain/types';
import { useBase } from '../../hooks/useBase';
import { FormatIcon, ListGroup, Section, Text } from '../../ui';

/** What the idea became: each piece, where it goes and where it stands. */
export function MadeAs({ db, ideaTitle, pieces }: { db: Db; ideaTitle: string; pieces: Piece[] }) {
  const base = useBase();
  const platforms = (p: Piece) => [...new Set(Object.values(db.outputs).filter((o) => o.pieceId === p.id && o.kind === 'main').map((o) => PLATFORM_NAMES[o.platform]))].join(', ');
  return (
    <Section title="Made as">
      <ListGroup>
        {pieces.map((p) => (
          <Link key={p.id} to={`${base}/pieces/${p.id}`} className="flex items-center gap-3 rounded-tag hover:text-ink touch:min-h-touch">
            <FormatIcon format={p.format} />
            <span className="flex min-w-0 flex-1 flex-col">
              <Text as="span" variant="small">{FORMAT_NAMES[p.format]}{p.title !== ideaTitle ? ` · ${p.title}` : ''}</Text>
              <Text as="span" variant="caption" tone="muted">{platforms(p) || 'No posts yet'}</Text>
            </span>
            <Text as="span" variant="caption" tone="muted">{STAGE_NAMES[p.stage]}</Text>
          </Link>
        ))}
      </ListGroup>
    </Section>
  );
}
