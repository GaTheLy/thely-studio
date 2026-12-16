import { useState } from 'react';
import { Link } from 'react-router';
import { cardMeta, PLATFORM_NAMES } from '../../domain/board';
import { familyOf, FORMAT_NAMES } from '../../domain/format';
import type { Db, FormatFamily, Piece, Platform } from '../../domain/types';
import { EmptyState, FormatIcon, Input, ListGroup, PlatformIcon, Segmented, Sheet, Text } from '../../ui';

type Filter = FormatFamily | 'all';

/** Searchable archive drawer for published pieces older than the 7-day Board window. */
export function PublishedArchiveSheet({
  db,
  pieces,
  open,
  onClose,
}: {
  db: Db;
  pieces: Piece[];
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const count = (f: FormatFamily) => pieces.filter((p) => familyOf(p.format) === f).length;
  const q = query.trim().toLowerCase();
  const filtered = pieces.filter((p) => {
    if (filter !== 'all' && familyOf(p.format) !== filter) return false;
    if (!q) return true;
    return p.title.toLowerCase().includes(q) || FORMAT_NAMES[p.format].toLowerCase().includes(q);
  });

  return (
    <Sheet open={open} onClose={onClose} title={`Published archive (${pieces.length})`}>
      <div className="flex flex-col gap-4">
        <Text variant="small" tone="muted">
          Pieces leave the Board 7 days after publishing to keep the column clean. Everything stays saved here.
        </Text>

        <div className="flex flex-col gap-2.5">
          <Input
            aria-label="Search archived pieces"
            placeholder="Search archived pieces…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <Segmented<Filter>
            label="Archive format"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: pieces.length },
              { value: 'video', label: 'Video', count: count('video') },
              { value: 'article', label: 'Article', count: count('article') },
              { value: 'photo', label: 'Photo', count: count('photo') },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState>
            {q || filter !== 'all' ? 'No archived pieces match your search.' : 'No archived pieces yet.'}
          </EmptyState>
        ) : (
          <ListGroup>
            {filtered.map((p) => {
              const outputs = Object.values(db.outputs).filter((o) => o.pieceId === p.id);
              const platforms: Platform[] = [...new Set(outputs.map((o) => o.platform))];
              return (
                <Link
                  key={p.id}
                  to={`/pieces/${p.id}/results`}
                  onClick={onClose}
                  className="-mx-4 -my-3 flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-raised"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center gap-1.5">
                      <FormatIcon format={p.format} />
                      <Text as="span" variant="caption" tone="muted">{FORMAT_NAMES[p.format]}</Text>
                      <Text as="span" variant="caption" tone="muted" mono>· {cardMeta(p, db)}</Text>
                    </div>
                    <Text as="span" variant="card">{p.title}</Text>
                  </div>
                  {platforms.length > 0 && (
                    <div className="flex shrink-0 items-center gap-1 pt-0.5">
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
                    </div>
                  )}
                </Link>
              );
            })}
          </ListGroup>
        )}
      </div>
    </Sheet>
  );
}
